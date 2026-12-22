package com.chatapp.notification.service;

import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.Map;
import com.google.firebase.messaging.SendResponse;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.BatchResponse;
import com.google.firebase.messaging.Message;
import com.google.firebase.messaging.MulticastMessage;
import com.google.firebase.messaging.Notification;
import com.chatapp.notification.dto.BroadcastNotificationRequest;
import com.chatapp.notification.dto.BroadcastNotificationResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PushNotificationService {

    private final UserRepository userRepository;

    /**
     * FCM data payloads are limited to 4 KB in total. The ciphertext is only attached when it fits
     * with room to spare for the other fields; longer messages fall back to a generic preview.
     */
    static final int MAX_PUSH_CIPHERTEXT_CHARS = 3000;

    private boolean isValidFcmToken(String token) {
        return token != null && !token.isBlank() && !token.startsWith("fcm_dev_") && token.length() > 20;
    }

    /**
     * Sends one message. When FCM reports the token as dead (app uninstalled, data cleared, token
     * rotated) it is removed, so later pushes are not wasted on it.
     */
    private boolean deliver(Message message, String fcmToken, String receiver, String label) {
        try {
            FirebaseMessaging.getInstance().send(message);
            log.debug("FCM {} push sent to {}", label, receiver);
            return true;
        } catch (FirebaseMessagingException e) {
            MessagingErrorCode code = e.getMessagingErrorCode();
            if (code == MessagingErrorCode.UNREGISTERED || code == MessagingErrorCode.SENDER_ID_MISMATCH) {
                int cleared = userRepository.clearFcmToken(fcmToken);
                log.info("FCM token for {} is no longer valid ({}); cleared {} row(s)", receiver, code, cleared);
            } else {
                log.warn("FCM {} push to {} failed: {} {}", label, receiver, code, e.getMessage());
            }
            return false;
        } catch (Exception e) {
            log.warn("FCM {} push to {} failed: {}", label, receiver, e.getMessage());
            return false;
        }
    }

    /**
     * Send push notification for a chat message to the recipient's registered device asynchronously.
     */
    @Async
    public void sendChatNotification(String senderNumber, String receiverNumber, String messageText, String messageType) {
        sendChatNotification(senderNumber, receiverNumber, messageText, messageType, null, null);
    }

    /**
     * Send push notification for a chat message to the recipient's registered device asynchronously.
     * Uses a DATA-ONLY payload so that headless JS handlers (Notifee inline reply) execute properly on Android.
     */
    @Async
    public void sendChatNotification(String senderNumber, String receiverNumber, String messageText, String messageType, String messageId, String groupId) {
        sendChatNotification(senderNumber, receiverNumber, messageText, messageType, messageId, groupId, null, null);
    }

    /**
     * @param senderName resolved once by the caller for group fan-out (null = look it up here)
     * @param groupName  group display name, shown as the conversation title on the device
     */
    @Async
    public void sendChatNotification(String senderNumber, String receiverNumber, String messageText, String messageType,
                                     String messageId, String groupId, String senderName, String groupName) {
        if (receiverNumber == null || receiverNumber.isBlank()) {
            return;
        }

        Optional<User> recipientOpt = userRepository.findByPhoneNormalized(receiverNumber);
        if (recipientOpt.isEmpty()) {
            log.debug("Push notification skipped: recipient not found for number {}", receiverNumber);
            return;
        }

        User recipient = recipientOpt.get();
        String fcmToken = recipient.getFcmToken();
        if (!isValidFcmToken(fcmToken)) {
            log.debug("Push notification skipped: recipient {} has no valid FCM token", receiverNumber);
            return;
        }

        String senderTitle = senderName;
        if (senderTitle == null || senderTitle.isBlank()) {
            senderTitle = senderNumber;
            Optional<User> senderOpt = userRepository.findByPhoneNormalized(senderNumber);
            if (senderOpt.isPresent() && senderOpt.get().getName() != null && !senderOpt.get().getName().isBlank()) {
                senderTitle = senderOpt.get().getName();
            }
        }

        String notificationBody = previewBody(messageText, messageType);

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Push notification (DATA-ONLY) to: {}: [{}] - {}",
                    receiverNumber, senderTitle, notificationBody);
            return;
        }

        try {
            Message message = buildChatMessage(fcmToken, senderNumber, receiverNumber, messageText, messageType,
                    messageId, groupId, senderTitle, groupName, notificationBody);
            deliver(message, fcmToken, receiverNumber, "chat_message");
        } catch (Exception e) {
            log.error("Failed to send FCM push notification to {}: {}", receiverNumber, e.getMessage());
        }
    }

    /** FCM accepts at most 500 messages per batch request. */
    static final int FCM_BATCH_SIZE = 500;

    /**
     * Group fan-out: one batched FCM request per 500 recipients instead of one blocking HTTPS call
     * per member (a 200-member group took ~20 s of one worker thread per message before, so a few
     * busy groups could saturate the async pool). Dead tokens are cleared as in the single path.
     *
     * @param recipients number -> FCM token, already filtered (sender, muted members, no token removed)
     */
    public void sendGroupChatNotifications(String senderNumber, Map<String, String> recipients, String messageText,
                                           String messageType, String messageId, String groupId,
                                           String senderName, String groupName) {
        if (recipients == null || recipients.isEmpty()) {
            return;
        }
        String title = (senderName == null || senderName.isBlank()) ? senderNumber : senderName;
        String body = previewBody(messageText, messageType);
        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Group push to {} members of {}: [{}] - {}", recipients.size(), groupId, title, body);
            return;
        }

        List<String> tokens = new java.util.ArrayList<>();
        List<Message> batch = new java.util.ArrayList<>();
        for (Map.Entry<String, String> entry : recipients.entrySet()) {
            if (!isValidFcmToken(entry.getValue())) continue;
            batch.add(buildChatMessage(entry.getValue(), senderNumber, entry.getKey(), messageText, messageType,
                    messageId, groupId, title, groupName, body));
            tokens.add(entry.getValue());
            if (batch.size() == FCM_BATCH_SIZE) {
                sendBatch(batch, tokens);
                batch = new java.util.ArrayList<>();
                tokens = new java.util.ArrayList<>();
            }
        }
        if (!batch.isEmpty()) {
            sendBatch(batch, tokens);
        }
    }

    private void sendBatch(List<Message> batch, List<String> tokens) {
        try {
            BatchResponse response = FirebaseMessaging.getInstance().sendEach(batch);
            if (response.getFailureCount() == 0) return;
            List<SendResponse> results = response.getResponses();
            for (int i = 0; i < results.size(); i++) {
                FirebaseMessagingException e = results.get(i).getException();
                if (e == null) continue;
                MessagingErrorCode code = e.getMessagingErrorCode();
                if (code == MessagingErrorCode.UNREGISTERED || code == MessagingErrorCode.SENDER_ID_MISMATCH) {
                    userRepository.clearFcmToken(tokens.get(i));
                } else {
                    log.debug("FCM group push failed: {} {}", code, e.getMessage());
                }
            }
            log.debug("FCM group push: {} sent, {} failed", response.getSuccessCount(), response.getFailureCount());
        } catch (Exception e) {
            log.warn("FCM group push batch of {} failed: {}", batch.size(), e.getMessage());
        }
    }

    private static String previewBody(String messageText, String messageType) {
        boolean isEncrypted = messageText != null && messageText.startsWith("ENC:");
        String notificationBody;
        if ("image".equalsIgnoreCase(messageType)) {
            notificationBody = (messageText != null && !messageText.isBlank() && !isEncrypted) 
                    ? "📷 " + messageText 
                    : "📷 Photo";
        } else if ("video".equalsIgnoreCase(messageType)) {
            notificationBody = (messageText != null && !messageText.isBlank() && !isEncrypted) 
                    ? "🎥 " + messageText 
                    : "🎥 Video";
        } else if ("audio".equalsIgnoreCase(messageType)) {
            notificationBody = (messageText != null && !messageText.isBlank() && !isEncrypted) 
                    ? "🎤 " + messageText 
                    : "🎤 Voice message";
        } else if ("pdf".equalsIgnoreCase(messageType) || "document".equalsIgnoreCase(messageType)) {
            notificationBody = (messageText != null && !messageText.isBlank() && !isEncrypted) 
                    ? "📄 " + messageText 
                    : "📄 Document";
        } else {
            notificationBody = (messageText != null && !messageText.isBlank() && !isEncrypted) 
                    ? messageText 
                    : "New message";
        }
        return notificationBody;
    }

    private static Message buildChatMessage(String fcmToken, String senderNumber, String receiverNumber,
                                            String messageText, String messageType, String messageId,
                                            String groupId, String senderTitle, String groupName,
                                            String notificationBody) {
        boolean isEncrypted = messageText != null && messageText.startsWith("ENC:");
        {
            AndroidConfig androidConfig = AndroidConfig.builder()
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .build();

            String finalChatId = (groupId != null && !groupId.isBlank()) ? groupId : senderNumber;
            String finalMessageId = (messageId != null && !messageId.isBlank()) ? messageId : java.util.UUID.randomUUID().toString();

            Message.Builder msg = Message.builder()
                    .setToken(fcmToken)
                    .setAndroidConfig(androidConfig)
                    .putData("type", "chat_message")
                    .putData("chatId", finalChatId)
                    .putData("messageId", finalMessageId)
                    .putData("senderName", senderTitle)
                    .putData("text", notificationBody)
                    .putData("senderId", senderNumber)
                    .putData("receiverId", receiverNumber)
                    .putData("messageType", messageType != null ? messageType : "text")
                    .putData("groupId", groupId != null ? groupId : "")
                    .putData("groupName", groupName != null ? groupName : "")
                    .putData("sentAt", String.valueOf(System.currentTimeMillis()));
            // End-to-end encrypted text: the server cannot read it, so hand the ciphertext to the
            // recipient's device, which decrypts it locally to show the real message.
            if (isEncrypted && messageText.length() <= MAX_PUSH_CIPHERTEXT_CHARS) {
                msg.putData("ciphertext", messageText);
            }
            return msg.build();
        }
    }

    /**
     * Send incoming call push notification to the recipient's registered device.
     */
    public void sendCallNotification(String callerNumber, String receiverNumber, String channelName) {
        sendCallNotification(callerNumber, receiverNumber, channelName, "", "", "VOICE");
    }

    public void sendCallNotification(String callerNumber, String receiverNumber, String channelName, String agoraAppId, String agoraToken) {
        sendCallNotification(callerNumber, receiverNumber, channelName, agoraAppId, agoraToken, "VOICE");
    }

    /**
     * Send incoming call push notification (DATA-ONLY, HIGH priority, 45s TTL)
     */
    @Async
    public void sendIncomingCallPush(String callId, String callerPhone, String callerName, String receiverPhone,
                                     String callType, String channelName, String agoraAppId, String receiverToken,
                                     String startedAt) {
        if (receiverPhone == null || receiverPhone.isBlank()) {
            return;
        }

        Optional<User> recipientOpt = userRepository.findByPhoneNormalized(receiverPhone);
        if (recipientOpt.isEmpty()) {
            log.debug("Call push notification skipped: recipient not found for number {}", receiverPhone);
            return;
        }

        User recipient = recipientOpt.get();
        String fcmToken = recipient.getFcmToken();
        if (!isValidFcmToken(fcmToken)) {
            log.warn("Call push notification skipped: recipient {} has no valid FCM token", receiverPhone);
            return;
        }

        String displayName = (callerName != null && !callerName.isBlank()) ? callerName : callerPhone;
        String normalizedCallType = (callType != null) ? callType.toLowerCase() : "voice";

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Incoming call push (DATA-ONLY) to {}: caller={}, type={}, callId={}",
                    receiverPhone, displayName, normalizedCallType, callId);
            return;
        }

        try {
            AndroidConfig androidConfig = AndroidConfig.builder()
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .setTtl(45_000L) // 45 seconds TTL
                    .build();

            Message msg = Message.builder()
                    .setToken(fcmToken)
                    .setAndroidConfig(androidConfig)
                    .putData("type", "incoming_call")
                    .putData("callId", callId != null ? callId : "")
                    .putData("callerId", callerPhone != null ? callerPhone : "")
                    .putData("callerName", displayName)
                    .putData("receiverId", receiverPhone)
                    .putData("callType", normalizedCallType)
                    .putData("channelName", channelName != null ? channelName : "")
                    .putData("agoraAppId", agoraAppId != null ? agoraAppId : "")
                    .putData("agoraToken", receiverToken != null ? receiverToken : "")
                    .putData("startedAt", startedAt != null ? startedAt : java.time.Instant.now().toString())
                    .build();

            deliver(msg, fcmToken, receiverPhone, "incoming_call");
        } catch (Exception e) {
            log.error("Failed to send FCM incoming_call push to {}: {}", receiverPhone, e.getMessage());
        }
    }

    /**
     * Send call_cancelled data push notification to dismiss ringing UI on callee device.
     */
    @Async
    public void sendCallCancelledPush(String receiverPhone, String callId, String reason) {
        if (receiverPhone == null || receiverPhone.isBlank()) {
            return;
        }

        Optional<User> recipientOpt = userRepository.findByPhoneNormalized(receiverPhone);
        if (recipientOpt.isEmpty()) {
            return;
        }

        User recipient = recipientOpt.get();
        String fcmToken = recipient.getFcmToken();
        if (!isValidFcmToken(fcmToken)) {
            return;
        }

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Call cancelled push to {}: callId={}, reason={}", receiverPhone, callId, reason);
            return;
        }

        try {
            AndroidConfig androidConfig = AndroidConfig.builder()
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .setTtl(30_000L)
                    .build();

            Message msg = Message.builder()
                    .setToken(fcmToken)
                    .setAndroidConfig(androidConfig)
                    .putData("type", "call_cancelled")
                    .putData("callId", callId != null ? callId : "")
                    .putData("reason", reason != null ? reason : "CANCELLED")
                    .build();

            String response = FirebaseMessaging.getInstance().send(msg);
            log.info("FCM call_cancelled push sent to {} successfully: {}", receiverPhone, response);
        } catch (Exception e) {
            log.error("Failed to send FCM call_cancelled push to {}: {}", receiverPhone, e.getMessage());
        }
    }

    /**
     * Send missed call notification (displays in notification shade).
     */
    @Async
    public void sendMissedCallNotification(String receiverPhone, String callerName, String callType, String callId) {
        if (receiverPhone == null || receiverPhone.isBlank()) {
            return;
        }

        Optional<User> recipientOpt = userRepository.findByPhoneNormalized(receiverPhone);
        if (recipientOpt.isEmpty()) {
            return;
        }

        User recipient = recipientOpt.get();
        String fcmToken = recipient.getFcmToken();
        if (!isValidFcmToken(fcmToken)) {
            return;
        }

        boolean isVideo = "VIDEO".equalsIgnoreCase(callType) || "video".equalsIgnoreCase(callType);
        String title = "Missed " + (isVideo ? "Video Call" : "Voice Call");
        String body = (callerName != null && !callerName.isBlank() ? callerName : "Someone") + " called you";

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Missed call notification to {}: [{}] - {}", receiverPhone, title, body);
            return;
        }

        try {
            Notification notification = Notification.builder()
                    .setTitle(title)
                    .setBody(body)
                    .build();

            AndroidConfig androidConfig = AndroidConfig.builder()
                    .setNotification(AndroidNotification.builder()
                            .setChannelId("calls")
                            .setPriority(AndroidNotification.Priority.DEFAULT)
                            .setDefaultSound(true)
                            .build())
                    .build();

            Message msg = Message.builder()
                    .setToken(fcmToken)
                    .setNotification(notification)
                    .setAndroidConfig(androidConfig)
                    .putData("type", "missed_call")
                    .putData("callId", callId != null ? callId : "")
                    .putData("callerName", callerName != null ? callerName : "")
                    .putData("callType", isVideo ? "video" : "voice")
                    .build();

            String response = FirebaseMessaging.getInstance().send(msg);
            log.info("FCM missed_call notification sent to {} successfully: {}", receiverPhone, response);
        } catch (Exception e) {
            log.error("Failed to send FCM missed_call notification to {}: {}", receiverPhone, e.getMessage());
        }
    }

    public void sendCallNotification(String callerNumber, String receiverNumber, String channelName, String agoraAppId, String agoraToken, String callType) {
        sendIncomingCallPush(
                java.util.UUID.randomUUID().toString(),
                callerNumber,
                callerNumber,
                receiverNumber,
                callType,
                channelName,
                agoraAppId,
                agoraToken,
                java.time.LocalDateTime.now().toString()
        );
    }

    /**
     * Send Meet Safe push notifications (Session start, Check-in prompt, Safety confirmation, or Emergency SOS).
     */
    @Async
    public void sendMeetSafeNotification(
            String recipientNumber,
            String title,
            String body,
            String sessionId,
            String eventType,
            java.util.Map<String, String> additionalData
    ) {
        if (recipientNumber == null || recipientNumber.isBlank()) {
            return;
        }

        Optional<User> recipientOpt = userRepository.findByPhoneNormalized(recipientNumber);
        if (recipientOpt.isEmpty()) {
            log.debug("Meet Safe notification skipped: recipient not found for number {}", recipientNumber);
            return;
        }

        User recipient = recipientOpt.get();
        String fcmToken = recipient.getFcmToken();
        if (!isValidFcmToken(fcmToken)) {
            log.warn("Meet Safe notification skipped: recipient {} has no valid FCM token", recipientNumber);
            return;
        }

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Meet Safe notification to {}: [{}] - {} (Event: {})",
                    recipientNumber, title, body, eventType);
            return;
        }

        try {
            boolean isEmergency = "EMERGENCY".equalsIgnoreCase(eventType);
            Notification notification = Notification.builder()
                    .setTitle(title)
                    .setBody(body)
                    .build();

            AndroidConfig androidConfig = AndroidConfig.builder()
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .setNotification(AndroidNotification.builder()
                            .setChannelId(isEmergency ? "emergency" : "meetsafe")
                            .setPriority(AndroidNotification.Priority.MAX)
                            .setDefaultSound(true)
                            .setDefaultVibrateTimings(true)
                            .setVisibility(AndroidNotification.Visibility.PUBLIC)
                            .build())
                    .build();

            Message.Builder msgBuilder = Message.builder()
                    .setToken(fcmToken)
                    .setNotification(notification)
                    .setAndroidConfig(androidConfig)
                    .putData("type", "MEET_SAFE")
                    .putData("eventType", eventType != null ? eventType : "UPDATE")
                    .putData("sessionId", sessionId != null ? sessionId : "");

            if (additionalData != null) {
                additionalData.forEach((k, v) -> {
                    if (k != null && v != null) {
                        msgBuilder.putData(k, v);
                    }
                });
            }

            String response = FirebaseMessaging.getInstance().send(msgBuilder.build());
            log.info("FCM Meet Safe notification sent to {} successfully: {}", recipientNumber, response);

        } catch (Exception e) {
            log.error("Failed to send FCM Meet Safe notification to {}: {}", recipientNumber, e.getMessage());
        }
    }

    /**
     * Send connection request / accepted push notification to target user.
     */
    public void sendConnectionNotification(String recipientNumber, String title, String body, String type, String senderNumber) {
        if (recipientNumber == null || recipientNumber.isBlank()) {
            return;
        }

        Optional<User> recipientOpt = userRepository.findByPhoneNormalized(recipientNumber);
        if (recipientOpt.isEmpty()) {
            return;
        }

        String fcmToken = recipientOpt.get().getFcmToken();
        if (!isValidFcmToken(fcmToken)) {
            return;
        }

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Connection notification to {}: [{}] - {}", recipientNumber, title, body);
            return;
        }

        try {
            Notification notification = Notification.builder()
                    .setTitle(title)
                    .setBody(body)
                    .build();

            AndroidConfig androidConfig = AndroidConfig.builder()
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .setNotification(AndroidNotification.builder()
                            .setChannelId("default")
                            .setPriority(AndroidNotification.Priority.MAX)
                            .setDefaultSound(true)
                            .setDefaultVibrateTimings(true)
                            .build())
                    .build();

            Message msg = Message.builder()
                    .setToken(fcmToken)
                    .setNotification(notification)
                    .setAndroidConfig(androidConfig)
                    .putData("type", type != null ? type : "CONNECTION_ALERT")
                    .putData("senderId", senderNumber != null ? senderNumber : "")
                    .build();

            String response = FirebaseMessaging.getInstance().send(msg);
            log.info("FCM Connection notification sent to {}: {}", recipientNumber, response);
        } catch (Exception e) {
            log.error("Failed to send FCM Connection notification to {}: {}", recipientNumber, e.getMessage());
        }
    }

   
    public BroadcastNotificationResponse sendBroadcastNotification(BroadcastNotificationRequest request) {
        if (request == null || request.getTitle() == null || request.getTitle().isBlank()
                || request.getBody() == null || request.getBody().isBlank()) {
            return BroadcastNotificationResponse.builder()
                    .success(false)
                    .message("Invalid broadcast request: Title and Body are required")
                    .sentAt(LocalDateTime.now())
                    .build();
        }

        // Tokens only: loading every User row also loaded every avatar into memory.
        int totalUsers = (int) userRepository.count();

        List<String> validTokens = userRepository.findAllFcmTokens().stream()
                .filter(this::isValidFcmToken)
                .distinct()
                .collect(Collectors.toList());

        int eligibleTokens = validTokens.size();
        log.info("Starting admin broadcast '{}' to {} eligible devices (out of {} total users)",
                request.getTitle(), eligibleTokens, totalUsers);

        if (eligibleTokens == 0) {
            return BroadcastNotificationResponse.builder()
                    .success(true)
                    .message("No active devices with valid FCM tokens found to receive broadcast")
                    .totalUsers(totalUsers)
                    .eligibleTokens(0)
                    .successCount(0)
                    .failureCount(0)
                    .sentAt(LocalDateTime.now())
                    .build();
        }

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Broadcast push dispatched to {} devices: [{}] - {}",
                    eligibleTokens, request.getTitle(), request.getBody());
            return BroadcastNotificationResponse.builder()
                    .success(true)
                    .message("[SIMULATION] Broadcast successfully dispatched to " + eligibleTokens + " devices (Firebase mock mode)")
                    .totalUsers(totalUsers)
                    .eligibleTokens(eligibleTokens)
                    .successCount(eligibleTokens)
                    .failureCount(0)
                    .sentAt(LocalDateTime.now())
                    .build();
        }

        java.util.concurrent.atomic.AtomicInteger totalSuccess = new java.util.concurrent.atomic.AtomicInteger(0);
        java.util.concurrent.atomic.AtomicInteger totalFailure = new java.util.concurrent.atomic.AtomicInteger(0);

        Notification notification = Notification.builder()
                .setTitle(request.getTitle())
                .setBody(request.getBody())
                .setImage(request.getImageUrl())
                .build();

        AndroidConfig androidConfig = AndroidConfig.builder()
                .setPriority(AndroidConfig.Priority.HIGH)
                .setNotification(AndroidNotification.builder()
                        .setChannelId("default")
                        .setPriority(AndroidNotification.Priority.MAX)
                        .setDefaultSound(true)
                        .setDefaultVibrateTimings(true)
                        .setVisibility(AndroidNotification.Visibility.PUBLIC)
                        .build())
                .build();

        // One FCM call per 500 devices (the multicast limit) instead of one call per device on the
        // shared ForkJoin pool: 10K users is 20 requests, and the common pool stays free.
        java.util.List<String> tokens = new java.util.ArrayList<>(validTokens);
        String timestamp = LocalDateTime.now().toString();
        for (int from = 0; from < tokens.size(); from += 500) {
            java.util.List<String> batch = tokens.subList(from, Math.min(from + 500, tokens.size()));
            try {
                com.google.firebase.messaging.MulticastMessage.Builder builder =
                        com.google.firebase.messaging.MulticastMessage.builder()
                                .addAllTokens(batch)
                                .setNotification(notification)
                                .setAndroidConfig(androidConfig)
                                .putData("type", "ADMIN_BROADCAST")
                                .putData("title", request.getTitle())
                                .putData("body", request.getBody())
                                .putData("timestamp", timestamp);
                if (request.getData() != null && !request.getData().isEmpty()) {
                    builder.putAllData(request.getData());
                }
                com.google.firebase.messaging.BatchResponse response =
                        FirebaseMessaging.getInstance().sendEachForMulticast(builder.build());
                totalSuccess.addAndGet(response.getSuccessCount());
                totalFailure.addAndGet(response.getFailureCount());
            } catch (Exception e) {
                log.warn("Failed to dispatch a broadcast batch of {}: {}", batch.size(), e.getMessage());
                totalFailure.addAndGet(batch.size());
            }
        }

        int successCount = totalSuccess.get();
        int failureCount = totalFailure.get();
        boolean overallSuccess = successCount > 0 || failureCount == 0;
        String statusMessage = String.format("Broadcast processed for %d devices (%d delivered, %d failed)", eligibleTokens, successCount, failureCount);

        return BroadcastNotificationResponse.builder()
                .success(overallSuccess)
                .message(statusMessage)
                .totalUsers(totalUsers)
                .eligibleTokens(eligibleTokens)
                .successCount(successCount)
                .failureCount(failureCount)
                .sentAt(LocalDateTime.now())
                .build();
    }
}

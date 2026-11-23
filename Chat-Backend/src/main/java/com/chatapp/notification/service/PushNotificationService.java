package com.chatapp.notification.service;

import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.FirebaseMessaging;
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

    private boolean isValidFcmToken(String token) {
        return token != null && !token.isBlank() && !token.startsWith("fcm_dev_") && token.length() > 20;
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
            log.warn("Push notification skipped: recipient {} has no valid FCM token (token: {})", receiverNumber, fcmToken);
            return;
        }

        String senderTitle = senderNumber;
        Optional<User> senderOpt = userRepository.findByPhoneNormalized(senderNumber);
        if (senderOpt.isPresent() && senderOpt.get().getName() != null && !senderOpt.get().getName().isBlank()) {
            senderTitle = senderOpt.get().getName();
        }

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

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Push notification (DATA-ONLY) to: {} (Token: {}): [{}] - {}",
                    receiverNumber, fcmToken, senderTitle, notificationBody);
            return;
        }

        try {
            AndroidConfig androidConfig = AndroidConfig.builder()
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .build();

            String finalChatId = (groupId != null && !groupId.isBlank()) ? groupId : senderNumber;
            String finalMessageId = (messageId != null && !messageId.isBlank()) ? messageId : java.util.UUID.randomUUID().toString();

            Message msg = Message.builder()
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
                    .build();

            String response = FirebaseMessaging.getInstance().send(msg);
            log.info("FCM data-only push notification sent to {} successfully: {}", receiverNumber, response);

        } catch (Exception e) {
            log.error("Failed to send FCM push notification to {}: {}", receiverNumber, e.getMessage());
        }
    }

    /**
     * Send OTP push notification to the user's device.
     */
    public void sendOtpNotification(String phoneNumber, String otp, String clientFcmToken) {
        if (phoneNumber == null || phoneNumber.isBlank() || otp == null || otp.isBlank()) {
            return;
        }

        String targetToken = (clientFcmToken != null && !clientFcmToken.isBlank()) ? clientFcmToken : null;
        if (targetToken == null) {
            Optional<User> userOpt = userRepository.findByPhoneNormalized(phoneNumber);
            if (userOpt.isPresent() && userOpt.get().getFcmToken() != null && !userOpt.get().getFcmToken().isBlank()) {
                targetToken = userOpt.get().getFcmToken();
            }
        }

        String title = "💬 Verification Code";
        String body = "Your verification code is: " + otp + ". Valid for 5 minutes.";

        if (!isValidFcmToken(targetToken)) {
            log.info("[OTP NOTIFICATION] No valid FCM token available for {}. Console OTP: {}", phoneNumber, otp);
            return;
        }

        if (FirebaseApp.getApps().isEmpty()) {
            log.info("[FCM DEV SIMULATION] Push notification to: {} (Token: {}): [{}] - {}",
                    phoneNumber, targetToken, title, body);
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
                            .setVisibility(AndroidNotification.Visibility.PUBLIC)
                            .build())
                    .build();

            Message msg = Message.builder()
                    .setToken(targetToken)
                    .setNotification(notification)
                    .setAndroidConfig(androidConfig)
                    .putData("type", "otp")
                    .putData("otp", otp)
                    .putData("phoneNumber", phoneNumber)
                    .build();

            String response = FirebaseMessaging.getInstance().send(msg);
            log.info("FCM OTP push notification sent to {} successfully: {}", phoneNumber, response);
        } catch (Exception e) {
            log.error("Failed to send FCM OTP notification to {}: {}", phoneNumber, e.getMessage());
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
                    .putData("startedAt", startedAt != null ? startedAt : java.time.LocalDateTime.now().toString())
                    .build();

            String response = FirebaseMessaging.getInstance().send(msg);
            log.info("FCM incoming_call data push sent to {} successfully: {}", receiverPhone, response);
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

        List<User> allUsers = userRepository.findAll();
        int totalUsers = allUsers.size();

        List<String> validTokens = allUsers.stream()
                .map(User::getFcmToken)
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

        validTokens.parallelStream().forEach(token -> {
            try {
                Message.Builder builder = Message.builder()
                        .setToken(token)
                        .setNotification(notification)
                        .setAndroidConfig(androidConfig)
                        .putData("type", "ADMIN_BROADCAST")
                        .putData("title", request.getTitle())
                        .putData("body", request.getBody())
                        .putData("timestamp", LocalDateTime.now().toString());

                if (request.getData() != null && !request.getData().isEmpty()) {
                    builder.putAllData(request.getData());
                }

                String response = FirebaseMessaging.getInstance().send(builder.build());
                log.debug("Broadcast notification delivered to token: {}", response);
                totalSuccess.incrementAndGet();
            } catch (Exception e) {
                log.warn("Failed to dispatch broadcast to token {}: {}", token, e.getMessage());
                totalFailure.incrementAndGet();
            }
        });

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

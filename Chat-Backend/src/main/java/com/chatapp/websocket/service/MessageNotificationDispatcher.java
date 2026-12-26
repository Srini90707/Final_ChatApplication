package com.chatapp.websocket.service;

import com.chatapp.chat.util.UserIdNormaliser;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.chat.service.ChatMuteService;
import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.websocket.dto.ChatMessageDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Sends push notifications for a newly saved message off the request thread.
 *
 * Per-recipient mute checks are database queries and were previously executed synchronously
 * inside the send request (one query per group member), so the sender waited for them before
 * the message was confirmed. They are not needed to confirm the send, so they run here.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MessageNotificationDispatcher {

    private final ChatMuteService chatMuteService;
    private final PushNotificationService pushNotificationService;
    private final UserRepository userRepository;
    private final com.chatapp.chat.repository.ChatMuteRepository chatMuteRepository;
    private final com.chatapp.user.service.UserNameCache userNameCache;
    private final com.chatapp.chat.service.GroupInfoCache groupInfoCache;

    @Async
    public void notifyDirectRecipient(ChatMessageDto message) {
        String receiver = message.getReceiverId();
        if (receiver == null || receiver.isBlank()) {
            return;
        }
        try {
            if (chatMuteService.isMuted(receiver, message.getSenderId())) {
                log.debug("Push suppressed: conversation {} -> {} is muted by recipient", message.getSenderId(), receiver);
                return;
            }
            // Sender name from memory (was a user query per pushed message); null falls back to
            // the number inside sendChatNotification.
            pushNotificationService.sendChatNotification(
                    message.getSenderId(), receiver, message.getText(), message.getMessageType(), message.getId(), null,
                    userNameCache.name(message.getSenderId()), null);
        } catch (Exception e) {
            log.warn("Push notification dispatch failed for {}: {}", receiver, e.getMessage());
        }
    }

    @Async
    public void notifyGroupMembers(ChatMessageDto message, List<String> memberIds) {
        String groupId = message.getGroupId();
        // Resolved once per message instead of once per member, and served from memory: names
        // change rarely (profile edit, group rename), and both evict their cache entry.
        String cachedSenderName = userNameCache.name(message.getSenderId());
        String senderName = cachedSenderName != null ? cachedSenderName : message.getSenderId();
        String groupName = groupId == null ? null : groupInfoCache.name(groupId);
        // Two queries per message regardless of group size (mutes and recipients; the names above
        // are cached), then batched FCM requests: previously 2-3 queries and one blocking FCM call per member.
        String sender = UserIdNormaliser.normalise(message.getSenderId());
        Set<String> recipients = new LinkedHashSet<>();
        for (String memberId : memberIds) {
            String norm = UserIdNormaliser.normalise(memberId);
            if (norm != null && !norm.isBlank() && !norm.equals(sender)) recipients.add(norm);
        }
        if (recipients.isEmpty()) return;
        try {
            if (groupId != null) {
                recipients.removeAll(new HashSet<>(chatMuteRepository.findMutedUserIds(groupId.trim(), recipients, LocalDateTime.now())));
            }
            if (recipients.isEmpty()) return;
            Map<String, String> tokens = new LinkedHashMap<>();
            for (User user : userRepository.findAllByLast10In(recipients)) {
                String norm = UserIdNormaliser.normalise(user.getNumber());
                if (recipients.contains(norm) && user.getFcmToken() != null && !user.getFcmToken().isBlank()) {
                    tokens.put(norm, user.getFcmToken());
                }
            }
            pushNotificationService.sendGroupChatNotifications(message.getSenderId(), tokens, message.getText(),
                    message.getMessageType(), message.getId(), groupId, senderName, groupName);
        } catch (Exception e) {
            log.warn("Group push dispatch failed for group {}: {}", groupId, e.getMessage());
        }
    }
}

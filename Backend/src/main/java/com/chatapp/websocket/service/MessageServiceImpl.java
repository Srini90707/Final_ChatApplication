package com.chatapp.websocket.service;

import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.websocket.dto.ChatHistoryResponse;
import com.chatapp.websocket.dto.ChatMessageDto;
import com.chatapp.websocket.entity.ChatMessage;
import com.chatapp.websocket.mapper.ChatMessageMapper;
import com.chatapp.websocket.repository.ChatMessageRepository;
import com.chatapp.chat.repository.ChatGroupRepository;
import com.chatapp.chat.repository.GroupMemberRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MessageServiceImpl implements MessageService {

    private final ChatMessageRepository messageRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final com.chatapp.notification.service.PushNotificationService pushNotificationService;
    private final ChatMessageMapper chatMessageMapper;
    private final GroupMemberRepository groupMemberRepository;
    private final ChatGroupRepository groupRepository;

    @Override
    @Transactional
    public ChatMessageDto sendMessage(ChatMessageDto dto) {
        String type = (dto.getMessageType() != null && !dto.getMessageType().isBlank())
                ? dto.getMessageType()
                : "text";
        String content = dto.getText() != null ? dto.getText() : "";

        LocalDateTime now = LocalDateTime.now();

        // 1. Normalise sender and receiver IDs before persisting
        String normalisedSenderId = UserIdNormaliser.normalise(dto.getSenderId());
        String normalisedReceiverId = (dto.getReceiverId() != null && !dto.getReceiverId().isBlank())
                ? UserIdNormaliser.normalise(dto.getReceiverId())
                : null;
        String groupId = dto.getGroupId();

        ChatMessage entity = ChatMessage.builder()
                .senderId(normalisedSenderId)
                .receiverId(normalisedReceiverId)
                .groupId(groupId)
                .content(content)
                .status("sent")
                .messageType(type)
                .attachmentUrl(dto.getAttachmentUrl())
                .attachmentName(dto.getAttachmentName())
                .attachmentSize(dto.getAttachmentSize())
                .createdAt(now)
                .build();

        ChatMessage saved = messageRepository.save(entity);
        LocalDateTime createdTime = saved.getCreatedAt() != null ? saved.getCreatedAt() : now;

        // 2. Prepare the payload to broadcast
        ChatMessageDto responseDto = ChatMessageDto.builder()
                .id(saved.getId())
                .senderId(saved.getSenderId())
                .receiverId(saved.getReceiverId())
                .groupId(saved.getGroupId())
                .text(saved.getContent())
                .status(saved.getStatus())
                .messageType(saved.getMessageType())
                .attachmentUrl(saved.getAttachmentUrl())
                .attachmentName(saved.getAttachmentName())
                .attachmentSize(saved.getAttachmentSize())
                .timestamp(createdTime.format(DateTimeFormatter.ISO_DATE_TIME))
                .build();

        // 3a. If group message, broadcast to group room topic AND to all member queues
        if (saved.getGroupId() != null && !saved.getGroupId().isBlank()) {
            String groupTopic = "/topic/group." + saved.getGroupId();
            messagingTemplate.convertAndSend(groupTopic, responseDto);
            log.info("Broadcasted group message [{}] to {}", saved.getId(), groupTopic);

            // Also push to every group member's private queue so their conversation list updates in real-time
            try {
                List<String> memberUserIds = groupMemberRepository.findUserIdsByGroupId(saved.getGroupId());
                for (String memberId : memberUserIds) {
                    if (memberId != null && !memberId.equals(saved.getSenderId())) {
                        messagingTemplate.convertAndSendToUser(memberId, "/queue/messages", responseDto);
                        if (memberId.startsWith("+")) {
                            messagingTemplate.convertAndSendToUser(memberId.substring(1), "/queue/messages", responseDto);
                        } else {
                            messagingTemplate.convertAndSendToUser("+" + memberId, "/queue/messages", responseDto);
                        }

                        // Send push notification to group member
                        try {
                            pushNotificationService.sendChatNotification(
                                    saved.getSenderId(),
                                    memberId,
                                    saved.getContent(),
                                    saved.getMessageType()
                            );
                        } catch (Exception e) {
                            log.debug("Push notification skipped for member {}: {}", memberId, e.getMessage());
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to dispatch group message to individual member queues: {}", e.getMessage());
            }

            // Update group's updatedAt timestamp
            try {
                groupRepository.findById(saved.getGroupId()).ifPresent(group -> {
                    group.setUpdatedAt(now);
                    groupRepository.save(group);
                });
            } catch (Exception e) {
                log.debug("Failed to update group timestamp: {}", e.getMessage());
            }
        }

        // 3b. Push in real-time to the recipient's private queue: /user/{receiverId}/queue/messages (for direct 1-to-1)
        String receiver = saved.getReceiverId() != null ? saved.getReceiverId().trim() : "";
        if (!receiver.isEmpty()) {
            messagingTemplate.convertAndSendToUser(
                    receiver,
                    "/queue/messages",
                    responseDto
            );

            // Also send to alternate formatting (with or without '+') for compatibility
            if (receiver.startsWith("+")) {
                messagingTemplate.convertAndSendToUser(receiver.substring(1), "/queue/messages", responseDto);
            } else {
                messagingTemplate.convertAndSendToUser("+" + receiver, "/queue/messages", responseDto);
            }

            // Broadcast to the shared conversation room topic: /topic/chat.{roomId}
            String roomId = getRoomId(saved.getSenderId(), saved.getReceiverId());
            messagingTemplate.convertAndSend("/topic/chat." + roomId, responseDto);

            // Also broadcast to 10-digit room topic in case client connected with 10 digits
            String room10 = getRoomId10(saved.getSenderId(), saved.getReceiverId());
            if (!room10.equals(roomId)) {
                messagingTemplate.convertAndSend("/topic/chat." + room10, responseDto);
            }
        }

        log.info("Message [{}] successfully saved and dispatched", saved.getId());

        // 4. Send Firebase push notification to recipient's device if direct message
        if (!receiver.isEmpty()) {
            try {
                pushNotificationService.sendChatNotification(
                        saved.getSenderId(),
                        saved.getReceiverId(),
                        saved.getContent(),
                        saved.getMessageType()
                );
            } catch (Exception e) {
                log.warn("Push notification dispatch failed: {}", e.getMessage());
            }
        }

        return responseDto;
    }

    @Override
    public ChatHistoryResponse getChatHistory(String otherUserId, int page, int size) {
        // 1. Resolve the current user from SecurityContextHolder, never from a request parameter
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new AccessDeniedException("User is not authenticated");
        }
        String currentUserId = authentication.getName();

        // 2. Reject negative page with a 400
        if (page < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page index must not be negative");
        }

        // 3. Cap size at 100; default 50
        if (size <= 0) {
            size = 50;
        } else if (size > 100) {
            size = 100;
        }

        // 4. Normalise both IDs before querying
        String user1 = UserIdNormaliser.normalise(currentUserId);
        String user2 = UserIdNormaliser.normalise(otherUserId);

        // 5. Query with PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<ChatMessage> messagePage = messageRepository.findChatHistory(user1, user2, pageable);

        // 6. Reverse the returned content to ascending order before putting it in response
        List<ChatMessage> entities = new ArrayList<>(messagePage.getContent());
        Collections.reverse(entities);

        // 7. Map entities to DTOs with MapStruct mapper
        List<ChatMessageDto> messageDtos = chatMessageMapper.toDtoList(entities);

        return ChatHistoryResponse.builder()
                .messages(messageDtos)
                .page(messagePage.getNumber())
                .size(messagePage.getSize())
                .totalElements(messagePage.getTotalElements())
                .hasMore(messagePage.hasNext())
                .build();
    }

    @Override
    public List<ChatMessageDto> getChatHistory(String currentUser, String otherUser) {
        String u1 = UserIdNormaliser.normalise(currentUser);
        String u2 = UserIdNormaliser.normalise(otherUser);
        Pageable pageable = PageRequest.of(0, 100, Sort.by(Sort.Direction.ASC, "createdAt"));
        Page<ChatMessage> pageResult = messageRepository.findChatHistory(u1, u2, pageable);
        return chatMessageMapper.toDtoList(pageResult.getContent());
    }

    @Override
    @Transactional
    public ChatMessageDto updateMessage(String messageId, String newContent, String senderId) {
        // 1. Validation: Message ID and content must not be blank
        if (messageId == null || messageId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message ID must not be blank");
        }
        if (newContent == null || newContent.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message content must not be blank");
        }

        // 2. Lookup existing message entity in DB
        ChatMessage message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found: " + messageId));

        // 3. Security / Authorization: only original sender can edit their own message
        String normalisedEditor = UserIdNormaliser.normalise(senderId);
        String normalisedOriginalSender = UserIdNormaliser.normalise(message.getSenderId());

        if (normalisedEditor == null || !normalisedEditor.equals(normalisedOriginalSender)) {
            log.warn("Unauthorized edit attempt for message [{}] by user [{}] (actual sender: [{}])",
                    messageId, senderId, message.getSenderId());
            throw new AccessDeniedException("You are not authorized to edit this message");
        }

        // 4. Update the entity state
        message.setContent(newContent.trim());
        message.setIsEdited(true);
        message.setUpdatedAt(LocalDateTime.now());

        ChatMessage updated = messageRepository.save(message);
        log.info("Message [{}] edited successfully by user [{}]", messageId, senderId);

        // 5. Convert entity to DTO for response and real-time broadcasting
        ChatMessageDto responseDto = chatMessageMapper.toDto(updated);

        // 6. Real-time WebSocket synchronization
        if (updated.getGroupId() != null && !updated.getGroupId().isBlank()) {
            // Group chat: broadcast to group topic and all member queues
            String groupTopic = "/topic/group." + updated.getGroupId();
            messagingTemplate.convertAndSend(groupTopic, responseDto);

            try {
                List<String> memberUserIds = groupMemberRepository.findUserIdsByGroupId(updated.getGroupId());
                for (String memberId : memberUserIds) {
                    if (memberId != null) {
                        dispatchToUserQueues(memberId, responseDto);
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to dispatch edited group message to member queues: {}", e.getMessage());
            }
        } else {
            // Direct 1-on-1 chat: broadcast to shared conversation room topic
            String roomId = getRoomId(updated.getSenderId(), updated.getReceiverId());
            messagingTemplate.convertAndSend("/topic/chat." + roomId, responseDto);

            String room10 = getRoomId10(updated.getSenderId(), updated.getReceiverId());
            if (!room10.equals(roomId)) {
                messagingTemplate.convertAndSend("/topic/chat." + room10, responseDto);
            }

            // Push to recipient's private queue
            if (updated.getReceiverId() != null && !updated.getReceiverId().isBlank()) {
                dispatchToUserQueues(updated.getReceiverId(), responseDto);
            }

            // Also push to sender's private queue (to sync other open tabs/devices)
            dispatchToUserQueues(updated.getSenderId(), responseDto);
        }

        return responseDto;
    }

    @Override
    @Transactional
    public ChatMessageDto updateMessage(String messageId, String newContent) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new AccessDeniedException("User is not authenticated");
        }
        return updateMessage(messageId, newContent, authentication.getName());
    }

    @Override
    @Transactional
    public ChatMessageDto deleteMessage(String messageId, String userId, String deleteType) {
        // 1. Validation: Message ID must not be blank
        if (messageId == null || messageId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message ID must not be blank");
        }

        // 2. Lookup existing message entity in DB
        ChatMessage message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found: " + messageId));

        String normalisedUser = UserIdNormaliser.normalise(userId);
        String normalisedSender = UserIdNormaliser.normalise(message.getSenderId());
        String normalisedReceiver = UserIdNormaliser.normalise(message.getReceiverId());

        boolean isDeleteForEveryone = "FOR_EVERYONE".equalsIgnoreCase(deleteType);

        if (isDeleteForEveryone) {
            // Delete for everyone: only the original sender can delete for everyone
            if (normalisedUser == null || !normalisedUser.equals(normalisedSender)) {
                log.warn("Unauthorized delete for everyone attempt for message [{}] by user [{}] (actual sender: [{}])",
                        messageId, userId, message.getSenderId());
                throw new AccessDeniedException("You are not authorized to delete this message for everyone");
            }

            // Soft-delete tombstoning: wipe sensitive content and media attachments
            message.setContent("This message was deleted");
            message.setStatus("deleted");
            message.setIsDeleted(true);
            message.setAttachmentUrl(null);
            message.setAttachmentName(null);
            message.setAttachmentSize(null);
            message.setUpdatedAt(LocalDateTime.now());

            ChatMessage updated = messageRepository.save(message);
            log.info("Message [{}] deleted for everyone by user [{}]", messageId, userId);

            ChatMessageDto responseDto = chatMessageMapper.toDto(updated);
            responseDto.setDeleteType("FOR_EVERYONE");

            // Real-time WebSocket synchronization for all participants
            broadcastDeletion(updated, responseDto);

            return responseDto;
        } else {
            // Delete for me: either sender or recipient can delete for themselves
            boolean isParticipant = (normalisedUser != null && (normalisedUser.equals(normalisedSender) || normalisedUser.equals(normalisedReceiver)));
            if (!isParticipant && (message.getGroupId() == null || message.getGroupId().isBlank())) {
                log.warn("Unauthorized delete for me attempt for message [{}] by non-participant [{}]",
                        messageId, userId);
                throw new AccessDeniedException("You are not authorized to delete this message");
            }

            String existing = message.getDeletedByUsers() != null ? message.getDeletedByUsers() : "";
            if (!existing.contains("," + normalisedUser + ",")) {
                message.setDeletedByUsers(existing + (existing.endsWith(",") ? "" : ",") + normalisedUser + ",");
            }

            ChatMessage updated = messageRepository.save(message);
            log.info("Message [{}] deleted for me by user [{}]", messageId, userId);

            ChatMessageDto responseDto = chatMessageMapper.toDto(updated);
            responseDto.setDeleteType("FOR_ME");
            responseDto.setStatus("deleted_for_me");

            // Only push to the requesting user's private queue (to sync any other open tabs/devices)
            if (userId != null && !userId.isBlank()) {
                dispatchToUserQueues(userId, responseDto);
            }

            return responseDto;
        }
    }

    @Override
    @Transactional
    public ChatMessageDto deleteMessage(String messageId, String senderId) {
        return deleteMessage(messageId, senderId, "FOR_EVERYONE");
    }

    private void broadcastDeletion(ChatMessage updated, ChatMessageDto responseDto) {
        if (updated.getGroupId() != null && !updated.getGroupId().isBlank()) {
            // Group chat: broadcast deletion to group topic and all member queues
            String groupTopic = "/topic/group." + updated.getGroupId();
            messagingTemplate.convertAndSend(groupTopic, responseDto);

            try {
                List<String> memberUserIds = groupMemberRepository.findUserIdsByGroupId(updated.getGroupId());
                for (String memberId : memberUserIds) {
                    if (memberId != null) {
                        dispatchToUserQueues(memberId, responseDto);
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to dispatch deleted group message to member queues: {}", e.getMessage());
            }
        } else {
            // Direct 1-on-1 chat: broadcast deletion to shared conversation room topic
            String roomId = getRoomId(updated.getSenderId(), updated.getReceiverId());
            messagingTemplate.convertAndSend("/topic/chat." + roomId, responseDto);

            String room10 = getRoomId10(updated.getSenderId(), updated.getReceiverId());
            if (!room10.equals(roomId)) {
                messagingTemplate.convertAndSend("/topic/chat." + room10, responseDto);
            }

            // Push to recipient's private queue
            if (updated.getReceiverId() != null && !updated.getReceiverId().isBlank()) {
                dispatchToUserQueues(updated.getReceiverId(), responseDto);
            }

            // Also push to sender's private queue (to sync other open tabs/devices)
            dispatchToUserQueues(updated.getSenderId(), responseDto);
        }
    }

    @Override
    @Transactional
    public ChatMessageDto deleteMessage(String messageId) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new AccessDeniedException("User is not authenticated");
        }
        return deleteMessage(messageId, authentication.getName());
    }

    private void dispatchToUserQueues(String userId, ChatMessageDto dto) {
        if (userId == null || userId.isBlank()) return;
        messagingTemplate.convertAndSendToUser(userId, "/queue/messages", dto);
        if (userId.startsWith("+")) {
            messagingTemplate.convertAndSendToUser(userId.substring(1), "/queue/messages", dto);
        } else {
            messagingTemplate.convertAndSendToUser("+" + userId, "/queue/messages", dto);
        }
    }

    private String getRoomId(String user1, String user2) {
        String u1 = (user1 != null ? user1 : "").replaceAll("\\D", "");
        String u2 = (user2 != null ? user2 : "").replaceAll("\\D", "");
        if (u1.compareTo(u2) < 0) {
            return u1 + "_" + u2;
        } else {
            return u2 + "_" + u1;
        }
    }

    private String getRoomId10(String user1, String user2) {
        String u1 = to10Digits(user1);
        String u2 = to10Digits(user2);
        if (u1.compareTo(u2) < 0) {
            return u1 + "_" + u2;
        } else {
            return u2 + "_" + u1;
        }
    }

    private String to10Digits(String val) {
        if (val == null) return "";
        String d = val.replaceAll("\\D", "");
        return d.length() > 10 ? d.substring(d.length() - 10) : d;
    }
}

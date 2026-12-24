package com.chatapp.websocket.service;

import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.common.AfterCommit;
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
import java.util.Map;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MessageServiceImpl implements MessageService {

    private final ChatMessageRepository messageRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final ChatMessageMapper chatMessageMapper;
    private final GroupMemberRepository groupMemberRepository;
    private final ChatGroupRepository groupRepository;
    private final com.chatapp.user.repository.UserConnectionRepository connectionRepository;
    private final MessageNotificationDispatcher notificationDispatcher;
    private final com.chatapp.chat.e2ee.GroupKeyService groupKeyService;
    private final PresenceService presenceService;

    /** Message type of the call entries written by the server. */
    public static final String CALL_MESSAGE_TYPE = "call";

    @Override
    @Transactional // joins the caller's write transaction (the class default is readOnly)
    public ChatMessageDto deliverServerMessage(ChatMessage saved) {
        ChatMessageDto dto = chatMessageMapper.toDto(saved);
        AfterCommit.run(() -> broadcastUpdate(saved, dto));
        return dto;
    }

    @Override
    @Transactional
    public ChatMessageDto sendMessage(ChatMessageDto dto) {
        String type = (dto.getMessageType() != null && !dto.getMessageType().isBlank())
                ? dto.getMessageType()
                : "text";
        // Call entries are written only by the server (CallLogService); a client cannot forge one.
        if (CALL_MESSAGE_TYPE.equalsIgnoreCase(type)) {
            type = "text";
        }
        String content = dto.getText() != null ? dto.getText() : "";

        LocalDateTime now = LocalDateTime.now();

        String normalisedSenderId = UserIdNormaliser.normalise(dto.getSenderId());
        String normalisedReceiverId = (dto.getReceiverId() != null && !dto.getReceiverId().isBlank())
                ? UserIdNormaliser.normalise(dto.getReceiverId())
                : null;
        String groupId = dto.getGroupId();

        String clientMessageId = (dto.getClientMessageId() != null && !dto.getClientMessageId().isBlank())
                ? dto.getClientMessageId().trim()
                : (dto.getId() != null && dto.getId().length() == 36 ? dto.getId().trim() : null);

        if (clientMessageId != null) {
            Optional<ChatMessage> existing = messageRepository.findBySenderIdAndClientMessageId(normalisedSenderId, clientMessageId);
            if (existing.isPresent()) {
                ChatMessage ex = existing.get();
                log.info("Duplicate message with clientMessageId [{}] ignored for sender {}", clientMessageId, normalisedSenderId);
                LocalDateTime exTime = ex.getCreatedAt() != null ? ex.getCreatedAt() : now;
                return ChatMessageDto.builder()
                        .id(ex.getId())
                        .clientMessageId(ex.getClientMessageId())
                        .senderId(ex.getSenderId())
                        .receiverId(ex.getReceiverId())
                        .groupId(ex.getGroupId())
                        .text(ex.getContent())
                        .status(ex.getStatus())
                        .messageType(ex.getMessageType())
                        .attachmentUrl(ex.getAttachmentUrl())
                        .attachmentName(ex.getAttachmentName())
                        .attachmentSize(ex.getAttachmentSize())
                        .timestamp(exTime.format(DateTimeFormatter.ISO_DATE_TIME))
                        .build();
            }
        }

        if (groupId != null && !groupId.isBlank()) {
            // Members only, and only text encrypted with the group's current key (end-to-end).
            groupKeyService.validateOutgoing(groupId, normalisedSenderId, content);
        }

        // Block check runs once per send. For 1-to-1 messages a blocked pair is rejected here, so the
        // delivery step below can skip re-running the same query (it previously ran twice per message).
        boolean blockCheckedForReceiver = false;
        if (groupId == null && normalisedReceiverId != null) {
            if (connectionRepository.isBlockedBetween(normalisedSenderId, normalisedReceiverId)) {
                log.warn("Blocked message attempt between {} and {}", normalisedSenderId, normalisedReceiverId);
                throw new IllegalStateException("Cannot send message: users are blocked");
            }
            blockCheckedForReceiver = true;
        }

        ChatMessage entity = ChatMessage.builder()
                .clientMessageId(clientMessageId)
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

        ChatMessageDto responseDto = ChatMessageDto.builder()
                .id(saved.getId())
                .clientMessageId(saved.getClientMessageId())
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

        if (saved.getGroupId() != null && !saved.getGroupId().isBlank()) {
            String savedGroupId = saved.getGroupId();
            List<String> memberUserIds = groupMemberRepository.findUserIdsByGroupId(savedGroupId);

            try {
                groupRepository.findById(savedGroupId).ifPresent(group -> {
                    group.setUpdatedAt(now);
                    groupRepository.save(group);
                });
            } catch (Exception e) {
                log.debug("Failed to update group timestamp: {}", e.getMessage());
            }

            // Deliver only once the row is committed: a recipient that reacts to the frame by
            // fetching history must find the message, and a rolled-back send is never delivered.
            AfterCommit.run(() -> {
                messagingTemplate.convertAndSend("/topic/group." + savedGroupId, responseDto);
                for (String memberId : memberUserIds) {
                    if (memberId != null && !memberId.equals(responseDto.getSenderId())) {
                        dispatchToUserQueues(memberId, responseDto);
                    }
                }
                notificationDispatcher.notifyGroupMembers(responseDto, memberUserIds);
                log.debug("Group message [{}] dispatched to {} members", responseDto.getId(), memberUserIds.size());
            });
            return responseDto;
        }

        String receiver = saved.getReceiverId() != null ? saved.getReceiverId().trim() : "";
        if (!receiver.isEmpty()) {
            // saved.senderId/receiverId are the same normalised values already checked above.
            boolean isBlocked = !blockCheckedForReceiver
                    && connectionRepository.isBlockedBetween(saved.getSenderId(), receiver);
            if (isBlocked) {
                log.info("Message [{}] suppressed from delivery to recipient {}: users are blocked", saved.getId(), receiver);
                return responseDto;
            }

            String roomId = getRoomId(saved.getSenderId(), saved.getReceiverId());
            String room10 = getRoomId10(saved.getSenderId(), saved.getReceiverId());
            AfterCommit.run(() -> {
                dispatchToUserQueues(receiver, responseDto);
                messagingTemplate.convertAndSend("/topic/chat." + roomId, responseDto);
                if (!room10.equals(roomId)) {
                    messagingTemplate.convertAndSend("/topic/chat." + room10, responseDto);
                }
                // Mute check + FCM run on the async executor: the sender never waits for them.
                notificationDispatcher.notifyDirectRecipient(responseDto);
            });
        }

        log.debug("Message [{}] saved", saved.getId());
        return responseDto;
    }

    @Override
    @Transactional // write transaction: the class default is readOnly, which made this UPDATE fail with a 500
    public int markChatAsRead(String currentUserId, String contactNumber) {
        if (currentUserId == null || contactNumber == null) {
            return 0;
        }
        String normalisedCurrent = UserIdNormaliser.normalise(currentUserId);
        String normalisedContact = UserIdNormaliser.normalise(contactNumber);
        int updated = (isTenDigits(normalisedContact) && isTenDigits(normalisedCurrent))
                ? messageRepository.markMessagesAsReadFast(normalisedContact, normalisedCurrent)
                : messageRepository.markMessagesAsRead(normalisedContact, normalisedCurrent);
        log.info("Marked {} messages as READ from {} to {}", updated, normalisedContact, normalisedCurrent);
        if (updated > 0) {
            try {
                String roomId = getRoomId(normalisedCurrent, normalisedContact);
                Map<String, Object> event = Map.of(
                        "type", "read_receipt",
                        "readerId", normalisedCurrent,
                        "senderId", normalisedContact,
                        "updatedCount", updated
                );
                messagingTemplate.convertAndSend("/topic/chat." + roomId, event);
                dispatchToUserQueues(normalisedContact, ChatMessageDto.builder()
                        .senderId(normalisedContact)
                        .receiverId(normalisedCurrent)
                        .status("READ")
                        .messageType("read_receipt")
                        .build());
            } catch (Exception e) {
                log.debug("Failed to dispatch read receipt WebSocket event: {}", e.getMessage());
            }
        }
        return updated;
    }

    @Override
    @Transactional // write transaction: the class default is readOnly
    public int clearChatForUser(String currentUserId, String contactNumber) {
        String me = UserIdNormaliser.normalise(currentUserId);
        String partner = UserIdNormaliser.normalise(contactNumber);
        if (me == null || me.isBlank()) {
            throw new AccessDeniedException("User is not authenticated");
        }
        if (partner == null || partner.isBlank() || partner.equals(me)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A valid contact number is required");
        }
        int hidden = messageRepository.hideDirectConversationForUser(me, partner);
        log.info("Chat between [{}] and [{}] cleared for [{}]: {} messages hidden", me, partner, me, hidden);
        return hidden;
    }

    @Override
    public ChatHistoryResponse getChatHistory(String otherUserId, int page, int size) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new AccessDeniedException("User is not authenticated");
        }
        String currentUserId = authentication.getName();

        if (page < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page index must not be negative");
        }

        if (size <= 0) {
            size = 50;
        } else if (size > 100) {
            size = 100;
        }

        String user1 = UserIdNormaliser.normalise(currentUserId);
        String user2 = UserIdNormaliser.normalise(otherUserId);

        // Bounded: a client must not be able to request an entire history in one go.
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<ChatMessage> messagePage = messageRepository.findChatHistory(user1, user2, pageable);

        List<ChatMessage> entities = new ArrayList<>(messagePage.getContent());
        Collections.reverse(entities);

        List<ChatMessageDto> messageDtos = chatMessageMapper.toDtoList(entities);

        return ChatHistoryResponse.builder()
                .messages(messageDtos)
                .page(messagePage.getNumber())
                .size(messagePage.getSize())
                .totalElements(messagePage.getTotalElements())
                .hasMore(messagePage.hasNext())
                .build();
    }

    /**
     * Legacy history endpoint used by the mobile chat screen.
     * Returns the most recent {@value #LEGACY_HISTORY_LIMIT} messages in chronological (ascending) order.
     *
     * Previously this sorted ASC with LIMIT 100, which returned the OLDEST 100 messages, so any
     * conversation longer than 100 messages never showed its newest messages after a refresh.
     * It also issued an extra COUNT(*) query on every call; the slice query avoids that.
     */
    private static final int LEGACY_HISTORY_LIMIT = 100;

    @Override
    public List<ChatMessageDto> getChatHistory(String currentUser, String otherUser) {
        String u1 = UserIdNormaliser.normalise(currentUser);
        String u2 = UserIdNormaliser.normalise(otherUser);
        Pageable pageable = PageRequest.of(0, LEGACY_HISTORY_LIMIT, Sort.by(Sort.Direction.DESC, "createdAt"));
        List<ChatMessage> newestFirst = new ArrayList<>(messageRepository.findChatHistorySlice(u1, u2, pageable));
        Collections.reverse(newestFirst);
        return chatMessageMapper.toDtoList(newestFirst);
    }

    @Override
    public List<ChatMessageDto> getConversationPreviews(String currentUser) {
        String me = UserIdNormaliser.normalise(currentUser);
        if (me == null || me.isBlank()) {
            return List.of();
        }
        return chatMessageMapper.toDtoList(messageRepository.findLatestDirectMessagesForUser(me));
    }

    private static boolean isTenDigits(String value) {
        if (value == null || value.length() != 10) {
            return false;
        }
        for (int i = 0; i < value.length(); i++) {
            if (!Character.isDigit(value.charAt(i))) {
                return false;
            }
        }
        return true;
    }

    @Override
    @Transactional
    public ChatMessageDto updateMessage(String messageId, String newContent, String senderId) {
        if (messageId == null || messageId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message ID must not be blank");
        }
        if (newContent == null || newContent.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message content must not be blank");
        }

        ChatMessage message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found: " + messageId));

        if (CALL_MESSAGE_TYPE.equalsIgnoreCase(message.getMessageType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Call entries cannot be edited");
        }

        String normalisedEditor = UserIdNormaliser.normalise(senderId);
        String normalisedOriginalSender = UserIdNormaliser.normalise(message.getSenderId());

        if (normalisedEditor == null || !normalisedEditor.equals(normalisedOriginalSender)) {
            log.warn("Unauthorized edit attempt for message [{}] by user [{}] (actual sender: [{}])",
                    messageId, senderId, message.getSenderId());
            throw new AccessDeniedException("You are not authorized to edit this message");
        }

        if (message.getGroupId() != null && !message.getGroupId().isBlank()) {
            groupKeyService.validateOutgoing(message.getGroupId(), normalisedEditor, newContent.trim());
        }

        message.setContent(newContent.trim());
        message.setIsEdited(true);
        message.setUpdatedAt(LocalDateTime.now());

        ChatMessage updated = messageRepository.save(message);
        log.info("Message [{}] edited successfully by user [{}]", messageId, senderId);

        ChatMessageDto responseDto = chatMessageMapper.toDto(updated);

        if (updated.getGroupId() != null && !updated.getGroupId().isBlank()) {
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
            String roomId = getRoomId(updated.getSenderId(), updated.getReceiverId());
            messagingTemplate.convertAndSend("/topic/chat." + roomId, responseDto);

            String room10 = getRoomId10(updated.getSenderId(), updated.getReceiverId());
            if (!room10.equals(roomId)) {
                messagingTemplate.convertAndSend("/topic/chat." + room10, responseDto);
            }

            if (updated.getReceiverId() != null && !updated.getReceiverId().isBlank()) {
                dispatchToUserQueues(updated.getReceiverId(), responseDto);
            }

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
        if (messageId == null || messageId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message ID must not be blank");
        }

        ChatMessage message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found: " + messageId));

        String normalisedUser = UserIdNormaliser.normalise(userId);
        String normalisedSender = UserIdNormaliser.normalise(message.getSenderId());
        String normalisedReceiver = UserIdNormaliser.normalise(message.getReceiverId());

        // A call entry records something both people took part in: each can only hide it for
        // themselves.
        boolean isDeleteForEveryone = "FOR_EVERYONE".equalsIgnoreCase(deleteType)
                && !CALL_MESSAGE_TYPE.equalsIgnoreCase(message.getMessageType());

        if (isDeleteForEveryone) {
            if (normalisedUser == null || !normalisedUser.equals(normalisedSender)) {
                log.warn("Unauthorized delete for everyone attempt for message [{}] by user [{}] (actual sender: [{}])",
                        messageId, userId, message.getSenderId());
                throw new AccessDeniedException("You are not authorized to delete this message for everyone");
            }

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

            broadcastUpdate(updated, responseDto);

            return responseDto;
        } else {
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

    /** Longest accepted reaction: one emoji, including skin-tone / ZWJ sequences. */
    private static final int MAX_REACTION_LENGTH = 16;

    @Override
    @Transactional
    public ChatMessageDto reactToMessage(String messageId, String userId, String emoji) {
        if (messageId == null || messageId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message ID must not be blank");
        }
        String reaction = emoji == null ? "" : emoji.trim();
        if (reaction.length() > MAX_REACTION_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reaction must be a single emoji");
        }

        ChatMessage message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found: " + messageId));
        if (CALL_MESSAGE_TYPE.equalsIgnoreCase(message.getMessageType())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Call entries cannot be reacted to");
        }
        if (Boolean.TRUE.equals(message.getIsDeleted())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot react to a deleted message");
        }

        String reactor = UserIdNormaliser.normalise(userId);
        if (reactor == null || reactor.isBlank() || !isConversationMember(message, reactor)) {
            log.warn("Unauthorized reaction on message [{}] by [{}]", messageId, userId);
            throw new AccessDeniedException("You are not part of this conversation");
        }

        Map<String, String> reactions = new java.util.LinkedHashMap<>();
        Map<String, String> current = com.chatapp.websocket.mapper.ReactionsJson.parse(message.getReactions());
        if (current != null) {
            reactions.putAll(current);
        }
        // Tapping the same emoji again (or sending none) takes the reaction back, as in WhatsApp.
        if (reaction.isEmpty() || reaction.equals(reactions.get(reactor))) {
            reactions.remove(reactor);
        } else {
            reactions.put(reactor, reaction);
        }
        message.setReactions(com.chatapp.websocket.mapper.ReactionsJson.write(reactions));
        // Marks the frame as an update for clients. Without it, removing the last reaction produced a
        // frame without reactions that clients discarded as a repeat of the original message, so the
        // other person kept seeing the removed reaction.
        message.setUpdatedAt(LocalDateTime.now());

        ChatMessage updated = messageRepository.save(message);
        ChatMessageDto responseDto = chatMessageMapper.toDto(updated);
        // Broadcast after commit, so a client re-reading history right away sees the change.
        AfterCommit.run(() -> broadcastUpdate(updated, responseDto));
        return responseDto;
    }

    private boolean isConversationMember(ChatMessage message, String normalisedUser) {
        if (message.getGroupId() != null && !message.getGroupId().isBlank()) {
            return groupMemberRepository.findUserIdsByGroupId(message.getGroupId()).stream()
                    .anyMatch(id -> normalisedUser.equals(UserIdNormaliser.normalise(id)));
        }
        return normalisedUser.equals(UserIdNormaliser.normalise(message.getSenderId()))
                || normalisedUser.equals(UserIdNormaliser.normalise(message.getReceiverId()));
    }

    /** Pushes an updated message (deleted for everyone, reacted to) to everyone in the conversation. */
    private void broadcastUpdate(ChatMessage updated, ChatMessageDto responseDto) {
        if (updated.getGroupId() != null && !updated.getGroupId().isBlank()) {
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
                log.warn("Failed to dispatch updated group message to member queues: {}", e.getMessage());
            }
        } else {
            String roomId = getRoomId(updated.getSenderId(), updated.getReceiverId());
            messagingTemplate.convertAndSend("/topic/chat." + roomId, responseDto);

            String room10 = getRoomId10(updated.getSenderId(), updated.getReceiverId());
            if (!room10.equals(roomId)) {
                messagingTemplate.convertAndSend("/topic/chat." + room10, responseDto);
            }

            if (updated.getReceiverId() != null && !updated.getReceiverId().isBlank()) {
                dispatchToUserQueues(updated.getReceiverId(), responseDto);
            }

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
        // Every live session of this user, whatever number format it signed in with (stored ids
        // are 10 digits, session names are the registered number: guessing "+id"/"id" missed
        // "+91..." users entirely). Offline users are skipped: each send serialises the message,
        // and they get the push notification and fetch history on open.
        for (String principal : presenceService.onlinePrincipals(userId)) {
            messagingTemplate.convertAndSendToUser(principal, "/queue/messages", dto);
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

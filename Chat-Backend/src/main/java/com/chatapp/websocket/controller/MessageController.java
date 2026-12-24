package com.chatapp.websocket.controller;

import com.chatapp.websocket.dto.ChatHistoryResponse;
import com.chatapp.websocket.dto.ChatMessageDto;
import com.chatapp.websocket.service.MessageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequiredArgsConstructor
public class MessageController {

    private final MessageService messageService;
    private final SimpMessagingTemplate messagingTemplate;
    private final com.chatapp.websocket.service.PresenceService presenceService;
    private final com.chatapp.user.repository.UserConnectionRepository connectionRepository;

    /** Same threshold as the HTTP slow-request log ({@code SlowRequestLogFilter}). */
    @org.springframework.beans.factory.annotation.Value("${app.perf.slow-request-ms:1000}")
    private long slowRequestMs;

    /**
     * WEBSOCKET: Receives live messages sent to /app/chat.send
     */
    @MessageMapping("/chat.send")
    public void handleIncomingMessage(@Payload ChatMessageDto messageDto, Principal principal) {
        // The authenticated session is the sender; a senderId in the payload must never let one user
        // post as another (or into a group they are not a member of).
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return;
        }
        messageDto.setSenderId(principal.getName());

        long start = System.nanoTime();
        messageService.sendMessage(messageDto);
        long tookMs = (System.nanoTime() - start) / 1_000_000;
        if (slowRequestMs > 0 && tookMs >= slowRequestMs) {
            // WebSocket sends never pass the HTTP slow-request filter, so they are timed here.
            log.warn("Slow request: STOMP /app/chat.send ({}) in {} ms", messageDto.getMessageType(), tookMs);
        }
    }

    /**
     * WEBSOCKET: Real-time typing indicators sent to /app/chat.typing
     * Payload: { "receiverId": "+91...", "isTyping": true }
     */
    @MessageMapping("/chat.typing")
    public void handleTypingIndicator(@Payload Map<String, Object> payload, Principal principal) {
        Object rawReceiver = payload.get("receiverId");
        String receiverId = rawReceiver instanceof String r ? r : null;
        boolean isTyping = Boolean.TRUE.equals(payload.get("isTyping"));
        // The session is the sender: a senderId in the payload is never trusted.
        String senderId = (principal != null) ? principal.getName() : null;
        if (receiverId == null || receiverId.isBlank() || senderId == null) {
            return;
        }
        // Every live session of the receiver, whatever number format it signed in with ("+91...",
        // 10 digits); offline receivers cost nothing. Blocked pairs never see each other typing.
        java.util.Set<String> sessions = presenceService.onlinePrincipals(receiverId);
        if (sessions.isEmpty() || connectionRepository.isBlockedBetween(senderId, receiverId)) {
            return;
        }
        Map<String, Object> event = Map.of("userId", senderId, "isTyping", isTyping);
        for (String principalName : sessions) {
            messagingTemplate.convertAndSendToUser(principalName, "/queue/typing", event);
        }
    }

    /**
     * REST API: Paginated chat history endpoint
     * GET /api/v1/chat/history/{otherUserId}?page=0&size=50
     */
    @GetMapping("/api/v1/chat/history/{otherUserId}")
    public ResponseEntity<ChatHistoryResponse> getChatHistory(
            @PathVariable("otherUserId") String otherUserId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "50") int size
    ) {
        if (page < 0) {
            return ResponseEntity.badRequest().build();
        }
        ChatHistoryResponse response = messageService.getChatHistory(otherUserId, page, size);
        return ResponseEntity.ok(response);
    }

    /**
     * REST API: Fetches message history when a user opens a conversation screen (legacy endpoint).
     * GET /messages/{contactNumber}
     */
    @GetMapping("/messages/{contactNumber}")
    public ResponseEntity<List<ChatMessageDto>> getMessages(
            @PathVariable("contactNumber") String contactNumber,
            @RequestParam(value = "currentUser", required = false) String currentUser,
            Principal principal
    ) {
        // The authenticated identity always wins: honouring an arbitrary ?currentUser= would let any
        // signed-in user read someone else's conversation. The parameter is only a fallback.
        String activeUser = (principal != null && principal.getName() != null && !principal.getName().isBlank())
                ? principal.getName()
                : currentUser;

        String c1 = activeUser != null ? activeUser.trim() : null;
        String c2 = contactNumber != null ? contactNumber.trim() : null;

        List<ChatMessageDto> messages = messageService.getChatHistory(c1, c2);
        return ResponseEntity.ok(messages);
    }

    /**
     * REST API: latest message of each 1:1 conversation, for the conversation list (one request
     * instead of opening every chat). GET /messages/conversations/latest
     */
    @GetMapping("/messages/conversations/latest")
    public ResponseEntity<List<ChatMessageDto>> getConversationPreviews(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(messageService.getConversationPreviews(principal.getName()));
    }

    /**
     * REST API: Sends a message (saves to DB and pushes via WebSocket to recipient)
     * POST /messages
     */
    @PostMapping("/messages")
    public ResponseEntity<ChatMessageDto> postMessage(
            @RequestBody ChatMessageDto messageDto,
            Principal principal
    ) {
        // The signed-in user is always the sender (as on /app/chat.send): a senderId in the body let
        // any user post messages as someone else.
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED).build();
        }
        messageDto.setSenderId(principal.getName());

        ChatMessageDto savedMessage = messageService.sendMessage(messageDto);
        return ResponseEntity.ok(savedMessage);
    }

    /**
     * REST API: Marks all messages from a contact as READ
     * POST /messages/{contactNumber}/read
     */
    @PostMapping("/messages/{contactNumber}/read")
    public ResponseEntity<Map<String, Object>> markChatAsRead(
            @PathVariable("contactNumber") String contactNumber,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userIdParam
    ) {
        String activeUser = (principal != null) ? principal.getName() : userIdParam;
        if (activeUser == null || activeUser.isBlank()) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED).build();
        }
        int count = messageService.markChatAsRead(activeUser, contactNumber);
        return ResponseEntity.ok(Map.of("status", "success", "updatedCount", count));
    }

    /**
     * REST API: Updates an existing message's text content.
     * PUT /messages/{messageId}
     */
    @PutMapping("/messages/{messageId}")
    public ResponseEntity<ChatMessageDto> updateMessage(
            @PathVariable("messageId") String messageId,
            @RequestBody Map<String, String> payload,
            Principal principal
    ) {
        String newContent = payload.getOrDefault("text", payload.get("content"));
        String senderId = (principal != null) ? principal.getName() : payload.get("senderId");

        ChatMessageDto updated = messageService.updateMessage(messageId, newContent, senderId);
        return ResponseEntity.ok(updated);
    }

    /**
     * REST API: sets, replaces or (same emoji / empty) removes the caller's reaction on a message.
     * POST /messages/{messageId}/reactions  body: {"emoji": "👍"}
     */
    @PostMapping("/messages/{messageId}/reactions")
    public ResponseEntity<ChatMessageDto> reactToMessage(
            @PathVariable("messageId") String messageId,
            @RequestBody(required = false) Map<String, String> payload,
            Principal principal
    ) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        String emoji = payload != null ? payload.get("emoji") : null;
        return ResponseEntity.ok(messageService.reactToMessage(messageId, principal.getName(), emoji));
    }

    @MessageMapping("/chat.edit")
    public void handleEditMessage(@Payload ChatMessageDto messageDto, Principal principal) {
        String senderId = (principal != null) ? principal.getName() : messageDto.getSenderId();
        messageService.updateMessage(messageDto.getId(), messageDto.getText(), senderId);
    }

    /**
     * REST API: "Clear chat" for the caller only. Hides every message currently in the 1:1
     * conversation from the authenticated user; the contact's copy is untouched.
     * DELETE /messages/conversations/{contactNumber}
     *
     * Uses the authenticated user, never a request parameter, so nobody can clear someone else's
     * chat. (Previously the app called DELETE /messages/{contactNumber}, which the single-message
     * delete below treated as a message id and rejected with 404, so nothing was ever cleared.)
     */
    @DeleteMapping("/messages/conversations/{contactNumber}")
    public ResponseEntity<Map<String, Object>> clearConversation(
            @PathVariable("contactNumber") String contactNumber,
            Principal principal
    ) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED).build();
        }
        int hidden = messageService.clearChatForUser(principal.getName(), contactNumber);
        return ResponseEntity.ok(Map.of("status", "success", "clearedCount", hidden));
    }

    @DeleteMapping("/messages/{messageId}")
    public ResponseEntity<ChatMessageDto> deleteMessage(
            @PathVariable("messageId") String messageId,
            @RequestParam(value = "senderId", required = false) String paramSenderId,
            @RequestParam(value = "userId", required = false) String paramUserId,
            @RequestParam(value = "deleteType", defaultValue = "FOR_EVERYONE") String deleteType,
            Principal principal
    ) {
        String activeUser = (principal != null) ? principal.getName() : (paramUserId != null ? paramUserId : paramSenderId);
        ChatMessageDto deleted = messageService.deleteMessage(messageId, activeUser, deleteType);
        return ResponseEntity.ok(deleted);
    }

    
    @MessageMapping("/chat.delete")
    public void handleDeleteMessage(@Payload ChatMessageDto messageDto, Principal principal) {
        String activeUser = (principal != null) ? principal.getName() : messageDto.getSenderId();
        String deleteType = (messageDto.getDeleteType() != null && !messageDto.getDeleteType().isBlank())
                ? messageDto.getDeleteType()
                : "FOR_EVERYONE";
        messageService.deleteMessage(messageDto.getId(), activeUser, deleteType);
    }
}

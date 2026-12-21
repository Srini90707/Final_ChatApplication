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

    /**
     * WEBSOCKET: Receives live messages sent to /app/chat.send
     */
    @MessageMapping("/chat.send")
    public void handleIncomingMessage(@Payload ChatMessageDto messageDto, Principal principal) {
        if (principal != null && (messageDto.getSenderId() == null || messageDto.getSenderId().isBlank())) {
            messageDto.setSenderId(principal.getName());
        }

        messageService.sendMessage(messageDto);
    }

    /**
     * WEBSOCKET: Real-time typing indicators sent to /app/chat.typing
     * Payload: { "receiverId": "+91...", "isTyping": true }
     */
    @MessageMapping("/chat.typing")
    public void handleTypingIndicator(@Payload Map<String, Object> payload, Principal principal) {
        String receiverId = (String) payload.get("receiverId");
        Boolean isTyping = (Boolean) payload.get("isTyping");
        String senderId = (principal != null) ? principal.getName() : (String) payload.get("senderId");

        if (receiverId != null && senderId != null) {
            messagingTemplate.convertAndSendToUser(
                    receiverId,
                    "/queue/typing",
                    Map.of("userId", senderId, "isTyping", isTyping != null && isTyping)
            );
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
        if (principal != null && (messageDto.getSenderId() == null || messageDto.getSenderId().isBlank())) {
            messageDto.setSenderId(principal.getName());
        }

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

    @MessageMapping("/chat.edit")
    public void handleEditMessage(@Payload ChatMessageDto messageDto, Principal principal) {
        String senderId = (principal != null) ? principal.getName() : messageDto.getSenderId();
        messageService.updateMessage(messageDto.getId(), messageDto.getText(), senderId);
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

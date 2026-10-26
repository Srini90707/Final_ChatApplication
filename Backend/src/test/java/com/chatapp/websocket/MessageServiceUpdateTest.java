package com.chatapp.websocket;

import com.chatapp.websocket.dto.ChatMessageDto;
import com.chatapp.websocket.entity.ChatMessage;
import com.chatapp.websocket.mapper.ChatMessageMapper;
import com.chatapp.websocket.repository.ChatMessageRepository;
import com.chatapp.websocket.service.MessageServiceImpl;
import com.chatapp.chat.repository.ChatGroupRepository;
import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.notification.service.PushNotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MessageServiceUpdateTest {

    @Mock
    private ChatMessageRepository messageRepository;

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @Mock
    private PushNotificationService pushNotificationService;

    @Mock
    private ChatMessageMapper chatMessageMapper;

    @Mock
    private GroupMemberRepository groupMemberRepository;

    @Mock
    private ChatGroupRepository groupRepository;

    @InjectMocks
    private MessageServiceImpl messageService;

    private ChatMessage existingMessage;

    @BeforeEach
    void setUp() {
        existingMessage = ChatMessage.builder()
                .id("msg-123")
                .senderId("+919876543210")
                .receiverId("+919123456789")
                .content("Original hello message")
                .status("sent")
                .messageType("text")
                .createdAt(LocalDateTime.now().minusMinutes(5))
                .isEdited(false)
                .build();
    }

    @Test
    @DisplayName("updateMessage -> successfully updates content, marks as edited, and notifies WebSocket")
    void testUpdateMessage_Success() {
        when(messageRepository.findById("msg-123")).thenReturn(Optional.of(existingMessage));
        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ChatMessageDto expectedDto = ChatMessageDto.builder()
                .id("msg-123")
                .senderId("+919876543210")
                .receiverId("+919123456789")
                .text("Edited new text")
                .isEdited(true)
                .status("sent")
                .build();
        when(chatMessageMapper.toDto(any(ChatMessage.class))).thenReturn(expectedDto);

        ChatMessageDto result = messageService.updateMessage("msg-123", "Edited new text", "+919876543210");

        assertNotNull(result);
        assertEquals("Edited new text", result.getText());
        assertTrue(result.getIsEdited());

        // Verify entity mutation
        assertEquals("Edited new text", existingMessage.getContent());
        assertTrue(existingMessage.getIsEdited());
        assertNotNull(existingMessage.getUpdatedAt());

        // Verify database save
        verify(messageRepository, times(1)).save(existingMessage);

        // Verify WebSocket broadcasts
        verify(messagingTemplate, atLeastOnce()).convertAndSend(anyString(), eq(result));
    }

    @Test
    @DisplayName("updateMessage -> throws AccessDeniedException when another user tries to edit")
    void testUpdateMessage_UnauthorizedUser() {
        when(messageRepository.findById("msg-123")).thenReturn(Optional.of(existingMessage));

        assertThrows(AccessDeniedException.class, () ->
                messageService.updateMessage("msg-123", "Hacked text", "+911111111111")
        );

        verify(messageRepository, never()).save(any());
    }

    @Test
    @DisplayName("updateMessage -> throws ResponseStatusException NOT_FOUND when message does not exist")
    void testUpdateMessage_NotFound() {
        when(messageRepository.findById("non-existent")).thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class, () ->
                messageService.updateMessage("non-existent", "New content", "+919876543210")
        );
    }

    @Test
    @DisplayName("updateMessage -> throws ResponseStatusException BAD_REQUEST when content is blank")
    void testUpdateMessage_BlankContent() {
        assertThrows(ResponseStatusException.class, () ->
                messageService.updateMessage("msg-123", "   ", "+919876543210")
        );
    }

    @Test
    @DisplayName("deleteMessage -> successfully soft-deletes message, clears content and media, and notifies WebSocket")
    void testDeleteMessage_Success() {
        when(messageRepository.findById("msg-123")).thenReturn(Optional.of(existingMessage));
        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ChatMessageDto expectedDto = ChatMessageDto.builder()
                .id("msg-123")
                .senderId("+919876543210")
                .receiverId("+919123456789")
                .text("This message was deleted")
                .isDeleted(true)
                .status("deleted")
                .build();
        when(chatMessageMapper.toDto(any(ChatMessage.class))).thenReturn(expectedDto);

        ChatMessageDto result = messageService.deleteMessage("msg-123", "+919876543210");

        assertNotNull(result);
        assertEquals("This message was deleted", result.getText());
        assertTrue(result.getIsDeleted());
        assertEquals("deleted", result.getStatus());

        // Verify entity mutation
        assertEquals("This message was deleted", existingMessage.getContent());
        assertTrue(existingMessage.getIsDeleted());
        assertEquals("deleted", existingMessage.getStatus());
        assertNull(existingMessage.getAttachmentUrl());

        // Verify persistence & WebSocket broadcast
        verify(messageRepository, times(1)).save(existingMessage);
        verify(messagingTemplate, atLeastOnce()).convertAndSend(anyString(), eq(result));
    }

    @Test
    @DisplayName("deleteMessage -> throws AccessDeniedException when another user attempts deletion")
    void testDeleteMessage_UnauthorizedUser() {
        when(messageRepository.findById("msg-123")).thenReturn(Optional.of(existingMessage));

        assertThrows(AccessDeniedException.class, () ->
                messageService.deleteMessage("msg-123", "+910000000000")
        );

        verify(messageRepository, never()).save(any());
    }

    @Test
    @DisplayName("deleteMessage -> throws ResponseStatusException NOT_FOUND when message does not exist")
    void testDeleteMessage_NotFound() {
        when(messageRepository.findById("non-existent")).thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class, () ->
                messageService.deleteMessage("non-existent", "+919876543210")
        );
    }

    @Test
    @DisplayName("deleteMessage -> FOR_ME successfully adds user to deletedByUsers without clearing content for other user")
    void testDeleteMessage_ForMe_Success() {
        when(messageRepository.findById("msg-123")).thenReturn(Optional.of(existingMessage));
        when(messageRepository.save(any(ChatMessage.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ChatMessageDto expectedDto = ChatMessageDto.builder()
                .id("msg-123")
                .senderId("+919876543210")
                .receiverId("+919123456789")
                .text("Original hello message")
                .isDeleted(false)
                .status("deleted_for_me")
                .deleteType("FOR_ME")
                .build();
        when(chatMessageMapper.toDto(any(ChatMessage.class))).thenReturn(expectedDto);

        // Recipient (+919123456789) deletes "for me"
        ChatMessageDto result = messageService.deleteMessage("msg-123", "+919123456789", "FOR_ME");

        assertNotNull(result);
        assertEquals("FOR_ME", result.getDeleteType());
        assertEquals("deleted_for_me", result.getStatus());

        // Message content remains intact for the other user
        assertEquals("Original hello message", existingMessage.getContent());
        assertFalse(existingMessage.getIsDeleted());
        assertTrue(existingMessage.getDeletedByUsers().contains("9123456789"));

        verify(messageRepository, times(1)).save(existingMessage);
    }
}

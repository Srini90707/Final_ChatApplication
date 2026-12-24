package com.chatapp.websocket.service;

import com.chatapp.websocket.dto.ChatHistoryResponse;
import com.chatapp.websocket.dto.ChatMessageDto;

import java.util.List;

public interface MessageService {

    ChatMessageDto sendMessage(ChatMessageDto messageDto);

    /**
     * Delivers a message the server created itself (a call entry) to both participants of the
     * 1-to-1 conversation, once the current transaction commits. No push notification is sent.
     */
    ChatMessageDto deliverServerMessage(com.chatapp.websocket.entity.ChatMessage saved);

    ChatHistoryResponse getChatHistory(String otherUserId, int page, int size);

    List<ChatMessageDto> getChatHistory(String currentUser, String otherUser);

    /** Latest visible message of each 1:1 conversation of the user, for conversation-list previews. */
    List<ChatMessageDto> getConversationPreviews(String currentUser);

    
    ChatMessageDto updateMessage(String messageId, String newContent, String senderId);

    
    ChatMessageDto updateMessage(String messageId, String newContent);

   
    ChatMessageDto deleteMessage(String messageId, String senderId);

   
    ChatMessageDto deleteMessage(String messageId, String userId, String deleteType);

   
    ChatMessageDto deleteMessage(String messageId);
    int markChatAsRead(String currentUserId, String contactNumber);

    /**
     * Sets the user's emoji reaction on a message (one per user, replacing any previous one).
     * A blank emoji, or the emoji the user already reacted with, removes their reaction. The
     * updated message is pushed to everyone in the conversation.
     */
    ChatMessageDto reactToMessage(String messageId, String userId, String emoji);

    /**
     * Clears a 1:1 chat for the current user only ("Clear chat"): every message currently in the
     * conversation is hidden from them; the contact keeps their history.
     *
     * @return number of messages hidden
     */
    int clearChatForUser(String currentUserId, String contactNumber);
}

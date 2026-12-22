package com.chatapp.websocket.service;

import com.chatapp.websocket.dto.ChatHistoryResponse;
import com.chatapp.websocket.dto.ChatMessageDto;

import java.util.List;

public interface MessageService {

    ChatMessageDto sendMessage(ChatMessageDto messageDto);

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
     * Clears a 1:1 chat for the current user only ("Clear chat"): every message currently in the
     * conversation is hidden from them; the contact keeps their history.
     *
     * @return number of messages hidden
     */
    int clearChatForUser(String currentUserId, String contactNumber);
}

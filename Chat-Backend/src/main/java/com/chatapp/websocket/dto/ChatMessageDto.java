package com.chatapp.websocket.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatMessageDto {

    private String id;              // Unique message ID (UUID or generated on client)
    private String clientMessageId; // Client-generated UUID for idempotency
    private String senderId;        // Mobile number of the sender (e.g. "+917672010079")
    private String receiverId;      // Mobile number of the recipient (for 1-on-1 direct messages)
    private String groupId;         // Group ID (for multi-user group chat broadcasts)
    private String text;            // Message text body
    private String timestamp;       // ISO timestamp string
    private String status;          // "sending", "sent", "delivered", "read"
    private String messageType;     // "text", "image", "pdf", "document", "audio", "video"
    private String attachmentUrl;   // URL to download/view the uploaded media
    private String attachmentName;  // Original file name (e.g. document.pdf)
    private Long attachmentSize;    // File size in bytes
    private Boolean isEdited;       // Whether the message has been edited
    private Boolean isDeleted;      // Whether the message has been deleted (tombstone)
    private String updatedAt;       // ISO timestamp of the last edit
    private String deletedByUsers;  // Comma-separated user IDs who deleted for themselves
    private String deleteType;      // "FOR_ME" or "FOR_EVERYONE"
    private java.util.Map<String, String> reactions; // user id (10 digits) -> emoji; null when none
}

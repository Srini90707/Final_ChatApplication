package com.chatapp.websocket.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "chat_messages", indexes = {
    @Index(name = "idx_chat_messages_group", columnList = "group_id"),
    @Index(name = "idx_chat_messages_sender_client_id", columnList = "sender_id, client_message_id"),
    // Serves 1-to-1 history: (sender, receiver) equality + ORDER BY created_at DESC LIMIT n
    @Index(name = "idx_chat_messages_pair_created", columnList = "sender_id, receiver_id, created_at"),
    // Serves group history and "latest message per group" lookups
    @Index(name = "idx_chat_messages_group_created", columnList = "group_id, created_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(name = "client_message_id", length = 64)
    private String clientMessageId;

    @Column(name = "sender_id", nullable = false, length = 20)
    private String senderId;

    @Column(name = "receiver_id", length = 20)
    private String receiverId;

    @Column(name = "group_id", length = 36)
    private String groupId;

    @Column(name = "content", nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(name = "status", length = 20)
    private String status; // SENT, DELIVERED, READ

    @Column(name = "message_type", length = 20)
    @Builder.Default
    private String messageType = "text"; // "text", "image", "pdf", "document", "audio", "video"

    @Column(name = "attachment_url", columnDefinition = "TEXT")
    private String attachmentUrl;

    @Column(name = "attachment_name")
    private String attachmentName;

    @Column(name = "attachment_size")
    private Long attachmentSize;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "is_edited")
    @Builder.Default
    private Boolean isEdited = false;

    @Column(name = "is_deleted")
    @Builder.Default
    private Boolean isDeleted = false;

    @Column(name = "deleted_by_users", columnDefinition = "TEXT")
    @Builder.Default
    private String deletedByUsers = "";

    /**
     * Emoji reactions as JSON: {"<10-digit user id>": "<emoji>"}, one reaction per user. Null when
     * the message has none. Column added by MessageReactionsSchemaUpgrade.
     */
    @Column(name = "reactions", columnDefinition = "TEXT")
    private String reactions;
}

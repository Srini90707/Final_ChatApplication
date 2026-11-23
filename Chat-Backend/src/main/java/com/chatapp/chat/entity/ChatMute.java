package com.chatapp.chat.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "chat_mutes", uniqueConstraints = {
    @UniqueConstraint(name = "uk_user_target_mute", columnNames = {"user_id", "target_id"})
}, indexes = {
    @Index(name = "idx_chat_mutes_lookup", columnList = "user_id, target_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatMute {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(name = "user_id", nullable = false, length = 30)
    private String userId;

    @Column(name = "target_id", nullable = false, length = 100)
    private String targetId;

    @Column(name = "muted_until")
    private LocalDateTime mutedUntil;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}


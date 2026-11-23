package com.chatapp.user.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "qr_invite_tokens", indexes = {
    @Index(name = "idx_qr_token", columnList = "token", unique = true),
    @Index(name = "idx_qr_user_active", columnList = "user_id, is_revoked")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QrInviteToken {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(name = "user_id", nullable = false, length = 32)
    private String userId;

    @Column(name = "token", nullable = false, unique = true, length = 64)
    private String token;

    @Builder.Default
    @Column(name = "instant_connect", nullable = false)
    private boolean instantConnect = true;

    @Builder.Default
    @Column(name = "is_revoked", nullable = false)
    private boolean revoked = false;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    /**
     * Checks if the QR token is currently valid and usable.
     */
    public boolean isValid() {
        return !revoked && (expiresAt == null || expiresAt.isAfter(LocalDateTime.now()));
    }

    /**
     * Revokes the token so subsequent scans are rejected.
     */
    public void revoke() {
        this.revoked = true;
    }
}

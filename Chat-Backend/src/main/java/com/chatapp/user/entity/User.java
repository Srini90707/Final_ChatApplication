package com.chatapp.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @Column(name = "number", nullable = false, unique = true, length = 20, updatable = false)
    private String number;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "fcm_token", columnDefinition = "TEXT")
    private String fcmToken;

    /**
     * Short URL of the profile photo ({@code /avatars/<uuid>.jpg}); the image itself lives in
     * storage (S3), never in the database.
     */
    @Column(name = "profile_image_url", length = 512)
    private String profileImageUrl;

    @Column(name = "public_key", columnDefinition = "TEXT")
    private String publicKey;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}

package com.chatapp.user.repository;

import com.chatapp.user.entity.QrInviteToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface QrInviteTokenRepository extends JpaRepository<QrInviteToken, String> {

    /**
     * Finds a QR token by its unique encoded secret token string.
     */
    Optional<QrInviteToken> findByToken(String token);

    /**
     * Finds the current active (non-revoked) QR token for a user.
     */
    Optional<QrInviteToken> findFirstByUserIdAndRevokedFalseOrderByCreatedAtDesc(String userId);

    /**
     * Finds all active tokens for a user (useful when checking or revoking existing invites).
     */
    List<QrInviteToken> findByUserIdAndRevokedFalse(String userId);

    /**
     * Checks if an active token already exists for a user.
     */
    boolean existsByUserIdAndRevokedFalse(String userId);

    /**
     * Bulk revokes all active QR tokens for a user (e.g. when regenerating a new QR code).
     */
    @Modifying
    @Query("UPDATE QrInviteToken t SET t.revoked = true WHERE t.userId = :userId AND t.revoked = false")
    int revokeAllActiveForUser(@Param("userId") String userId);

    /**
     * Bulk deletes or revokes tokens that have passed their expiration timestamp.
     */
    @Modifying
    @Query("UPDATE QrInviteToken t SET t.revoked = true WHERE t.expiresAt < :now AND t.revoked = false")
    int revokeExpiredTokens(@Param("now") LocalDateTime now);
}

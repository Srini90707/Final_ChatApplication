package com.chatapp.security.jwt.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Server-side record of issued refresh tokens, which makes refresh tokens single use.
 *
 * Each sign-in starts a token family. Every rotation marks the presented token as used and
 * issues the next token of the same family. If a used token is ever presented again, someone holds
 * a copy of it (the client or an attacker), so the whole family is revoked and both must sign in
 * again (OAuth 2.0 Security BCP, "refresh token rotation" with reuse detection).
 *
 * Plain JDBC with {@code CREATE TABLE IF NOT EXISTS} on purpose: production runs Hibernate with
 * {@code ddl-auto=validate}, so a new JPA entity would fail validation on the first deploy.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RefreshTokenStore {

    /** Outcome of trying to consume a refresh token. */
    public enum ConsumeResult { CONSUMED, REUSED, INVALID }

    private static final String CREATE_TABLE =
            "CREATE TABLE IF NOT EXISTS refresh_tokens ("
                    + " jti VARCHAR(64) PRIMARY KEY,"
                    + " family_id VARCHAR(64) NOT NULL,"
                    + " user_number VARCHAR(64) NOT NULL,"
                    + " expires_at TIMESTAMP WITH TIME ZONE NOT NULL,"
                    + " used_at TIMESTAMP WITH TIME ZONE,"
                    + " revoked BOOLEAN NOT NULL DEFAULT FALSE,"
                    + " created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP)";
    private static final String CREATE_FAMILY_INDEX =
            "CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens (family_id)";
    private static final String CREATE_EXPIRY_INDEX =
            "CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens (expires_at)";

    private final JdbcTemplate jdbcTemplate;

    private volatile boolean schemaReady = false;

    private void ensureSchema() {
        if (schemaReady) {
            return;
        }
        synchronized (this) {
            if (schemaReady) {
                return;
            }
            jdbcTemplate.execute(CREATE_TABLE);
            jdbcTemplate.execute(CREATE_FAMILY_INDEX);
            jdbcTemplate.execute(CREATE_EXPIRY_INDEX);
            schemaReady = true;
        }
    }

    public void save(String jti, String familyId, String userNumber, Instant expiresAt) {
        ensureSchema();
        jdbcTemplate.update(
                "INSERT INTO refresh_tokens (jti, family_id, user_number, expires_at) VALUES (?, ?, ?, ?)",
                jti, familyId, userNumber, Timestamp.from(expiresAt));
    }

    /**
     * Atomically marks the token as used. Only one concurrent caller can win for a given jti, so a
     * token can never be exchanged twice.
     */
    public ConsumeResult consume(String jti, String familyId) {
        ensureSchema();
        Timestamp now = Timestamp.from(Instant.now());
        int updated = jdbcTemplate.update(
                "UPDATE refresh_tokens SET used_at = ? "
                        + "WHERE jti = ? AND family_id = ? AND used_at IS NULL AND revoked = FALSE AND expires_at > ?",
                now, jti, familyId, now);
        if (updated == 1) {
            return ConsumeResult.CONSUMED;
        }

        List<Boolean> used = jdbcTemplate.query(
                "SELECT used_at IS NOT NULL FROM refresh_tokens WHERE jti = ? AND family_id = ?",
                (rs, i) -> rs.getBoolean(1), jti, familyId);
        if (!used.isEmpty() && Boolean.TRUE.equals(used.get(0))) {
            return ConsumeResult.REUSED;
        }
        return ConsumeResult.INVALID;
    }

    public void revokeFamily(String familyId) {
        ensureSchema();
        jdbcTemplate.update("UPDATE refresh_tokens SET revoked = TRUE WHERE family_id = ?", familyId);
    }

    /** Deletes rows that expired more than a day ago; the signed token is useless by then anyway. */
    @Scheduled(fixedDelayString = "${app.jwt.refresh-token-cleanup-interval-ms:21600000}",
            initialDelayString = "${app.jwt.refresh-token-cleanup-initial-delay-ms:300000}")
    public void purgeExpired() {
        try {
            ensureSchema();
            int removed = jdbcTemplate.update(
                    "DELETE FROM refresh_tokens WHERE expires_at < ?",
                    Timestamp.from(Instant.now().minus(1, ChronoUnit.DAYS)));
            if (removed > 0) {
                log.info("Purged {} expired refresh tokens", removed);
            }
        } catch (DataAccessException e) {
            log.warn("Refresh token cleanup failed: {}", e.getMessage());
        }
    }
}

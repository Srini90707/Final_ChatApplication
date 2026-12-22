package com.chatapp.admin.security;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Admin credential state outside the {@code admin_users} entity (production validates that table's
 * schema, so new columns would fail the deploy; same JDBC pattern as RefreshTokenStore):
 * <ul>
 *   <li>{@code admin_password_resets}: the hash of the emailed reset code, its expiry and guesses;</li>
 *   <li>{@code admin_credential_changes}: when each admin's password last changed. Admin tokens
 *       issued before that moment are refused, so a reset signs out every other session.</li>
 * </ul>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AdminCredentialStore {

    /** How long a cached "password changed at" value is trusted before re-reading it. */
    private static final long CACHE_MILLIS = 60_000;

    private record Cached(Instant changedAt, long loadedAt) {
    }

    private final JdbcTemplate jdbcTemplate;
    private final ConcurrentMap<String, Cached> changedAtCache = new ConcurrentHashMap<>();
    private volatile boolean schemaReady = false;

    private void ensureSchema() {
        if (schemaReady) {
            return;
        }
        synchronized (this) {
            if (schemaReady) {
                return;
            }
            jdbcTemplate.execute("CREATE TABLE IF NOT EXISTS admin_password_resets ("
                    + " email VARCHAR(150) PRIMARY KEY,"
                    + " code_hash VARCHAR(64) NOT NULL,"
                    + " expires_at TIMESTAMP WITH TIME ZONE NOT NULL,"
                    + " attempts INT NOT NULL DEFAULT 0,"
                    + " created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbcTemplate.execute("CREATE TABLE IF NOT EXISTS admin_credential_changes ("
                    + " email VARCHAR(150) PRIMARY KEY,"
                    + " changed_at TIMESTAMP WITH TIME ZONE NOT NULL)");
            schemaReady = true;
        }
    }

    /** Stores a new reset code for the admin, replacing any earlier one. */
    public void saveResetCode(String email, String codeHash, Instant expiresAt) {
        ensureSchema();
        Timestamp exp = Timestamp.from(expiresAt);
        int updated = jdbcTemplate.update(
                "UPDATE admin_password_resets SET code_hash = ?, expires_at = ?, attempts = 0, created_at = ? WHERE email = ?",
                codeHash, exp, Timestamp.from(Instant.now()), email);
        if (updated == 0) {
            try {
                jdbcTemplate.update(
                        "INSERT INTO admin_password_resets (email, code_hash, expires_at) VALUES (?, ?, ?)",
                        email, codeHash, exp);
            } catch (DuplicateKeyException e) {
                jdbcTemplate.update(
                        "UPDATE admin_password_resets SET code_hash = ?, expires_at = ?, attempts = 0 WHERE email = ?",
                        codeHash, exp, email);
            }
        }
    }

    /**
     * Checks a reset code. Each call uses up one guess (atomically); a correct code is deleted, so it
     * works once.
     *
     * @return true only for the right, unexpired code with guesses left
     */
    public boolean consumeResetCode(String email, String codeHash, Instant now, int maxAttempts) {
        ensureSchema();
        Timestamp ts = Timestamp.from(now);
        int guessed = jdbcTemplate.update(
                "UPDATE admin_password_resets SET attempts = attempts + 1"
                        + " WHERE email = ? AND expires_at > ? AND attempts < ?",
                email, ts, maxAttempts);
        if (guessed != 1) {
            return false;
        }
        return jdbcTemplate.update(
                "DELETE FROM admin_password_resets WHERE email = ? AND code_hash = ? AND expires_at > ?",
                email, codeHash, ts) == 1;
    }

    public void deleteResetCode(String email) {
        ensureSchema();
        jdbcTemplate.update("DELETE FROM admin_password_resets WHERE email = ?", email);
    }

    /** Records a password change: admin tokens issued before {@code when} stop working. */
    public void markCredentialsChanged(String email, Instant when) {
        ensureSchema();
        Timestamp ts = Timestamp.from(when);
        int updated = jdbcTemplate.update("UPDATE admin_credential_changes SET changed_at = ? WHERE email = ?", ts, email);
        if (updated == 0) {
            try {
                jdbcTemplate.update("INSERT INTO admin_credential_changes (email, changed_at) VALUES (?, ?)", email, ts);
            } catch (DuplicateKeyException e) {
                jdbcTemplate.update("UPDATE admin_credential_changes SET changed_at = ? WHERE email = ?", ts, email);
            }
        }
        changedAtCache.put(email, new Cached(when, System.currentTimeMillis()));
    }

    /**
     * True when an admin token issued at {@code issuedAt} is still valid, i.e. not issued before
     * the admin's last password change. Token times have whole-second precision.
     */
    public boolean isSessionCurrent(String email, Instant issuedAt) {
        Optional<Instant> changedAt = changedAt(email);
        return changedAt.isEmpty() || issuedAt.getEpochSecond() >= changedAt.get().getEpochSecond();
    }

    private Optional<Instant> changedAt(String email) {
        long now = System.currentTimeMillis();
        Cached cached = changedAtCache.get(email);
        if (cached != null && now - cached.loadedAt() < CACHE_MILLIS) {
            return Optional.ofNullable(cached.changedAt());
        }
        try {
            ensureSchema();
            List<Timestamp> rows = jdbcTemplate.query(
                    "SELECT changed_at FROM admin_credential_changes WHERE email = ?",
                    (rs, i) -> rs.getTimestamp(1), email);
            Instant value = rows.isEmpty() || rows.get(0) == null ? null : rows.get(0).toInstant();
            changedAtCache.put(email, new Cached(value, now));
            return Optional.ofNullable(value);
        } catch (DataAccessException e) {
            // Fail closed: if the check cannot run, treat the session as outdated.
            log.warn("Admin session check failed: {}", e.getMessage());
            return Optional.of(Instant.MAX);
        }
    }

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 900_000)
    public void purgeExpiredResetCodes() {
        try {
            ensureSchema();
            jdbcTemplate.update("DELETE FROM admin_password_resets WHERE expires_at < ?", Timestamp.from(Instant.now()));
        } catch (DataAccessException e) {
            log.warn("Admin reset-code cleanup failed: {}", e.getMessage());
        }
    }
}

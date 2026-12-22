package com.chatapp.security.otp.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

/**
 * Server-side OTP state, one row per phone number: the 2Factor session of the code in flight,
 * how many guesses it has had, resend and hourly send counters, and the hash of the single-use
 * verification token issued after a correct code.
 *
 * Every limit is enforced with one conditional UPDATE, so concurrent requests cannot slip past a
 * cooldown or an attempt limit. Plain JDBC with {@code CREATE TABLE IF NOT EXISTS} because
 * production runs Hibernate with {@code ddl-auto=validate} (same pattern as RefreshTokenStore).
 * The JdbcTemplate joins the caller's transaction, so a verification token consumed during a
 * sign-in that then fails is restored by the rollback.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OtpSessionStore {

    /** A snapshot of one number's row. */
    public record Row(String sessionId, Instant sessionExpiresAt, int attempts, Instant lastSentAt,
                      Instant windowStart, int windowSends) {
    }

    private static final String CREATE_TABLE =
            "CREATE TABLE IF NOT EXISTS otp_sessions ("
                    + " phone VARCHAR(20) PRIMARY KEY,"
                    + " session_id VARCHAR(100),"
                    + " session_expires_at TIMESTAMP WITH TIME ZONE,"
                    + " attempts INT NOT NULL DEFAULT 0,"
                    + " last_sent_at TIMESTAMP WITH TIME ZONE,"
                    + " window_start TIMESTAMP WITH TIME ZONE,"
                    + " window_sends INT NOT NULL DEFAULT 0,"
                    + " verify_token_hash VARCHAR(64),"
                    + " verify_token_expires_at TIMESTAMP WITH TIME ZONE,"
                    + " updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP)";
    private static final String CREATE_UPDATED_INDEX =
            "CREATE INDEX IF NOT EXISTS idx_otp_sessions_updated ON otp_sessions (updated_at)";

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
            jdbcTemplate.execute(CREATE_UPDATED_INDEX);
            schemaReady = true;
        }
    }

    private void ensureRow(String phone) {
        ensureSchema();
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM otp_sessions WHERE phone = ?", Integer.class, phone);
        if (count != null && count > 0) {
            return;
        }
        try {
            jdbcTemplate.update("INSERT INTO otp_sessions (phone) VALUES (?)", phone);
        } catch (DuplicateKeyException ignored) {
            // A concurrent request created it first.
        }
    }

    public Optional<Row> find(String phone) {
        ensureSchema();
        List<Row> rows = jdbcTemplate.query(
                "SELECT session_id, session_expires_at, attempts, last_sent_at, window_start, window_sends"
                        + " FROM otp_sessions WHERE phone = ?",
                (rs, i) -> new Row(rs.getString(1), instant(rs, 2), rs.getInt(3), instant(rs, 4),
                        instant(rs, 5), rs.getInt(6)),
                phone);
        return rows.stream().findFirst();
    }

    /**
     * Claims the right to send a code now: succeeds only when the resend cooldown has passed and
     * the hourly send budget is not used up. Exactly one of several concurrent callers wins.
     */
    public boolean tryReserveSend(String phone, Instant now, long cooldownSeconds, long windowSeconds, int maxSendsPerWindow) {
        ensureRow(phone);
        Timestamp ts = Timestamp.from(now);
        Timestamp cooldownCutoff = Timestamp.from(now.minusSeconds(cooldownSeconds));
        Timestamp windowCutoff = Timestamp.from(now.minusSeconds(windowSeconds));
        int updated = jdbcTemplate.update(
                "UPDATE otp_sessions SET"
                        + " window_sends = CASE WHEN window_start IS NULL OR window_start <= ? THEN 1 ELSE window_sends + 1 END,"
                        + " window_start = CASE WHEN window_start IS NULL OR window_start <= ? THEN ? ELSE window_start END,"
                        + " last_sent_at = ?, updated_at = ?"
                        + " WHERE phone = ?"
                        + " AND (last_sent_at IS NULL OR last_sent_at <= ?)"
                        + " AND (window_start IS NULL OR window_start <= ? OR window_sends < ?)",
                windowCutoff, windowCutoff, ts, ts, ts, phone, cooldownCutoff, windowCutoff, maxSendsPerWindow);
        return updated == 1;
    }

    /** Gives back a reserved send that the SMS provider did not deliver, so the user can retry at once. */
    public void releaseSend(String phone) {
        ensureSchema();
        jdbcTemplate.update(
                "UPDATE otp_sessions SET last_sent_at = NULL,"
                        + " window_sends = CASE WHEN window_sends > 0 THEN window_sends - 1 ELSE 0 END"
                        + " WHERE phone = ?",
                phone);
    }

    /** Records the code that was just sent; it replaces any earlier code and any unused verification. */
    public void startSession(String phone, String sessionId, Instant expiresAt) {
        ensureSchema();
        jdbcTemplate.update(
                "UPDATE otp_sessions SET session_id = ?, session_expires_at = ?, attempts = 0,"
                        + " verify_token_hash = NULL, verify_token_expires_at = NULL, updated_at = ?"
                        + " WHERE phone = ?",
                sessionId, Timestamp.from(expiresAt), Timestamp.from(Instant.now()), phone);
    }

    /**
     * Uses up one guess on the current code.
     *
     * @return the 2Factor session id to check the guess against, or empty when there is no live
     *         code or it has no guesses left (read the row to tell which)
     */
    public Optional<String> tryUseAttempt(String phone, Instant now, int maxAttempts) {
        ensureSchema();
        int updated = jdbcTemplate.update(
                "UPDATE otp_sessions SET attempts = attempts + 1, updated_at = ?"
                        + " WHERE phone = ? AND session_id IS NOT NULL AND session_expires_at > ? AND attempts < ?",
                Timestamp.from(now), phone, Timestamp.from(now), maxAttempts);
        if (updated != 1) {
            return Optional.empty();
        }
        return find(phone).map(Row::sessionId);
    }

    /** Hands back a guess that was never checked because the provider failed. */
    public void refundAttempt(String phone, String sessionId) {
        ensureSchema();
        jdbcTemplate.update(
                "UPDATE otp_sessions SET attempts = CASE WHEN attempts > 0 THEN attempts - 1 ELSE 0 END"
                        + " WHERE phone = ? AND session_id = ?",
                phone, sessionId);
    }

    /** Ends the current code (used, expired or burned) without issuing a verification. */
    public void endSession(String phone, String sessionId) {
        ensureSchema();
        jdbcTemplate.update(
                "UPDATE otp_sessions SET session_id = NULL, session_expires_at = NULL WHERE phone = ? AND session_id = ?",
                phone, sessionId);
    }

    /**
     * Ends the code that was just matched and stores the hash of its verification token. Fails when
     * the code was replaced or used meanwhile, so one code can yield only one verification token.
     */
    public boolean completeSession(String phone, String sessionId, String tokenHash, Instant tokenExpiresAt) {
        ensureSchema();
        int updated = jdbcTemplate.update(
                "UPDATE otp_sessions SET session_id = NULL, session_expires_at = NULL, attempts = 0,"
                        + " verify_token_hash = ?, verify_token_expires_at = ?, updated_at = ?"
                        + " WHERE phone = ? AND session_id = ?",
                tokenHash, Timestamp.from(tokenExpiresAt), Timestamp.from(Instant.now()), phone, sessionId);
        return updated == 1;
    }

    /** Single use: true for exactly one caller presenting an unexpired token issued for this number. */
    public boolean consumeVerification(String phone, String tokenHash, Instant now) {
        ensureSchema();
        int updated = jdbcTemplate.update(
                "UPDATE otp_sessions SET verify_token_hash = NULL, verify_token_expires_at = NULL, updated_at = ?"
                        + " WHERE phone = ? AND verify_token_hash = ? AND verify_token_expires_at > ?",
                Timestamp.from(now), phone, tokenHash, Timestamp.from(now));
        return updated == 1;
    }

    /** Drops rows untouched for two days: by then every code, counter and token in them is void. */
    @Scheduled(fixedDelayString = "${app.otp.cleanup-interval-ms:21600000}",
            initialDelayString = "${app.otp.cleanup-initial-delay-ms:600000}")
    public void purgeStale() {
        try {
            ensureSchema();
            int removed = jdbcTemplate.update("DELETE FROM otp_sessions WHERE updated_at < ?",
                    Timestamp.from(Instant.now().minus(2, ChronoUnit.DAYS)));
            if (removed > 0) {
                log.info("Purged {} stale OTP rows", removed);
            }
        } catch (DataAccessException e) {
            log.warn("OTP cleanup failed: {}", e.getMessage());
        }
    }

    private static Instant instant(ResultSet rs, int column) throws SQLException {
        Timestamp ts = rs.getTimestamp(column);
        return ts == null ? null : ts.toInstant();
    }
}

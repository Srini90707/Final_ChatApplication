package com.chatapp.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Connection;
import java.util.List;

/**
 * Ensures the performance indexes the chat queries rely on exist in PostgreSQL.
 *
 * Why this exists: production runs with {@code spring.jpa.hibernate.ddl-auto=validate}, so the
 * {@code @Index} declarations on entities are never applied there. Without these indexes the hot
 * paths (opening a chat, read receipts, phone-number lookups) scan whole tables.
 *
 * How it is safe to run on every boot:
 * <ul>
 *   <li>Runs after the application is ready, on its own thread, so startup is never delayed.</li>
 *   <li>Uses {@code CREATE INDEX CONCURRENTLY}, which does not block reads or writes.</li>
 *   <li>Idempotent: a valid existing index is skipped; an INVALID one (left behind by an
 *       interrupted concurrent build) is dropped and rebuilt.</li>
 *   <li>Every failure is logged and swallowed; it never affects request handling.</li>
 *   <li>PostgreSQL only; disable with {@code app.db.index-bootstrap.enabled=false}.</li>
 * </ul>
 *
 * The same statements are in {@code docs/performance-indexes.sql} for DBAs who prefer to apply
 * them manually.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DatabaseIndexInitializer {

    private final JdbcTemplate jdbcTemplate;

    @Value("${app.db.index-bootstrap.enabled:true}")
    private boolean enabled;

    record IndexDefinition(String name, String createSql) { }

    static final List<IndexDefinition> INDEXES = List.of(
            // 1-to-1 history: WHERE sender=? AND receiver=? ORDER BY created_at DESC LIMIT n
            new IndexDefinition("idx_chat_messages_pair_created",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_pair_created "
                            + "ON chat_messages (sender_id, receiver_id, created_at)"),
            // Group history and latest-message-per-group
            new IndexDefinition("idx_chat_messages_group_created",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_group_created "
                            + "ON chat_messages (group_id, created_at)"),
            // Read receipts: RIGHT(receiver_id,10)=? AND RIGHT(sender_id,10)=?
            new IndexDefinition("idx_chat_messages_right10_pair",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_right10_pair "
                            + "ON chat_messages ((right(receiver_id, 10)), (right(sender_id, 10)))"),
            // Format-tolerant phone lookups: RIGHT(number,10)=RIGHT(?,10)
            new IndexDefinition("idx_users_number_right10",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_number_right10 "
                            + "ON users ((right(number, 10)))"),
            // Push token ownership: UPDATE users ... WHERE fcm_token = ? (on every sign-in)
            new IndexDefinition("idx_users_fcm_token",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_fcm_token ON users (fcm_token)"),
            // Incoming request lists / counts: WHERE receiver_id=? AND status=?
            new IndexDefinition("idx_user_connections_receiver_status",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_connections_receiver_status "
                            + "ON user_connections (receiver_id, status)"),

            // Conversation previews: connections of a user in either direction, by last 10 digits
            new IndexDefinition("idx_user_connections_sender_right10",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_connections_sender_right10 "
                            + "ON user_connections ((right(sender_id, 10)))"),

            new IndexDefinition("idx_user_connections_receiver_right10",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_connections_receiver_right10 "
                            + "ON user_connections ((right(receiver_id, 10)))"),

            // The indexes below are declared on their entities (@Index), but production never applies
            // those (ddl-auto=validate). Same names, so an existing one is simply kept.

            // Duplicate-send check on every message, and the once-per-call chat entry:
            // WHERE sender_id=? AND client_message_id=?
            new IndexDefinition("idx_chat_messages_sender_client_id",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_sender_client_id "
                            + "ON chat_messages (sender_id, client_message_id)"),
            // "Is this user already in a call?" on every call start, and the latest call per user
            new IndexDefinition("idx_call_receiver_status",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_call_receiver_status "
                            + "ON call_records (receiver_id, status)"),
            new IndexDefinition("idx_call_caller_status",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_call_caller_status "
                            + "ON call_records (caller_id, status)"),
            // Call timeout sweep every 5 s: WHERE status=? AND started_at < ? (RINGING, ACCEPTED).
            // Not a partial index: the status is a bound parameter, and a generic plan cannot prove
            // a partial index's condition, so it could fall back to scanning the whole call history.
            new IndexDefinition("idx_call_records_status_started",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_call_records_status_started "
                            + "ON call_records (status, started_at)"),
            // MeetSafe watchdog every 15 s: check-in prompts and missed check-ins
            new IndexDefinition("idx_meetsafe_status_deadline",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_status_deadline "
                            + "ON meet_safe_sessions (status, checkin_deadline)"),
            new IndexDefinition("idx_meetsafe_status_expected",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_status_expected "
                            + "ON meet_safe_sessions (status, checkin_expected_at)"),
            // A user's sessions, as owner or as trusted friend
            new IndexDefinition("idx_meetsafe_user",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_user "
                            + "ON meet_safe_sessions (user_id, status)"),
            new IndexDefinition("idx_meetsafe_friend",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_friend "
                            + "ON meet_safe_sessions (trusted_friend_id, status)"),
            // Groups list on every app open: groups WHERE id IN (members WHERE user_id = ?).
            // uk_group_member (group_id, user_id) cannot serve a lookup by user_id alone.
            new IndexDefinition("idx_group_members_user",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_group_members_user "
                            + "ON group_members (user_id)"),
            // My QR screen: the user's current token, WHERE user_id = ? AND is_revoked = false
            new IndexDefinition("idx_qr_user_active",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_qr_user_active "
                            + "ON qr_invite_tokens (user_id, is_revoked)"),
            // Discover People: ORDER BY LOWER(name), number LIMIT n. The index returns users already
            // in that order, so a page stops after n rows instead of sorting every user first.
            new IndexDefinition("idx_users_lower_name_number",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_lower_name_number "
                            + "ON users ((lower(name)), number)"),
            // Admin dashboard: messages per day WHERE created_at >= ?. Scans only the chosen
            // period instead of every message ever sent. New rows land at the right edge
            // (created_at only grows), so it adds little to the cost of sending a message.
            new IndexDefinition("idx_chat_messages_created",
                    "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_created "
                            + "ON chat_messages (created_at)")
    );

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        if (!enabled) {
            log.info("Database index bootstrap disabled (app.db.index-bootstrap.enabled=false)");
            return;
        }
        Thread worker = new Thread(this::ensureIndexes, "db-index-bootstrap");
        worker.setDaemon(true);
        worker.start();
    }

    void ensureIndexes() {
        try {
            if (!isPostgres()) {
                log.info("Database index bootstrap skipped: not a PostgreSQL database");
                return;
            }
        } catch (Exception e) {
            log.warn("Database index bootstrap skipped: could not detect database type: {}", e.getMessage());
            return;
        }

        for (IndexDefinition index : INDEXES) {
            try {
                ensureIndex(index);
            } catch (Exception e) {
                log.warn("Could not ensure index {}: {}", index.name(), e.getMessage());
            }
        }
    }

    private void ensureIndex(IndexDefinition index) {
        List<Boolean> validity = jdbcTemplate.queryForList(
                "SELECT i.indisvalid FROM pg_class c JOIN pg_index i ON i.indexrelid = c.oid "
                        + "WHERE c.relname = ? AND pg_catalog.pg_table_is_visible(c.oid)",
                Boolean.class, index.name());

        if (!validity.isEmpty() && Boolean.TRUE.equals(validity.get(0))) {
            log.debug("Index {} already present", index.name());
            return;
        }
        if (!validity.isEmpty()) {
            log.warn("Index {} is INVALID (interrupted build); rebuilding", index.name());
            jdbcTemplate.execute("DROP INDEX CONCURRENTLY IF EXISTS " + index.name());
        }

        long start = System.currentTimeMillis();
        // CONCURRENTLY cannot run inside a transaction block; JdbcTemplate.execute outside a
        // @Transactional method uses the pool's auto-commit connection.
        jdbcTemplate.execute(index.createSql());
        log.info("Created index {} in {} ms", index.name(), System.currentTimeMillis() - start);
    }

    private boolean isPostgres() throws Exception {
        javax.sql.DataSource dataSource = jdbcTemplate.getDataSource();
        if (dataSource == null) {
            return false;
        }
        try (Connection connection = dataSource.getConnection()) {
            String product = connection.getMetaData().getDatabaseProductName();
            return product != null && product.toLowerCase().contains("postgres");
        }
    }
}

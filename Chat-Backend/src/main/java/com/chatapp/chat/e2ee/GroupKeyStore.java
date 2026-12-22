package com.chatapp.chat.e2ee;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Storage for end-to-end encrypted group keys. The server only ever holds each group key sealed
 * (X25519 box) to individual members' public keys; it cannot read any of them.
 *
 * - group_key_state: the group's current key epoch, and whether the key must be replaced before
 *   the next message (membership changed, or a member's device key changed).
 * - group_key_envelopes: one sealed copy of each epoch's key per member.
 *
 * Plain JDBC with CREATE TABLE IF NOT EXISTS because production runs Hibernate with
 * ddl-auto=validate (a new entity would fail validation on deploy).
 */
@Component
@RequiredArgsConstructor
public class GroupKeyStore {

    public record State(int currentEpoch, boolean rotationNeeded) { }

    public record Envelope(int epoch, String memberId, String wrappedKey, String nonce, String wrappedBy) { }

    /** Envelopes returned per member: enough history to read old messages, bounded in size. */
    static final int MAX_EPOCHS_RETURNED = 200;

    private final JdbcTemplate jdbc;
    private volatile boolean schemaReady = false;

    private void ensureSchema() {
        if (schemaReady) {
            return;
        }
        synchronized (this) {
            if (schemaReady) {
                return;
            }
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_key_state ("
                    + " group_id VARCHAR(36) PRIMARY KEY,"
                    + " current_epoch INTEGER NOT NULL DEFAULT 0,"
                    + " rotation_needed BOOLEAN NOT NULL DEFAULT TRUE,"
                    + " updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_key_envelopes ("
                    + " group_id VARCHAR(36) NOT NULL,"
                    + " epoch INTEGER NOT NULL,"
                    + " member_id VARCHAR(20) NOT NULL,"
                    + " wrapped_key VARCHAR(256) NOT NULL,"
                    + " nonce VARCHAR(64) NOT NULL,"
                    + " wrapped_by VARCHAR(20) NOT NULL,"
                    + " created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                    + " PRIMARY KEY (group_id, epoch, member_id))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_key_env_member "
                    + "ON group_key_envelopes (group_id, member_id, epoch)");
            schemaReady = true;
        }
    }

    /** A group without a row has never had a key: it needs one before its first message. */
    public State state(String groupId) {
        ensureSchema();
        List<State> rows = jdbc.query(
                "SELECT current_epoch, rotation_needed FROM group_key_state WHERE group_id = ?",
                (rs, i) -> new State(rs.getInt(1), rs.getBoolean(2)), groupId);
        return rows.isEmpty() ? new State(0, true) : rows.get(0);
    }

    /** Membership changed: the current key must not be used for new messages. */
    public void markRotationNeeded(String groupId) {
        ensureSchema();
        jdbc.update("UPDATE group_key_state SET rotation_needed = TRUE, updated_at = CURRENT_TIMESTAMP "
                + "WHERE group_id = ?", groupId);
    }

    /** A member's device key changed: every group they are in needs a key sealed to the new one. */
    public void markRotationNeededForMember(String memberId) {
        ensureSchema();
        jdbc.update("UPDATE group_key_state SET rotation_needed = TRUE, updated_at = CURRENT_TIMESTAMP "
                + "WHERE group_id IN (SELECT group_id FROM group_members WHERE user_id = ?)", memberId);
    }

    /**
     * Moves the group from `expectedEpoch` to `nextEpoch` and clears the rotation flag. Only one of
     * several concurrent rotations can win. The row lock taken here also makes a concurrent
     * membership change wait, so its "rotation needed" flag is never lost.
     */
    public boolean advanceEpoch(String groupId, int expectedEpoch, int nextEpoch) {
        ensureSchema();
        if (expectedEpoch == 0) {
            int inserted = jdbc.update("INSERT INTO group_key_state (group_id, current_epoch, rotation_needed) "
                    + "VALUES (?, ?, FALSE) ON CONFLICT (group_id) DO NOTHING", groupId, nextEpoch);
            if (inserted == 1) {
                return true;
            }
        }
        return jdbc.update("UPDATE group_key_state SET current_epoch = ?, rotation_needed = FALSE, "
                + "updated_at = CURRENT_TIMESTAMP WHERE group_id = ? AND current_epoch = ?",
                nextEpoch, groupId, expectedEpoch) == 1;
    }

    public void saveEnvelopes(String groupId, int epoch, String wrappedBy, List<Envelope> envelopes) {
        ensureSchema();
        jdbc.batchUpdate("INSERT INTO group_key_envelopes (group_id, epoch, member_id, wrapped_key, nonce, wrapped_by) "
                        + "VALUES (?, ?, ?, ?, ?, ?)",
                envelopes,
                envelopes.size(),
                (ps, env) -> {
                    ps.setString(1, groupId);
                    ps.setInt(2, epoch);
                    ps.setString(3, env.memberId());
                    ps.setString(4, env.wrappedKey());
                    ps.setString(5, env.nonce());
                    ps.setString(6, wrappedBy);
                });
    }

    /** The caller's own sealed keys, newest first. */
    public List<Envelope> envelopesFor(String groupId, String memberId) {
        ensureSchema();
        return jdbc.query("SELECT epoch, member_id, wrapped_key, nonce, wrapped_by FROM group_key_envelopes "
                        + "WHERE group_id = ? AND member_id = ? ORDER BY epoch DESC LIMIT ?",
                (rs, i) -> new Envelope(rs.getInt(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)),
                groupId, memberId, MAX_EPOCHS_RETURNED);
    }
}

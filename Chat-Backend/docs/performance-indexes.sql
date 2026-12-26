-- Performance indexes for the chat backend (PostgreSQL).
--
-- These are created automatically at startup by com.chatapp.config.DatabaseIndexInitializer
-- (disable with app.db.index-bootstrap.enabled=false). Apply manually with psql if you prefer.
-- CONCURRENTLY builds do not block reads/writes and must be run outside a transaction block.

-- 1-to-1 chat history: WHERE sender_id=? AND receiver_id=? ORDER BY created_at DESC LIMIT n
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_pair_created
    ON chat_messages (sender_id, receiver_id, created_at);

-- Group chat history and latest message per group
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_group_created
    ON chat_messages (group_id, created_at);

-- Read receipts: RIGHT(receiver_id,10)=? AND RIGHT(sender_id,10)=?
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_right10_pair
    ON chat_messages ((right(receiver_id, 10)), (right(sender_id, 10)));

-- Format-tolerant phone number lookups: RIGHT(number,10)=RIGHT(?,10)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_number_right10
    ON users ((right(number, 10)));

-- Incoming connection requests / pending counts: WHERE receiver_id=? AND status=?
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_connections_receiver_status
    ON user_connections (receiver_id, status);

-- Conversation previews (GET /messages/conversations/latest): a user's connections in either
-- direction, matched on the last 10 digits
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_connections_sender_right10
    ON user_connections ((right(sender_id, 10)));
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_connections_receiver_right10
    ON user_connections ((right(receiver_id, 10)));

-- Indexes declared on entities (@Index) are not applied in production (ddl-auto=validate);
-- DatabaseIndexInitializer creates these on startup, with the same names.

-- Duplicate-send check on every message, and the once-per-call chat entry
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_sender_client_id
    ON chat_messages (sender_id, client_message_id);

-- "Is this user already in a call?" on every call start
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_call_receiver_status
    ON call_records (receiver_id, status);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_call_caller_status
    ON call_records (caller_id, status);

-- Call timeout sweep (every 5 s): WHERE status=? AND started_at < ?
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_call_records_status_started
    ON call_records (status, started_at);

-- MeetSafe watchdog (every 15 s) and per-user session lists
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_status_deadline
    ON meet_safe_sessions (status, checkin_deadline);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_status_expected
    ON meet_safe_sessions (status, checkin_expected_at);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_user
    ON meet_safe_sessions (user_id, status);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_meetsafe_friend
    ON meet_safe_sessions (trusted_friend_id, status);

-- Groups list on every app open: members WHERE user_id = ?
-- (uk_group_member (group_id, user_id) cannot serve a lookup by user_id alone)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_group_members_user
    ON group_members (user_id);

-- My QR screen: the user's current (non-revoked) token
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_qr_user_active
    ON qr_invite_tokens (user_id, is_revoked);

-- Discover People: ORDER BY LOWER(name), number LIMIT n (pages without sorting every user)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_lower_name_number
    ON users ((lower(name)), number);

-- Admin dashboard: messages per day over the chosen period (WHERE created_at >= ?)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_messages_created
    ON chat_messages (created_at);

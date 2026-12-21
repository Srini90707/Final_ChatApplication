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

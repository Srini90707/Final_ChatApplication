package com.chatapp.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;

import org.junit.jupiter.api.Test;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;

/**
 * Runs every production index statement against real PostgreSQL. Tests start with the index
 * bootstrap disabled, and at runtime it only logs failures, so without this a wrong column or bad
 * expression would surface only as a warning in production logs.
 */
class DatabaseIndexInitializerSqlTest {

    /** Just the columns the indexes use. */
    private static final String[] TABLES = {
            "CREATE TABLE chat_messages (sender_id varchar, receiver_id varchar, group_id varchar, "
                    + "client_message_id varchar, created_at timestamp)",
            "CREATE TABLE users (number varchar, name varchar, fcm_token varchar)",
            "CREATE TABLE user_connections (sender_id varchar, receiver_id varchar, status varchar)",
            "CREATE TABLE call_records (caller_id varchar, receiver_id varchar, status varchar, started_at timestamp)",
            "CREATE TABLE meet_safe_sessions (user_id varchar, trusted_friend_id varchar, status varchar, "
                    + "checkin_deadline timestamp, checkin_expected_at timestamp)",
            "CREATE TABLE group_members (group_id varchar, user_id varchar)",
            "CREATE TABLE qr_invite_tokens (user_id varchar, is_revoked boolean)",
    };

    @Test
    void everyIndexStatementCreatesAValidIndex() throws Exception {
        try (EmbeddedPostgres pg = EmbeddedPostgres.builder().start();
             Connection connection = pg.getPostgresDatabase().getConnection()) {
            connection.setAutoCommit(true); // CREATE INDEX CONCURRENTLY cannot run in a transaction
            try (Statement statement = connection.createStatement()) {
                for (String table : TABLES) {
                    statement.execute(table);
                }
                for (DatabaseIndexInitializer.IndexDefinition index : DatabaseIndexInitializer.INDEXES) {
                    statement.execute(index.createSql());
                }
            }

            for (DatabaseIndexInitializer.IndexDefinition index : DatabaseIndexInitializer.INDEXES) {
                try (PreparedStatement query = connection.prepareStatement(
                        "SELECT i.indisvalid FROM pg_class c JOIN pg_index i ON i.indexrelid = c.oid WHERE c.relname = ?")) {
                    query.setString(1, index.name());
                    try (ResultSet rs = query.executeQuery()) {
                        assertTrue(rs.next(), "index not created: " + index.name());
                        assertTrue(rs.getBoolean(1), "index invalid: " + index.name());
                    }
                }
            }
            assertEquals(DatabaseIndexInitializer.INDEXES.size(),
                    DatabaseIndexInitializer.INDEXES.stream().map(DatabaseIndexInitializer.IndexDefinition::name).distinct().count(),
                    "index names must be unique");
        }
    }
}

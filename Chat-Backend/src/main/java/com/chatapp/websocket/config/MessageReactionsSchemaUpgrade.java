package com.chatapp.websocket.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.boot.autoconfigure.orm.jpa.EntityManagerFactoryDependsOnPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.Statement;

/**
 * Adds {@code chat_messages.reactions} before Hibernate starts. Production runs with
 * {@code ddl-auto=validate}, which would otherwise refuse to start until the column was added by
 * hand. Idempotent and PostgreSQL-only (dev databases get it from ddl-auto=update).
 */
@Slf4j
@Configuration
public class MessageReactionsSchemaUpgrade {

    static final String BEAN_NAME = "messageReactionsColumn";

    @Bean(name = BEAN_NAME)
    InitializingBean messageReactionsSchemaUpgrade(DataSource dataSource) {
        return () -> {
            try (Connection connection = dataSource.getConnection()) {
                if (!"PostgreSQL".equalsIgnoreCase(connection.getMetaData().getDatabaseProductName())) {
                    return;
                }
                try (Statement st = connection.createStatement()) {
                    st.execute("ALTER TABLE IF EXISTS chat_messages ADD COLUMN IF NOT EXISTS reactions TEXT");
                }
            } catch (Exception e) {
                // Hibernate validation reports the missing column if this did not work.
                log.error("Could not add chat_messages.reactions column: {}", e.getMessage());
            }
        };
    }

    /** Makes the JPA EntityManagerFactory (and its schema validation) wait for the upgrade above. */
    @Bean
    static EntityManagerFactoryDependsOnPostProcessor messageReactionsSchemaUpgradeDependency() {
        return new EntityManagerFactoryDependsOnPostProcessor(BEAN_NAME) {
        };
    }
}

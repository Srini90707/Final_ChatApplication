package com.chatapp.media.storage;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.boot.autoconfigure.orm.jpa.EntityManagerFactoryDependsOnPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.Statement;

/**
 * Adds the photo URL columns ({@code users.profile_image_url}, {@code chat_groups.group_image_url})
 * before Hibernate starts. Production runs with {@code ddl-auto=validate}, which would otherwise
 * refuse to start until someone ran the SQL by hand. Idempotent and PostgreSQL-only; the same
 * statements are in docs/s3-media-migration.sql.
 */
@Slf4j
@Configuration
public class MediaSchemaUpgrade {

    static final String BEAN_NAME = "mediaPhotoUrlColumns";

    @Bean(name = BEAN_NAME)
    InitializingBean mediaSchemaUpgrade(DataSource dataSource) {
        return () -> {
            try (Connection connection = dataSource.getConnection()) {
                if (!"PostgreSQL".equalsIgnoreCase(connection.getMetaData().getDatabaseProductName())) {
                    return;
                }
                try (Statement st = connection.createStatement()) {
                    st.execute("ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS profile_image_url VARCHAR(512)");
                    st.execute("ALTER TABLE IF EXISTS chat_groups ADD COLUMN IF NOT EXISTS group_image_url VARCHAR(512)");
                }
            } catch (Exception e) {
                // Hibernate validation reports the missing column if this did not work.
                log.error("Could not add photo URL columns: {}", e.getMessage());
            }
        };
    }

    /** Makes the JPA EntityManagerFactory (and its schema validation) wait for the upgrade above. */
    @Bean
    static EntityManagerFactoryDependsOnPostProcessor mediaSchemaUpgradeDependency() {
        return new EntityManagerFactoryDependsOnPostProcessor(BEAN_NAME) {
        };
    }
}

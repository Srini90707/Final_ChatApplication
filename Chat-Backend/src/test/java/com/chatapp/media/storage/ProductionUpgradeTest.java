package com.chatapp.media.storage;

import com.chatapp.ChatApplication;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Deploying this version onto an existing production database: the schema has photo bytes and no
 * URL columns, and production starts with {@code ddl-auto=validate}. The server must start, add
 * the columns, and move every photo to the bucket in the background.
 */
class ProductionUpgradeTest {

    private static String[] props(String jdbcUrl, String ddl, String s3Endpoint) {
        return new String[]{
                "--spring.profiles.active=prod",
                "--spring.datasource.url=" + jdbcUrl,
                "--spring.datasource.username=postgres",
                "--spring.datasource.password=",
                "--spring.jpa.hibernate.ddl-auto=" + ddl,
                "--spring.datasource.hikari.minimum-idle=1",
                "--spring.datasource.hikari.maximum-pool-size=5",
                "--app.db.index-bootstrap.enabled=false",
                "--app.otp.two-factor.api-key=stub",
                "--spring.mail.host=",
                "--app.jwt.secret=dGVzdC1zZWNyZXQtdGhhdC1pcy1hdC1sZWFzdC0yNTYtYml0cy1sb25nLWZvci1obWFjLXNoYQ==",
                "--spring.ai.openai.api-key=test",
                "--logging.level.root=WARN",
                "--server.port=0",
                // prod profile defaults storage to s3: only the bucket settings are given.
                "--app.storage.s3.bucket=upgrade-test",
                "--app.storage.s3.region=us-east-1",
                "--app.storage.s3.access-key=test",
                "--app.storage.s3.secret-key=test",
                "--app.storage.s3.path-style=true",
                "--app.storage.s3.endpoint=" + s3Endpoint,
        };
    }

    @Test
    void existingDatabaseUpgradesUnderValidateAndPhotosMoveToS3() throws Exception {
        try (var pg = io.zonky.test.db.postgres.embedded.EmbeddedPostgres.builder().start();
             var s3 = new FakeS3Server("upgrade-test")) {
            String url = pg.getJdbcUrl("postgres", "postgres");

            // 1) Build the full schema, then turn it into the previous version's schema.
            try (ConfigurableApplicationContext first = new SpringApplicationBuilder(ChatApplication.class)
                    .run(props(url, "create", s3.endpoint()))) {
                JdbcTemplate jdbc = first.getBean(JdbcTemplate.class);
                jdbc.execute("ALTER TABLE users DROP COLUMN profile_image_url");
                jdbc.execute("ALTER TABLE chat_groups DROP COLUMN group_image_url");
                jdbc.execute("ALTER TABLE users ADD COLUMN profile_image BYTEA");
                jdbc.execute("ALTER TABLE chat_groups ADD COLUMN group_image BYTEA");
                for (int i = 0; i < 60; i++) { // more than one migration batch
                    byte[] photo = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) i, 1, 2, 3};
                    jdbc.update("INSERT INTO users (number, name, profile_image, created_at, updated_at) "
                            + "VALUES (?, ?, ?, now(), now())", String.format("+9194%08d", i), "U" + i, photo);
                }
                jdbc.update("INSERT INTO users (number, name, created_at, updated_at) VALUES ('+919499999999', 'No photo', now(), now())");
                jdbc.update("INSERT INTO chat_groups (id, name, creator_id, group_image, created_at, updated_at) "
                        + "VALUES ('g1', 'Old group', '+919400000000', ?, now(), now())",
                        (Object) new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A});
            }

            // 2) Start this version the way production does: ddl-auto=validate.
            try (ConfigurableApplicationContext prod = new SpringApplicationBuilder(ChatApplication.class)
                    .run(props(url, "validate", s3.endpoint()))) {
                JdbcTemplate jdbc = prod.getBean(JdbcTemplate.class);
                assertTrue(prod.getBean(StorageService.class) instanceof S3StorageService, "prod profile uses S3");

                Instant deadline = Instant.now().plus(Duration.ofSeconds(60));
                while (Instant.now().isBefore(deadline)) {
                    Integer left = jdbc.queryForObject("SELECT (SELECT COUNT(*) FROM users WHERE profile_image IS NOT NULL)"
                            + " + (SELECT COUNT(*) FROM chat_groups WHERE group_image IS NOT NULL)", Integer.class);
                    if (left != null && left == 0) break;
                    Thread.sleep(200);
                }

                assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE profile_image IS NOT NULL", Integer.class));
                assertEquals(60, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE profile_image_url LIKE '/avatars/%.jpg'", Integer.class));
                assertNull(jdbc.queryForObject("SELECT profile_image_url FROM users WHERE number = '+919499999999'", String.class));
                Map<String, Object> g = jdbc.queryForMap("SELECT group_image, group_image_url FROM chat_groups WHERE id = 'g1'");
                assertNull(g.get("group_image"));
                assertTrue(((String) g.get("group_image_url")).endsWith(".png"));

                // Each user's object holds that user's own photo.
                for (int i = 0; i < 60; i++) {
                    String photoUrl = jdbc.queryForObject("SELECT profile_image_url FROM users WHERE number = ?",
                            String.class, String.format("+9194%08d", i));
                    byte[] stored = s3.objects.get("avatars/" + photoUrl.substring("/avatars/".length()));
                    assertNotNull(stored, photoUrl);
                    assertEquals((byte) i, stored[3], "photo of user " + i);
                }
                assertEquals(61, s3.objects.size(), "60 profile photos + 1 group photo, nothing else");
            }
        }
    }
}

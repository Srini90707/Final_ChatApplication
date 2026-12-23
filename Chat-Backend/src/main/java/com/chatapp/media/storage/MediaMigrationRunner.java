package com.chatapp.media.storage;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;

/**
 * One-time, idempotent move of files out of the database and off the server disk. Runs in the
 * background after start-up, so the server is available straight away:
 *
 * <ol>
 *   <li>Profile photos ({@code users.profile_image}) and group photos ({@code chat_groups.group_image})
 *       still stored as bytes are uploaded to storage; the row gets the URL and the bytes are
 *       cleared. Once every row is moved, those two old columns can be dropped
 *       (see docs/s3-media-migration.sql). Nothing happens when the old columns do not exist.</li>
 *   <li>With S3 storage, chat attachments still on this server's disk ({@code ./uploads}) are
 *       uploaded to the bucket and removed from disk. Their message URLs do not change.</li>
 * </ol>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MediaMigrationRunner implements ApplicationRunner {

    private static final int BATCH_SIZE = 25;

    private final JdbcTemplate jdbc;
    private final StorageService storage;
    private final StorageProperties props;
    private final AvatarStorageService avatars;
    private final org.springframework.transaction.support.TransactionTemplate tx;

    @Override
    public void run(ApplicationArguments args) {
        Thread worker = new Thread(this::migrateAll, "media-migration");
        worker.setDaemon(true);
        worker.start();
    }

    void migrateAll() {
        try {
            if (props.isS3() || props.isLocalMigrateDbPhotos()) {
                migratePhotos("users", "number", "profile_image", "profile_image_url");
                migratePhotos("chat_groups", "id", "group_image", "group_image_url");
            } else if (columnExists("users", "profile_image")) {
                log.warn("Profile/group photos are still stored in the database and are NOT shown until storage is "
                        + "S3 (STORAGE_TYPE=s3): they are moved to the bucket automatically on the next start.");
            }
            if (props.isS3()) {
                migrateLocalUploads();
            }
        } catch (Exception e) {
            log.error("Media migration stopped: {} (it resumes on the next start)", e.getMessage());
        }
    }

    private boolean columnExists(String table, String column) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.columns WHERE LOWER(table_name) = ? AND LOWER(column_name) = ?",
                Integer.class, table, column);
        return count != null && count > 0;
    }

    private void migratePhotos(String table, String idColumn, String bytesColumn, String urlColumn) {
        if (!columnExists(table, bytesColumn) || !columnExists(table, urlColumn)) {
            return;
        }
        int[] totals = new int[2]; // moved, dropped
        while (true) {
            // One batch per transaction. FOR UPDATE SKIP LOCKED: when several server instances start
            // together, each takes different rows, so no photo is uploaded twice; and a user saving a
            // new photo meanwhile waits for (and then replaces) the migrated one.
            Integer done = tx.execute(status -> migrateBatch(table, idColumn, bytesColumn, urlColumn, totals));
            if (done == null || done == 0) break;
        }
        if (totals[0] + totals[1] > 0) {
            log.info("Moved {} photos from {}.{} to storage ({} unreadable dropped)", totals[0], table, bytesColumn, totals[1]);
        }
    }

    private int migrateBatch(String table, String idColumn, String bytesColumn, String urlColumn, int[] totals) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT " + idColumn + " AS id, " + bytesColumn + " AS img, " + urlColumn + " AS url FROM " + table
                        + " WHERE " + bytesColumn + " IS NOT NULL LIMIT " + BATCH_SIZE + " FOR UPDATE SKIP LOCKED");
        int updatedRows = 0;
        for (Map<String, Object> row : rows) {
            Object id = row.get("id");
            byte[] bytes = (byte[]) row.get("img");
            String url = (String) row.get("url");
            if (url == null && bytes != null && bytes.length > 0) {
                try {
                    url = avatars.store(bytes);
                    totals[0]++;
                } catch (Exception e) {
                    // Unreadable/unsupported image: drop it rather than retry forever.
                    log.warn("Dropping unreadable photo of {} {}: {}", table, id, e.getMessage());
                    totals[1]++;
                }
            }
            updatedRows += jdbc.update("UPDATE " + table + " SET " + urlColumn + " = ?, " + bytesColumn
                    + " = NULL WHERE " + idColumn + " = ?", url, id);
        }
        // Rows were selected but none could be updated: stop instead of looping on them.
        if (!rows.isEmpty() && updatedRows == 0) {
            log.error("Photo migration of {} made no progress; it resumes on the next start", table);
            return 0;
        }
        return rows.size();
    }

    private void migrateLocalUploads() {
        Path dir = Paths.get(props.getLocalDir()).toAbsolutePath().normalize();
        if (!Files.isDirectory(dir)) return;
        int moved = 0;
        try (DirectoryStream<Path> files = Files.newDirectoryStream(dir)) {
            for (Path file : files) {
                String name = file.getFileName().toString();
                if (!Files.isRegularFile(file) || !MediaPaths.isSafeFileName(name)) continue;
                String type = Files.probeContentType(file);
                storage.put(MediaPaths.mediaKey(name), () -> Files.newInputStream(file), Files.size(file),
                        type != null ? type : "application/octet-stream");
                Files.delete(file);
                moved++;
            }
        } catch (Exception e) {
            log.error("Moving local uploads to S3 stopped after {} files: {}", moved, e.getMessage());
            return;
        }
        if (moved > 0) {
            log.info("Moved {} chat attachments from {} to S3", moved, dir);
        }
    }
}

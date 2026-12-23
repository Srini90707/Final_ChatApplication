-- Moving files out of the database into S3 (PostgreSQL).
--
-- STEP 1 runs automatically at startup (com.chatapp.media.storage.MediaSchemaUpgrade). Run it
-- by hand only if you prefer to manage the schema yourself.
ALTER TABLE IF EXISTS users       ADD COLUMN IF NOT EXISTS profile_image_url VARCHAR(512);
ALTER TABLE IF EXISTS chat_groups ADD COLUMN IF NOT EXISTS group_image_url   VARCHAR(512);

-- STEP 2 also runs automatically, in the background after startup
-- (com.chatapp.media.storage.MediaMigrationRunner): every photo still stored as bytes in
-- users.profile_image / chat_groups.group_image is uploaded to storage, its URL saved, and the
-- bytes cleared. Check progress (both counts reach 0 when finished):
SELECT
    (SELECT COUNT(*) FROM users       WHERE profile_image IS NOT NULL) AS user_photos_left,
    (SELECT COUNT(*) FROM chat_groups WHERE group_image   IS NOT NULL) AS group_photos_left;

-- STEP 3 (manual, optional, once both counts above are 0): drop the old byte columns to
-- reclaim the space. The application no longer reads them.
-- ALTER TABLE users       DROP COLUMN IF EXISTS profile_image;
-- ALTER TABLE chat_groups DROP COLUMN IF EXISTS group_image;
-- VACUUM (ANALYZE) users;
-- VACUUM (ANALYZE) chat_groups;

package com.chatapp.media.storage;

import java.util.regex.Pattern;

/**
 * Maps the short URLs kept in the database to storage keys.
 *
 * <ul>
 *   <li>Chat attachments: URL {@code /uploads/<uuid>.<ext>} (unchanged from before S3, so every
 *       existing message keeps working), key {@code media/<uuid>.<ext>}.</li>
 *   <li>Profile and group photos: URL {@code /avatars/<uuid>.<ext>}, key {@code avatars/<uuid>.<ext>}.</li>
 * </ul>
 *
 * The URLs never contain the bucket or CDN, so storage can move without rewriting the database.
 */
public final class MediaPaths {

    public static final String MEDIA_URL_PREFIX = "/uploads/";
    public static final String MEDIA_KEY_PREFIX = "media/";
    public static final String AVATAR_URL_PREFIX = "/avatars/";
    public static final String AVATAR_KEY_PREFIX = "avatars/";

    /** File names we generate: UUID plus an optional short extension. Rejects paths and oddities. */
    private static final Pattern SAFE_FILE_NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,127}");

    private MediaPaths() {
    }

    public static boolean isSafeFileName(String name) {
        return name != null && SAFE_FILE_NAME.matcher(name).matches() && !name.contains("..");
    }

    public static String mediaUrl(String fileName) {
        return MEDIA_URL_PREFIX + fileName;
    }

    public static String mediaKey(String fileName) {
        return MEDIA_KEY_PREFIX + fileName;
    }

    public static String avatarUrl(String fileName) {
        return AVATAR_URL_PREFIX + fileName;
    }

    public static String avatarKey(String fileName) {
        return AVATAR_KEY_PREFIX + fileName;
    }

    /** Storage key of a stored avatar URL ({@code /avatars/x.jpg}), or null if it is not one. */
    public static String avatarKeyFromUrl(String url) {
        if (url == null || !url.startsWith(AVATAR_URL_PREFIX)) return null;
        String name = url.substring(AVATAR_URL_PREFIX.length());
        return isSafeFileName(name) ? avatarKey(name) : null;
    }
}

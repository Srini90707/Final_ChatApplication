package com.chatapp.media.storage;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.Base64;
import java.util.UUID;

/**
 * Profile and group photos. The bytes go to {@link StorageService} (S3 in production); the database
 * keeps only the short URL ({@code /avatars/<uuid>.jpg}). Each new photo gets a new name, so
 * phones and CDNs that cached the old one pick up the change immediately.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AvatarStorageService {

    /** Generous: the app sends ~20-40 KB 320x320 JPEGs. */
    private static final int MAX_AVATAR_BYTES = 5 * 1024 * 1024;

    private final StorageService storage;

    /**
     * Applies a photo change from an API request and returns the URL to save.
     * <ul>
     *   <li>{@code null}: no change, returns {@code currentUrl}.</li>
     *   <li>empty string: remove the photo, returns {@code null}.</li>
     *   <li>an existing URL ({@code /avatars/...} or http...): no change.</li>
     *   <li>base64 image data (optionally a {@code data:image/...;base64,} URI): stores it and
     *       returns its new URL. The previous file is deleted once the change is committed.</li>
     * </ul>
     */
    public String applyChange(String requested, String currentUrl) {
        if (requested == null) {
            return currentUrl;
        }
        String value = requested.trim();
        if (value.isEmpty()) {
            deleteAfterCommit(currentUrl);
            return null;
        }
        if (value.startsWith(MediaPaths.AVATAR_URL_PREFIX) || value.startsWith("http://") || value.startsWith("https://")) {
            return currentUrl;
        }
        String newUrl = store(decodeBase64(value));
        if (currentUrl != null && !currentUrl.equals(newUrl)) {
            deleteAfterCommit(currentUrl);
        }
        return newUrl;
    }

    /** Stores image bytes and returns the URL to keep in the database. */
    public String store(byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image is empty");
        }
        if (bytes.length > MAX_AVATAR_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Image is too large (max 5 MB)");
        }
        ImageType type = ImageType.detect(bytes);
        if (type == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported image format (use JPEG, PNG, WebP or GIF)");
        }
        String fileName = UUID.randomUUID() + type.extension;
        try {
            storage.put(MediaPaths.avatarKey(fileName), bytes, type.contentType);
        } catch (IOException e) {
            log.error("Avatar upload failed: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Could not save the photo. Please try again.");
        }
        return MediaPaths.avatarUrl(fileName);
    }

    /** Deletes a stored photo now (no transaction) or after the current transaction commits. */
    public void deleteAfterCommit(String url) {
        String key = MediaPaths.avatarKeyFromUrl(url);
        if (key == null) return;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    storage.delete(key);
                }
            });
        } else {
            storage.delete(key);
        }
    }

    private static byte[] decodeBase64(String value) {
        String data = value;
        if (data.startsWith("data:")) {
            int comma = data.indexOf(',');
            if (comma < 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid image data");
            }
            data = data.substring(comma + 1);
        }
        try {
            return Base64.getMimeDecoder().decode(data);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid image data");
        }
    }

    /** Image formats accepted for photos, recognised by their first bytes (not by what the client claims). */
    enum ImageType {
        JPEG(".jpg", "image/jpeg"),
        PNG(".png", "image/png"),
        WEBP(".webp", "image/webp"),
        GIF(".gif", "image/gif");

        final String extension;
        final String contentType;

        ImageType(String extension, String contentType) {
            this.extension = extension;
            this.contentType = contentType;
        }

        static ImageType detect(byte[] b) {
            if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return JPEG;
            if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return PNG;
            if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                    && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return WEBP;
            if (b.length >= 4 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8') return GIF;
            return null;
        }
    }
}

package com.chatapp.media.storage;

import org.springframework.core.io.Resource;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.time.Duration;

/**
 * Stores and serves uploaded files by key (e.g. {@code media/<uuid>.mp4},
 * {@code avatars/<uuid>.jpg}). Implementations: {@link S3StorageService} (production) and
 * {@link LocalStorageService} (development).
 */
public interface StorageService {

    /**
     * Opens the content to store. May be called more than once: a failed S3 request is retried
     * from the start of a fresh stream, which a single (already half-read) stream cannot do.
     */
    @FunctionalInterface
    interface Source {
        InputStream open() throws IOException;
    }

    /** Saves a file under {@code key}, replacing any existing one. */
    void put(String key, Source content, long size, String contentType) throws IOException;

    /** Saves a small in-memory file (profile and group photos). */
    default void put(String key, byte[] content, String contentType) throws IOException {
        put(key, () -> new java.io.ByteArrayInputStream(content), content.length, contentType);
    }

    /** Deletes a file; a missing file is not an error. Never throws. */
    void delete(String key);

    /** How a client should fetch {@code key}. */
    Download download(String key);

    /**
     * Either a local file to stream ({@link #resource}) or a URL to redirect to ({@link #redirect},
     * a CDN or signed S3 link that the client downloads directly, without going through this
     * server). {@code cacheFor} is how long that answer may be reused. Both null: not found.
     */
    record Download(Resource resource, URI redirect, Duration cacheFor) {
        public static Download notFound() {
            return new Download(null, null, Duration.ZERO);
        }

        public boolean isFound() {
            return resource != null || redirect != null;
        }
    }
}

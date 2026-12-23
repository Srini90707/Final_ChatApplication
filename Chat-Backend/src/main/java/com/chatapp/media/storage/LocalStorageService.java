package com.chatapp.media.storage;

import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.FileSystemResource;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;

/** Development storage: files in a folder on this server's disk. */
@Slf4j
public class LocalStorageService implements StorageService {

    private final Path root;

    public LocalStorageService(String rootDir) {
        this.root = Paths.get(rootDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(root);
        } catch (IOException e) {
            log.error("Could not create local storage folder {}: {}", root, e.getMessage());
        }
        log.warn("Media storage: LOCAL disk at {} (development only; use app.storage.type=s3 in production)", root);
    }

    private Path resolve(String key) {
        Path path = root.resolve(key).normalize();
        if (!path.startsWith(root)) {
            throw new IllegalArgumentException("Invalid storage key");
        }
        return path;
    }

    @Override
    public void put(String key, Source content, long size, String contentType) throws IOException {
        Path target = resolve(key);
        Files.createDirectories(target.getParent());
        try (InputStream in = content.open()) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    @Override
    public void delete(String key) {
        try {
            Files.deleteIfExists(resolve(key));
        } catch (Exception e) {
            log.warn("Could not delete local file {}: {}", key, e.getMessage());
        }
    }

    @Override
    public Download download(String key) {
        Path path = resolve(key);
        if (!Files.isRegularFile(path) || !Files.isReadable(path)) {
            return Download.notFound();
        }
        // Keys are random UUIDs and files never change: cacheable forever.
        return new Download(new FileSystemResource(path), null, Duration.ofDays(365));
    }
}

package com.chatapp.media.controller;

import com.chatapp.media.storage.MediaPaths;
import com.chatapp.media.storage.StorageProperties;
import com.chatapp.media.storage.StorageService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
public class MediaController {

    private final StorageService storage;
    /** Folder of uploads saved before files moved to {@link StorageService}; still served if present. */
    private final Path legacyUploadLocation;

    public MediaController(StorageService storage, StorageProperties props) {
        this.storage = storage;
        this.legacyUploadLocation = Paths.get(props.getLocalDir()).toAbsolutePath().normalize();
    }

    /**
     * Upload an image, video, audio, PDF or document. The file is streamed into storage (S3 in
     * production); only its short URL ({@code /uploads/<uuid>.<ext>}) goes into the message.
     * POST /media/upload
     */
    @PostMapping("/media/upload")
    public ResponseEntity<Map<String, Object>> uploadFile(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cannot upload empty file"));
        }

        try {
            String originalFileName = StringUtils.cleanPath(
                    file.getOriginalFilename() != null ? file.getOriginalFilename() : "file_" + System.currentTimeMillis()
            );

            String contentType = file.getContentType();
            String messageType = "document";
            String lowerName = originalFileName.toLowerCase();

            if ((contentType != null && contentType.startsWith("image/"))
                    || lowerName.matches(".*\\.(jpg|jpeg|png|webp|gif|bmp|heic)$")) {
                messageType = "image";
            } else if ((contentType != null && contentType.startsWith("video/"))
                    || lowerName.matches(".*\\.(mp4|mov|mkv|webm|3gp|m4v|avi)$")) {
                messageType = "video";
            } else if ((contentType != null && contentType.startsWith("audio/"))
                    || lowerName.matches(".*\\.(mp3|m4a|wav|aac|ogg|opus|flac|wma)$")) {
                messageType = "audio";
            } else if ((contentType != null && contentType.equalsIgnoreCase("application/pdf"))
                    || lowerName.endsWith(".pdf")) {
                messageType = "pdf";
            }

            String fileExtension = "";
            int extIdx = originalFileName.lastIndexOf(".");
            if (extIdx > 0) {
                // Only a short, plain extension (".jpg", ".m4a"): anything else would give a file
                // name the download endpoint refuses, and the upload could never be opened.
                String ext = originalFileName.substring(extIdx).toLowerCase();
                fileExtension = ext.matches("\\.[a-z0-9]{1,10}") ? ext : "";
            }
            if (fileExtension.isEmpty() && contentType != null) {
                if (contentType.contains("jpeg") || contentType.contains("jpg")) fileExtension = ".jpg";
                else if (contentType.contains("png")) fileExtension = ".png";
                else if (contentType.contains("webp")) fileExtension = ".webp";
                else if (contentType.contains("pdf")) fileExtension = ".pdf";
                else if (contentType.contains("mp4")) fileExtension = ".mp4";
                else if (contentType.contains("quicktime") || contentType.contains("mov")) fileExtension = ".mov";
                else if (contentType.contains("webm")) fileExtension = ".webm";
                else if (contentType.contains("m4a")) fileExtension = ".m4a";
                else if (contentType.contains("mpeg") || contentType.contains("mp3")) fileExtension = ".mp3";
                else if (contentType.contains("wav")) fileExtension = ".wav";
                else if (contentType.contains("aac")) fileExtension = ".aac";
                else if (contentType.contains("ogg") || contentType.contains("opus")) fileExtension = ".ogg";
            }

            if (fileExtension.isEmpty()) {
                if ("video".equals(messageType)) fileExtension = ".mp4";
                else if ("audio".equals(messageType)) fileExtension = ".m4a";
                else if ("image".equals(messageType)) fileExtension = ".jpg";
            }

            String uniqueFileName = UUID.randomUUID() + fileExtension;

            String storedType = contentType != null ? contentType : "application/octet-stream";
            // The multipart file is re-opened for each attempt, so a retried S3 request re-sends it whole.
            storage.put(MediaPaths.mediaKey(uniqueFileName), file::getInputStream, file.getSize(), storedType);

            String fileUrl = MediaPaths.mediaUrl(uniqueFileName);

            Map<String, Object> response = new HashMap<>();
            response.put("fileUrl", fileUrl);
            response.put("fileName", originalFileName);
            response.put("fileType", contentType != null ? contentType : "application/octet-stream");
            response.put("fileSize", file.getSize());
            response.put("messageType", messageType);

            log.info("File uploaded successfully: {} ({}) -> {}", originalFileName, messageType, fileUrl);
            return ResponseEntity.ok(response);

        } catch (IOException e) {
            log.error("File upload failed: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "File upload failed. Please try again."));
        }
    }

    /**
     * Chat attachments. With S3 the client is redirected to the CDN/public URL or a short-lived
     * signed link and downloads straight from the bucket (Range requests, i.e. seeking in audio and
     * video, are handled by S3). Files uploaded before the move to S3 are still served from disk.
     * GET /uploads/{fileName}
     */
    @GetMapping("/uploads/{fileName}")
    public ResponseEntity<Resource> serveFile(@PathVariable("fileName") String fileName) {
        if (!MediaPaths.isSafeFileName(fileName)) {
            return ResponseEntity.notFound().build();
        }
        Path legacy = legacyUploadLocation.resolve(fileName).normalize();
        if (legacy.startsWith(legacyUploadLocation) && Files.isRegularFile(legacy) && Files.isReadable(legacy)) {
            return serve(new StorageService.Download(new FileSystemResource(legacy), null, Duration.ofDays(365)), fileName);
        }
        return serve(storage.download(MediaPaths.mediaKey(fileName)), fileName);
    }

    /**
     * Profile and group photos.
     * GET /avatars/{fileName}
     */
    @GetMapping("/avatars/{fileName}")
    public ResponseEntity<Resource> serveAvatar(@PathVariable("fileName") String fileName) {
        if (!MediaPaths.isSafeFileName(fileName)) {
            return ResponseEntity.notFound().build();
        }
        return serve(storage.download(MediaPaths.avatarKey(fileName)), fileName);
    }

    private ResponseEntity<Resource> serve(StorageService.Download download, String fileName) {
        if (!download.isFound()) {
            return ResponseEntity.notFound().build();
        }
        if (download.redirect() != null) {
            // Signed links are private to the requester; a CDN URL may be cached by anyone.
            CacheControl cache = download.cacheFor().isZero()
                    ? CacheControl.noStore()
                    : CacheControl.maxAge(download.cacheFor()).cachePrivate();
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(download.redirect())
                    .cacheControl(cache)
                    .build();
        }

        // Local file. Returning a Resource lets Spring MVC answer Range requests (206 Partial
        // Content), which audio/video players use to start playback and seek. Names are random
        // UUIDs and files never change, so responses are cacheable forever.
        Resource resource = download.resource();
        MediaType mediaType = MediaTypeFactory.getMediaType(resource)
                .orElseGet(() -> resolveFallbackMediaType(fileName));
        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(download.cacheFor()).cachePublic().immutable())
                .eTag("\"" + fileName + "\"")
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + fileName + "\"")
                .body(resource);
    }

    private MediaType resolveFallbackMediaType(String fileName) {
        String lower = fileName != null ? fileName.toLowerCase() : "";
        if (lower.endsWith(".m4a")) return MediaType.parseMediaType("audio/mp4");
        if (lower.endsWith(".mp3")) return MediaType.parseMediaType("audio/mpeg");
        if (lower.endsWith(".wav")) return MediaType.parseMediaType("audio/wav");
        if (lower.endsWith(".aac")) return MediaType.parseMediaType("audio/aac");
        if (lower.endsWith(".ogg") || lower.endsWith(".opus")) return MediaType.parseMediaType("audio/ogg");
        if (lower.endsWith(".mp4")) return MediaType.parseMediaType("video/mp4");
        if (lower.endsWith(".mov")) return MediaType.parseMediaType("video/quicktime");
        if (lower.endsWith(".webm")) return MediaType.parseMediaType("video/webm");
        if (lower.endsWith(".webp")) return MediaType.parseMediaType("image/webp");
        return MediaType.APPLICATION_OCTET_STREAM;
    }
}

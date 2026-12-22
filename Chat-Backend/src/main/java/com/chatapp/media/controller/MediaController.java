package com.chatapp.media.controller;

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

    /** Uploaded files are immutable (random UUID names), so clients may cache them for a year. */
    private static final Duration MEDIA_CACHE_MAX_AGE = Duration.ofDays(365);

    private final Path uploadLocation = Paths.get("./uploads").toAbsolutePath().normalize();

    public MediaController() {
        try {
            Files.createDirectories(uploadLocation);
            log.info("Media upload directory initialized at: {}", uploadLocation);
        } catch (IOException e) {
            log.error("Could not initialize upload directory: {}", e.getMessage());
        }
    }

    /**
     * Upload an image, video, audio, PDF or document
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
                fileExtension = originalFileName.substring(extIdx);
            } else if (contentType != null) {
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

            Path targetPath = this.uploadLocation.resolve(uniqueFileName);
            // transferTo moves the multipart temp file when possible instead of copying it byte by
            // byte through the JVM, which matters for large videos.
            file.transferTo(targetPath);

            String fileUrl = "/uploads/" + uniqueFileName;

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
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "File upload failed: " + e.getMessage()));
        }
    }

    /**
     * Serves uploaded media.
     *
     * Returning a {@link Resource} lets Spring MVC handle single and multi-part Range requests
     * (206 Partial Content), which audio/video players use to start playback and seek without
     * downloading the whole file. Upload names are random UUIDs and files are never modified, so
     * responses are cacheable forever: players and image caches re-use the local copy instead of
     * downloading the same media every time a chat is opened. The ETag lets clients revalidate
     * with a 304 instead of a full download.
     * GET /uploads/{fileName}
     */
    @GetMapping("/uploads/{fileName}")
    public ResponseEntity<Resource> serveFile(@PathVariable("fileName") String fileName) {
        Path filePath = this.uploadLocation.resolve(fileName).normalize();
        if (!filePath.startsWith(this.uploadLocation) || !Files.isRegularFile(filePath) || !Files.isReadable(filePath)) {
            return ResponseEntity.notFound().build();
        }

        Resource resource = new FileSystemResource(filePath);
        MediaType mediaType = MediaTypeFactory.getMediaType(resource)
                .orElseGet(() -> resolveFallbackMediaType(fileName));

        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(MEDIA_CACHE_MAX_AGE).cachePublic().immutable())
                .eTag("\"" + filePath.getFileName() + "\"")
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filePath.getFileName() + "\"")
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

package com.chatapp.media.storage;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * Where uploaded files (chat photos, videos, voice notes, documents, profile and group photos)
 * are kept. The database only ever stores a short URL to the file, never its bytes.
 *
 * <ul>
 *   <li>{@code local}: files on this server's disk. For development only: most hosts wipe the
 *       disk on every restart/redeploy, and several server instances would not share it.</li>
 *   <li>{@code s3}: an Amazon S3 bucket, or any S3-compatible store (Cloudflare R2, MinIO,
 *       DigitalOcean Spaces, Backblaze B2...) via {@code endpoint}. Use this in production.</li>
 * </ul>
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "app.storage")
public class StorageProperties {

    /** {@code local} or {@code s3}. */
    private String type = "local";

    /** Root folder for {@code local} storage. Also where pre-S3 uploads are looked for. */
    private String localDir = "./uploads";

    /**
     * With {@code local} storage, also move photos still stored in the database onto this disk.
     * Off by default: on a host that wipes its disk on redeploy those photos would be lost. With
     * {@code s3} they are always moved (the bucket is durable).
     */
    private boolean localMigrateDbPhotos = false;

    private final S3 s3 = new S3();

    public boolean isS3() {
        return "s3".equalsIgnoreCase(type);
    }

    @Getter
    @Setter
    public static class S3 {
        /** Bucket name (required for {@code s3}). */
        private String bucket;
        /** AWS region, e.g. {@code ap-south-1}. Use {@code auto} for Cloudflare R2. */
        private String region = "ap-south-1";
        /** Custom endpoint for S3-compatible stores; blank for Amazon S3. */
        private String endpoint;
        /**
         * Static credentials. Leave blank to use the default AWS chain (env vars
         * AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, an instance/task IAM role, ~/.aws...).
         */
        private String accessKey;
        private String secretKey;
        /** Path-style URLs ({@code endpoint/bucket/key}); needed by MinIO and some other stores. */
        private boolean pathStyle = false;
        /**
         * Optional public base URL (a CloudFront/CDN domain or public bucket URL), e.g.
         * {@code https://cdn.example.com}. When set, files are served from there directly; when
         * blank the bucket stays private and clients get short-lived signed links.
         */
        private String publicBaseUrl;
        /** Lifetime of signed download links (private bucket). */
        private Duration presignTtl = Duration.ofHours(6);
    }
}

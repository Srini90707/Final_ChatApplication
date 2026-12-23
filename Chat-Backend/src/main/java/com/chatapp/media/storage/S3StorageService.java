package com.chatapp.media.storage;

import lombok.extern.slf4j.Slf4j;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.AwsCredentialsProvider;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.ContentStreamProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.URI;
import java.time.Duration;

/**
 * Production storage: an S3 bucket (or S3-compatible store). Uploads stream straight into the
 * bucket; downloads never pass through this server. Clients are redirected to the CDN/public URL
 * when one is configured, otherwise to a short-lived signed link, so the bucket can stay private.
 */
@Slf4j
public class S3StorageService implements StorageService {

    /** Files are immutable (random UUID keys), so CDN/public URLs are cacheable for a year. */
    private static final Duration PUBLIC_CACHE = Duration.ofDays(365);
    /** Signed links are reused until shortly before they expire. */
    private static final Duration PRESIGN_SAFETY_MARGIN = Duration.ofMinutes(10);

    private final S3Client client;
    private final S3Presigner presigner;
    private final String bucket;
    private final String publicBaseUrl;
    private final Duration presignTtl;

    public S3StorageService(StorageProperties.S3 cfg) {
        if (!StringUtils.hasText(cfg.getBucket())) {
            throw new IllegalStateException(
                    "app.storage.type=s3 needs a bucket: set S3_BUCKET (and S3_REGION, credentials).");
        }
        this.bucket = cfg.getBucket().trim();
        this.publicBaseUrl = StringUtils.hasText(cfg.getPublicBaseUrl())
                ? cfg.getPublicBaseUrl().trim().replaceAll("/+$", "")
                : null;
        this.presignTtl = cfg.getPresignTtl() != null ? cfg.getPresignTtl() : Duration.ofHours(6);

        Region region = Region.of(StringUtils.hasText(cfg.getRegion()) ? cfg.getRegion().trim() : "us-east-1");
        AwsCredentialsProvider credentials = StringUtils.hasText(cfg.getAccessKey()) && StringUtils.hasText(cfg.getSecretKey())
                ? StaticCredentialsProvider.create(AwsBasicCredentials.create(cfg.getAccessKey().trim(), cfg.getSecretKey().trim()))
                : DefaultCredentialsProvider.create();
        S3Configuration s3Config = S3Configuration.builder().pathStyleAccessEnabled(cfg.isPathStyle()).build();

        var clientBuilder = S3Client.builder().region(region).credentialsProvider(credentials).serviceConfiguration(s3Config);
        var presignerBuilder = S3Presigner.builder().region(region).credentialsProvider(credentials).serviceConfiguration(s3Config);
        if (StringUtils.hasText(cfg.getEndpoint())) {
            URI endpoint = URI.create(cfg.getEndpoint().trim());
            clientBuilder.endpointOverride(endpoint);
            presignerBuilder.endpointOverride(endpoint);
        }
        this.client = clientBuilder.build();
        this.presigner = presignerBuilder.build();

        try {
            client.headBucket(HeadBucketRequest.builder().bucket(bucket).build());
            log.info("Media storage: S3 bucket '{}' ({}){}", bucket, region,
                    publicBaseUrl != null ? ", served from " + publicBaseUrl : ", private with signed links");
        } catch (Exception e) {
            // Do not stop the whole server for a storage hiccup at boot; uploads will report errors.
            log.error("Media storage: S3 bucket '{}' is not reachable: {}", bucket, e.getMessage());
        }
    }

    @Override
    public void put(String key, Source content, long size, String contentType) throws IOException {
        // Each attempt (the SDK retries network/5xx errors) reads a fresh stream from the start.
        RetryableStreams streams = new RetryableStreams(content);
        String type = StringUtils.hasText(contentType) ? contentType : "application/octet-stream";
        try {
            client.putObject(
                    PutObjectRequest.builder()
                            .bucket(bucket)
                            .key(key)
                            .contentType(type)
                            .cacheControl("public, max-age=31536000, immutable")
                            .build(),
                    RequestBody.fromContentProvider(streams, size, type));
        } catch (Exception e) {
            throw new IOException("Could not store file in S3: " + e.getMessage(), e);
        } finally {
            streams.close();
        }
    }

    /** Opens a new stream per attempt and closes the previous one. */
    private static final class RetryableStreams implements ContentStreamProvider {
        private final Source source;
        private InputStream current;

        RetryableStreams(Source source) {
            this.source = source;
        }

        @Override
        public synchronized InputStream newStream() {
            close();
            try {
                current = source.open();
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
            return current;
        }

        synchronized void close() {
            closeQuietly(current);
            current = null;
        }
    }

    private static void closeQuietly(InputStream in) {
        if (in == null) return;
        try {
            in.close();
        } catch (IOException ignored) {
            // nothing to do
        }
    }

    @Override
    public void delete(String key) {
        try {
            client.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build());
        } catch (Exception e) {
            log.warn("Could not delete S3 object {}: {}", key, e.getMessage());
        }
    }

    @Override
    public Download download(String key) {
        if (publicBaseUrl != null) {
            return new Download(null, URI.create(publicBaseUrl + "/" + key), PUBLIC_CACHE);
        }
        try {
            URI signed = presigner.presignGetObject(GetObjectPresignRequest.builder()
                            .signatureDuration(presignTtl)
                            .getObjectRequest(GetObjectRequest.builder().bucket(bucket).key(key).build())
                            .build())
                    .url().toURI();
            Duration cacheFor = presignTtl.minus(PRESIGN_SAFETY_MARGIN);
            return new Download(null, signed, cacheFor.isNegative() ? Duration.ZERO : cacheFor);
        } catch (Exception e) {
            log.error("Could not sign S3 link for {}: {}", key, e.getMessage());
            return Download.notFound();
        }
    }
}

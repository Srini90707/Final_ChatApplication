package com.chatapp.media.storage;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Minimal in-process S3 (path-style: /bucket/key) for tests. The real AWS SDK talks to it, so
 * uploads (including aws-chunked signed streaming bodies), signed download links, deletes and the
 * start-up bucket check go through exactly the code that runs against Amazon S3.
 */
final class FakeS3Server implements AutoCloseable {

    final String bucket;
    final Map<String, byte[]> objects = new ConcurrentHashMap<>();
    final Map<String, String> contentTypes = new ConcurrentHashMap<>();
    final AtomicInteger signedGets = new AtomicInteger();
    final AtomicInteger unsignedGets = new AtomicInteger();
    /** The next N uploads fail with a 500, like a transient S3 error (the SDK must retry). */
    final AtomicInteger failNextPuts = new AtomicInteger();
    final AtomicInteger putAttempts = new AtomicInteger();
    private final HttpServer server;

    FakeS3Server(String bucket) throws IOException {
        this.bucket = bucket;
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(Executors.newFixedThreadPool(32));
        server.createContext("/", this::handle);
        server.start();
    }

    String endpoint() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    private void handle(HttpExchange ex) throws IOException {
        try {
            handleUnsafe(ex);
        } catch (Exception e) {
            System.err.println("FakeS3 " + ex.getRequestMethod() + " " + ex.getRequestURI() + " failed: " + e);
            e.printStackTrace();
            try {
                send(ex, 500, String.valueOf(e).getBytes(StandardCharsets.UTF_8));
            } catch (Exception ignored) {
                // response already started
            }
        } finally {
            ex.close();
        }
    }

    private void handleUnsafe(HttpExchange ex) throws Exception {
        {
            String path = ex.getRequestURI().getRawPath();
            String prefix = "/" + bucket;
            if (!path.startsWith(prefix)) {
                send(ex, 404, new byte[0]);
                return;
            }
            String key = path.length() > prefix.length() + 1 ? path.substring(prefix.length() + 1) : "";
            switch (ex.getRequestMethod()) {
                case "HEAD" -> {
                    String q = ex.getRequestURI().getRawQuery();
                    if (q != null && q.contains("X-Amz-Signature=")) signedGets.incrementAndGet();
                    if (key.isEmpty() || objects.containsKey(key)) {
                        ex.sendResponseHeaders(200, -1);
                    } else {
                        ex.sendResponseHeaders(404, -1);
                    }
                }
                case "PUT" -> {
                    byte[] body = ex.getRequestBody().readAllBytes();
                    putAttempts.incrementAndGet();
                    if (failNextPuts.getAndUpdate(n -> Math.max(0, n - 1)) > 0) {
                        send(ex, 500, "<Error><Code>InternalError</Code></Error>".getBytes(StandardCharsets.UTF_8));
                        return;
                    }
                    String sha = ex.getRequestHeaders().getFirst("x-amz-content-sha256");
                    if (sha != null && sha.startsWith("STREAMING-")) {
                        body = decodeAwsChunked(body);
                    }
                    String decodedLength = ex.getRequestHeaders().getFirst("x-amz-decoded-content-length");
                    if (decodedLength != null && Long.parseLong(decodedLength) != body.length) {
                        send(ex, 400, "length mismatch".getBytes(StandardCharsets.UTF_8));
                        return;
                    }
                    objects.put(key, body);
                    String type = ex.getRequestHeaders().getFirst("Content-Type");
                    if (type != null) contentTypes.put(key, type);
                    // Like S3: the ETag of a single-part upload is the MD5 of the content (the SDK checks it).
                    ex.getResponseHeaders().add("ETag", "\"" + java.util.HexFormat.of().formatHex(
                            java.security.MessageDigest.getInstance("MD5").digest(body)) + "\"");
                    send(ex, 200, new byte[0]);
                }
                case "GET" -> {
                    String query = ex.getRequestURI().getRawQuery();
                    if (query != null && query.contains("X-Amz-Signature=") && query.contains("X-Amz-Expires=")) {
                        signedGets.incrementAndGet();
                    } else {
                        unsignedGets.incrementAndGet();
                    }
                    byte[] data = objects.get(key);
                    if (data == null) {
                        send(ex, 404, new byte[0]);
                        return;
                    }
                    ex.getResponseHeaders().add("Content-Type", contentTypes.getOrDefault(key, "application/octet-stream"));
                    send(ex, 200, data);
                }
                case "DELETE" -> {
                    objects.remove(key);
                    ex.sendResponseHeaders(204, -1);
                }
                default -> send(ex, 405, new byte[0]);
            }
        }
    }

    private static void send(HttpExchange ex, int status, byte[] body) throws IOException {
        ex.sendResponseHeaders(status, body.length == 0 ? -1 : body.length);
        if (body.length > 0) {
            try (OutputStream out = ex.getResponseBody()) {
                out.write(body);
            }
        }
    }

    /** aws-chunked: "<hex size>;chunk-signature=...\r\n<data>\r\n" ... "0;chunk-signature=...\r\n\r\n". */
    static byte[] decodeAwsChunked(byte[] in) {
        ByteArrayOutputStream out = new ByteArrayOutputStream(in.length);
        int pos = 0;
        while (pos < in.length) {
            int lineEnd = indexOfCrlf(in, pos);
            if (lineEnd < 0) break;
            String header = new String(in, pos, lineEnd - pos, StandardCharsets.US_ASCII);
            int semi = header.indexOf(';');
            int size = Integer.parseInt((semi >= 0 ? header.substring(0, semi) : header).trim(), 16);
            pos = lineEnd + 2;
            if (size == 0) break;
            out.write(in, pos, size);
            pos += size + 2;
        }
        return out.toByteArray();
    }

    private static int indexOfCrlf(byte[] b, int from) {
        for (int i = from; i < b.length - 1; i++) {
            if (b[i] == '\r' && b[i + 1] == '\n') return i;
        }
        return -1;
    }

    @Override
    public void close() {
        server.stop(0);
    }

    static byte[] readAll(InputStream in) throws IOException {
        return in.readAllBytes();
    }
}

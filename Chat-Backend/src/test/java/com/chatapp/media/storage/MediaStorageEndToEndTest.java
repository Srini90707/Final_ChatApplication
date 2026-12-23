package com.chatapp.media.storage;

import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.security.jwt.service.JwtService;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Images, voice notes and videos through the real stack with S3 storage: HTTP API, security,
 * PostgreSQL (embedded) and the AWS SDK talking to an in-process S3. Checks that every user gets
 * back exactly the bytes that were saved for that message/photo (never another user's), that
 * nothing but URLs reaches the database, and measures payload sizes and timings.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.driver-class-name=org.postgresql.Driver",
        "spring.jpa.hibernate.ddl-auto=create",
        "spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect",
        "app.db.index-bootstrap.enabled=false",
        "app.otp.two-factor.api-key=stub",
        "spring.mail.host=",
        "app.jwt.secret=dGVzdC1zZWNyZXQtdGhhdC1pcy1hdC1sZWFzdC0yNTYtYml0cy1sb25nLWZvci1obWFjLXNoYQ==",
        "spring.ai.openai.api-key=test",
        "logging.level.root=WARN",
        "app.storage.type=s3",
        "app.storage.s3.bucket=chat-media-test",
        "app.storage.s3.region=us-east-1",
        "app.storage.s3.access-key=test",
        "app.storage.s3.secret-key=test",
        "app.storage.s3.path-style=true",
        "app.storage.s3.presign-ttl=PT1H"
})
class MediaStorageEndToEndTest {

    private static final io.zonky.test.db.postgres.embedded.EmbeddedPostgres PG;
    private static final FakeS3Server S3;
    private static final Path LOCAL_DIR;

    static {
        try {
            PG = io.zonky.test.db.postgres.embedded.EmbeddedPostgres.builder().start();
            S3 = new FakeS3Server("chat-media-test");
            LOCAL_DIR = Files.createTempDirectory("legacy-uploads");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> PG.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "");
        registry.add("app.storage.s3.endpoint", S3::endpoint);
        registry.add("app.storage.local-dir", LOCAL_DIR::toString);
    }

    private static final String A = "+919200000001";
    private static final String B = "+919200000002";
    private static final String C = "+919200000003"; // not connected to A or B

    @LocalServerPort
    private int port;
    @Autowired
    private UserRepository users;
    @Autowired
    private UserConnectionRepository connections;
    @Autowired
    private JwtService jwtService;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private MediaMigrationRunner migration;
    @MockBean
    private PushNotificationService push;

    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient noRedirect = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build();
    private final HttpClient follow = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build();
    private final Random random = new Random(42);

    @BeforeAll
    void setUp() {
        for (String n : List.of(A, B, C)) {
            users.save(User.builder().number(n).name("User " + n.substring(n.length() - 1))
                    .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
        }
        connect(A, B);
    }

    private void connect(String a, String b) {
        connections.save(UserConnection.builder().senderId(a).receiverId(b).status(ConnectionStatus.ACCEPTED)
                .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
    }

    @AfterAll
    void tearDown() throws Exception {
        S3.close();
        PG.close();
    }

    // ---------------------------------------------------------------- helpers

    private String token(String user) {
        return jwtService.generateAccessToken(user);
    }

    private String base() {
        return "http://localhost:" + port;
    }

    private JsonNode api(String method, String path, String as, Object body, int expectStatus) throws Exception {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(base() + path))
                .header("Content-Type", "application/json")
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        if (as != null) req.header("Authorization", "Bearer " + token(as));
        HttpResponse<String> res = noRedirect.send(req.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(expectStatus, res.statusCode(), method + " " + path + " -> " + res.body());
        return res.body().isBlank() ? null : json.readTree(res.body());
    }

    private HttpResponse<String> uploadRaw(String as, String fileName, String mime, byte[] content) throws Exception {
        String boundary = "----b" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + fileName
                + "\"\r\nContent-Type: " + mime + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        body.write(content);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(base() + "/media/upload"))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()));
        if (as != null) req.header("Authorization", "Bearer " + token(as));
        return noRedirect.send(req.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode upload(String as, String fileName, String mime, byte[] content) throws Exception {
        HttpResponse<String> res = uploadRaw(as, fileName, mime, content);
        assertEquals(200, res.statusCode(), res.body());
        return json.readTree(res.body());
    }

    /** Downloads like the phone does: no token, following the redirect to the bucket. */
    private byte[] download(String url) throws Exception {
        HttpResponse<byte[]> res = follow.send(HttpRequest.newBuilder(URI.create(base() + url)).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertEquals(200, res.statusCode(), "GET " + url);
        return res.body();
    }

    private byte[] randomBytes(int size) {
        byte[] b = new byte[size];
        random.nextBytes(b);
        return b;
    }

    /** Random bytes with a JPEG signature (the server recognises photos by their first bytes). */
    private byte[] fakeJpeg(int size) {
        byte[] b = randomBytes(size);
        b[0] = (byte) 0xFF;
        b[1] = (byte) 0xD8;
        b[2] = (byte) 0xFF;
        return b;
    }

    private static String sha(byte[] b) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b));
    }

    private static String fileOf(String url) {
        return url.substring(url.lastIndexOf('/') + 1);
    }

    // ---------------------------------------------------------------- chat attachments

    @Test
    @Order(1)
    void uploadsNeedASignedInUser() throws Exception {
        assertEquals(401, uploadRaw(null, "x.jpg", "image/jpeg", fakeJpeg(1000)).statusCode());
    }

    @Test
    @Order(2)
    void imageAudioAndVideoReachTheRecipientUnchanged() throws Exception {
        record Sent(String type, String name, String mime, byte[] bytes) { }
        List<Sent> sent = List.of(
                new Sent("image", "photo.jpg", "image/jpeg", fakeJpeg(150_000)),
                new Sent("audio", "voice.m4a", "audio/m4a", randomBytes(400_000)),
                new Sent("video", "clip.mp4", "video/mp4", randomBytes(6_000_000)));

        for (Sent s : sent) {
            JsonNode up = upload(A, s.name(), s.mime(), s.bytes());
            String url = up.get("fileUrl").asText();
            assertTrue(url.matches("/uploads/[0-9a-f-]{36}\\.\\w+"), url);
            assertEquals(s.type(), up.get("messageType").asText());
            assertEquals(s.bytes().length, up.get("fileSize").asLong());

            // Stored in the bucket under media/, not on the server disk.
            assertArrayEquals(s.bytes(), S3.objects.get("media/" + fileOf(url)), "bucket copy of " + s.name());
            assertEquals(s.mime(), S3.contentTypes.get("media/" + fileOf(url)));
            try (var files = Files.list(LOCAL_DIR)) {
                assertEquals(0, files.filter(Files::isRegularFile).count(), "nothing written to local disk");
            }

            // A sends it to B; B reads the conversation and downloads it.
            api("POST", "/messages", A, Map.of("receiverId", B, "text", "enc:" + s.type(), "messageType", s.type(),
                    "attachmentUrl", url, "attachmentName", s.name(), "attachmentSize", s.bytes().length), 200);
            JsonNode history = api("GET", "/messages/" + A, B, null, 200);
            JsonNode msg = null;
            for (JsonNode m : history) {
                if (url.equals(m.path("attachmentUrl").asText())) msg = m;
            }
            assertNotNull(msg, "B sees the message with the same attachment URL");
            assertEquals(s.type(), msg.get("messageType").asText());
            assertEquals(sha(s.bytes()), sha(download(url)), "B downloads exactly what A uploaded: " + s.name());
        }

        // C is not in that conversation and sees none of it.
        JsonNode cView = api("GET", "/messages/" + A, C, null, 200);
        assertEquals(0, cView.size(), "a stranger sees no messages or attachment links");
    }

    @Test
    @Order(3)
    void downloadsAreRedirectedToShortLivedSignedLinks() throws Exception {
        byte[] img = fakeJpeg(20_000);
        String url = upload(B, "p.jpg", "image/jpeg", img).get("fileUrl").asText();

        HttpResponse<Void> res = noRedirect.send(HttpRequest.newBuilder(URI.create(base() + url)).GET().build(),
                HttpResponse.BodyHandlers.discarding());
        assertEquals(302, res.statusCode());
        String location = res.headers().firstValue("Location").orElseThrow();
        assertTrue(location.startsWith(S3.endpoint() + "/chat-media-test/media/" + fileOf(url)), location);
        assertTrue(location.contains("X-Amz-Signature=") && location.contains("X-Amz-Expires=3600"), location);
        String cache = res.headers().firstValue("Cache-Control").orElse("");
        assertTrue(cache.contains("private") && cache.contains("max-age=3000"), cache);

        // Path tricks are refused (by the security firewall or the file-name check), never redirected.
        int traversal = noRedirect.send(HttpRequest.newBuilder(URI.create(base() + "/uploads/..%2Fsecret")).GET().build(),
                HttpResponse.BodyHandlers.discarding()).statusCode();
        assertTrue(traversal == 400 || traversal == 404, "traversal answered " + traversal);
        // A name that is not ours to sign is never turned into a bucket link.
        assertEquals(404, noRedirect.send(HttpRequest.newBuilder(URI.create(base() + "/uploads/.hidden")).GET().build(),
                HttpResponse.BodyHandlers.discarding()).statusCode());
    }

    @Test
    @Order(4)
    void concurrentUploadsFromDifferentUsersNeverMixUp() throws Exception {
        int count = 40;
        ExecutorService pool = Executors.newFixedThreadPool(16);
        try {
            List<Future<String[]>> futures = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                String user = i % 2 == 0 ? A : B;
                byte[] content = randomBytes(50_000 + i * 1_000);
                String type = new String[]{"photo.jpg", "voice.m4a", "clip.mp4"}[i % 3];
                byte[] body = type.endsWith(".jpg") ? fakeJpeg(content.length) : content;
                String mime = type.endsWith(".jpg") ? "image/jpeg" : type.endsWith(".m4a") ? "audio/m4a" : "video/mp4";
                Callable<String[]> job = () -> new String[]{upload(user, type, mime, body).get("fileUrl").asText(), sha(body)};
                futures.add(pool.submit(job));
            }
            Set<String> urls = new HashSet<>();
            for (Future<String[]> f : futures) {
                String[] r = f.get();
                assertTrue(urls.add(r[0]), "every upload gets its own URL");
                assertEquals(r[1], sha(download(r[0])), "URL returns its own file, not another user's");
            }
            assertEquals(count, urls.size());
        } finally {
            pool.shutdownNow();
        }
    }

    // ---------------------------------------------------------------- profile and group photos

    @Test
    @Order(5)
    void profilePhotosAreStoredInS3AndEachUserSeesTheRightOne() throws Exception {
        byte[] photoA = fakeJpeg(30_000);
        byte[] photoB = fakeJpeg(32_000);

        String urlA = api("PUT", "/user/update/" + A, A,
                Map.of("number", A, "profileImage", Base64.getEncoder().encodeToString(photoA)), 200)
                .get("profileImage").asText();
        String urlB = api("PUT", "/user/update/" + B, B,
                Map.of("number", B, "profileImage", "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(photoB)), 200)
                .get("profileImage").asText();
        assertTrue(urlA.matches("/avatars/[0-9a-f-]{36}\\.jpg"), urlA);
        assertNotEquals(urlA, urlB);

        // Database holds only the URL.
        assertEquals(urlA, jdbc.queryForObject("SELECT profile_image_url FROM users WHERE number = ?", String.class, A));

        // B's friend list shows A's photo URL; it downloads A's photo, and vice versa.
        JsonNode friendsOfB = api("GET", "/connection/friends", B, null, 200);
        assertEquals(urlA, friendsOfB.get(0).get("profileImage").asText());
        assertArrayEquals(photoA, download(urlA));
        JsonNode friendsOfA = api("GET", "/connection/friends", A, null, 200);
        assertEquals(urlB, friendsOfA.get(0).get("profileImage").asText());
        assertArrayEquals(photoB, download(urlB));

        // Echoing the URL back (e.g. a name change) keeps the photo.
        assertEquals(urlA, api("PUT", "/user/update/" + A, A, Map.of("number", A, "name", "Asha", "profileImage", urlA), 200)
                .get("profileImage").asText());

        // A new photo replaces the old one; the old file is deleted from the bucket.
        byte[] photoA2 = fakeJpeg(28_000);
        String urlA2 = api("PUT", "/user/update/" + A, A,
                Map.of("number", A, "profileImage", Base64.getEncoder().encodeToString(photoA2)), 200)
                .get("profileImage").asText();
        assertNotEquals(urlA, urlA2);
        assertFalse(S3.objects.containsKey("avatars/" + fileOf(urlA)), "old photo deleted");
        assertArrayEquals(photoA2, download(urlA2));
        assertArrayEquals(photoB, download(urlB), "B's photo untouched");

        // Removing the photo clears it everywhere.
        JsonNode removed = api("PUT", "/user/update/" + A, A, Map.of("number", A, "profileImage", ""), 200);
        assertTrue(removed.get("profileImage").isNull());
        assertFalse(S3.objects.containsKey("avatars/" + fileOf(urlA2)));
        assertTrue(api("GET", "/connection/friends", B, null, 200).get(0).get("profileImage").isNull());

        // Only your own profile can be changed, and only real images are accepted.
        api("PUT", "/user/update/" + B, A, Map.of("number", B, "profileImage", Base64.getEncoder().encodeToString(photoA)), 403);
        api("PUT", "/user/update/" + A, A, Map.of("number", A,
                "profileImage", Base64.getEncoder().encodeToString("<script>".getBytes())), 400);
    }

    @Test
    @Order(6)
    void groupPhotoIsSharedWithMembersOnly() throws Exception {
        byte[] groupPhoto = fakeJpeg(25_000);
        JsonNode group = api("POST", "/groups", A, Map.of("name", "Trip", "memberIds", List.of(B),
                "groupImage", Base64.getEncoder().encodeToString(groupPhoto)), 201);
        String url = group.get("groupImage").asText();
        assertTrue(url.startsWith("/avatars/"), url);

        JsonNode bGroups = api("GET", "/groups", B, null, 200);
        assertEquals(url, bGroups.get(0).get("groupImage").asText());
        assertArrayEquals(groupPhoto, download(url));
        assertEquals(0, api("GET", "/groups", C, null, 200).size(), "non-members do not see the group");
    }

    // ---------------------------------------------------------------- migration of existing data

    @Test
    @Order(7)
    void existingPhotosAndDiskFilesAreMovedOutOfTheDatabase() throws Exception {
        // Simulate an existing production database: photo bytes in the old column, and an
        // attachment saved on the server disk before S3.
        jdbc.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image BYTEA");
        jdbc.execute("ALTER TABLE chat_groups ADD COLUMN IF NOT EXISTS group_image BYTEA");
        byte[] legacyPhoto = fakeJpeg(40_000);
        jdbc.update("UPDATE users SET profile_image = ?, profile_image_url = NULL WHERE number = ?", legacyPhoto, C);
        byte[] legacyVideo = randomBytes(300_000);
        String legacyName = UUID.randomUUID() + ".mp4";
        Files.write(LOCAL_DIR.resolve(legacyName), legacyVideo);

        // Before migration the old file is still served from disk.
        assertArrayEquals(legacyVideo, download("/uploads/" + legacyName));

        migration.migrateAll();

        Map<String, Object> row = jdbc.queryForMap("SELECT profile_image, profile_image_url FROM users WHERE number = ?", C);
        assertNull(row.get("profile_image"), "photo bytes removed from the database");
        String url = (String) row.get("profile_image_url");
        assertNotNull(url);
        assertArrayEquals(legacyPhoto, download(url));

        assertFalse(Files.exists(LOCAL_DIR.resolve(legacyName)), "disk copy removed");
        assertArrayEquals(legacyVideo, S3.objects.get("media/" + legacyName));
        assertArrayEquals(legacyVideo, download("/uploads/" + legacyName), "old message link still works");

        // Running again changes nothing.
        migration.migrateAll();
        assertEquals(url, jdbc.queryForObject("SELECT profile_image_url FROM users WHERE number = ?", String.class, C));
    }

    // ---------------------------------------------------------------- robustness

    @Test
    @Order(8)
    void aTransientS3ErrorIsRetriedWithTheWholeFile() throws Exception {
        byte[] video = randomBytes(3_000_000); // well beyond what a single stream could rewind
        int before = S3.putAttempts.get();
        S3.failNextPuts.set(2);
        String url = upload(A, "retry.mp4", "video/mp4", video).get("fileUrl").asText();
        assertEquals(3, S3.putAttempts.get() - before, "two failed attempts, then success");
        assertArrayEquals(video, S3.objects.get("media/" + fileOf(url)));
        assertArrayEquals(video, download(url));
    }

    @Test
    @Order(9)
    void oddFileNamesStillGiveADownloadableLink() throws Exception {
        byte[] doc = randomBytes(5_000);
        JsonNode up = upload(A, "Report final.(v2)", "application/pdf", doc);
        String url = up.get("fileUrl").asText();
        assertTrue(url.matches("/uploads/[0-9a-f-]{36}\\.pdf"), url);
        assertArrayEquals(doc, download(url));

        byte[] audio = randomBytes(5_000);
        String url2 = upload(B, "voice.M4A", "audio/mp4", audio).get("fileUrl").asText();
        assertTrue(url2.endsWith(".m4a"), url2);
        assertArrayEquals(audio, download(url2));
    }

    @Test
    @Order(10)
    void playersMayProbeWithHead() throws Exception {
        String url = upload(A, "h.jpg", "image/jpeg", fakeJpeg(2_000)).get("fileUrl").asText();
        HttpResponse<Void> res = noRedirect.send(HttpRequest.newBuilder(URI.create(base() + url))
                .method("HEAD", HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.discarding());
        assertEquals(302, res.statusCode(), "HEAD needs no token, like GET");
    }

    // ---------------------------------------------------------------- performance

    @Test
    @Order(20)
    void performance() throws Exception {
        // 1) Friend list payload with 50 friends who all have a ~30 KB photo.
        String p = "+919300000000";
        users.save(User.builder().number(p).name("Popular").createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
        long inlineBase64Bytes = 0;
        for (int i = 1; i <= 50; i++) {
            String f = String.format("+9193000%05d", i);
            byte[] photo = fakeJpeg(30_000);
            inlineBase64Bytes += Base64.getEncoder().encodeToString(photo).length();
            users.save(User.builder().number(f).name("Friend " + i).createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
            api("PUT", "/user/update/" + f, f, Map.of("number", f, "profileImage", Base64.getEncoder().encodeToString(photo)), 200);
            connect(p, f);
        }
        api("GET", "/connection/friends", p, null, 200); // warm-up
        long t0 = System.nanoTime();
        int runs = 20;
        int payload = 0;
        for (int i = 0; i < runs; i++) {
            HttpResponse<String> r = noRedirect.send(HttpRequest.newBuilder(URI.create(base() + "/connection/friends"))
                    .header("Authorization", "Bearer " + token(p)).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, r.statusCode());
            payload = r.body().getBytes(StandardCharsets.UTF_8).length;
        }
        double friendsMs = (System.nanoTime() - t0) / 1e6 / runs;

        // 2) Redirect cost per media open (no bytes pass through the server).
        String url = upload(A, "x.jpg", "image/jpeg", fakeJpeg(10_000)).get("fileUrl").asText();
        t0 = System.nanoTime();
        for (int i = 0; i < 200; i++) {
            noRedirect.send(HttpRequest.newBuilder(URI.create(base() + url)).GET().build(), HttpResponse.BodyHandlers.discarding());
        }
        double redirectMs = (System.nanoTime() - t0) / 1e6 / 200;

        // 3) Large video upload throughput into the bucket.
        byte[] big = randomBytes(25 * 1024 * 1024);
        t0 = System.nanoTime();
        String bigUrl = upload(B, "long.mp4", "video/mp4", big).get("fileUrl").asText();
        double uploadSec = (System.nanoTime() - t0) / 1e9;
        assertEquals(sha(big), sha(download(bigUrl)));

        System.out.printf("%n==== MEDIA PERFORMANCE ====%n");
        System.out.printf("Friends list (50 friends with photos): %,d bytes per response (photos inline as before: ~%,d bytes), %.1f ms avg%n",
                payload, inlineBase64Bytes + payload, friendsMs);
        System.out.printf("Opening a media link (server redirect only): %.2f ms avg%n", redirectMs);
        System.out.printf("25 MB video upload through the server into the bucket: %.2f s (%.0f MB/s)%n",
                uploadSec, 25 / uploadSec);
        System.out.printf("==========================%n%n");

        assertTrue(payload < 15_000, "friend list carries URLs, not images: " + payload + " bytes");
        assertTrue(payload * 50L < inlineBase64Bytes, "at least 50x smaller than inline photos");
    }
}

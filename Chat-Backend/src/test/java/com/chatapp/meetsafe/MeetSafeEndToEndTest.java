package com.chatapp.meetsafe;

import com.chatapp.meetsafe.scheduler.MeetSafeScheduler;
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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * Meet Safe through the real stack: HTTP API, STOMP delivery to both phones, the watchdog
 * and PostgreSQL row locking (embedded PostgreSQL, never your database).
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.driver-class-name=org.postgresql.Driver",
        "spring.jpa.hibernate.ddl-auto=create",
        "spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect",
        "app.db.index-bootstrap.enabled=false",
        "app.otp.two-factor.api-key=stub",
        "spring.mail.host=",
        "app.jwt.secret=dGVzdC1zZWNyZXQtdGhhdC1pcy1hdC1sZWFzdC0yNTYtYml0cy1sb25nLWZvci1obWFjLXNoYQ==",
        "spring.ai.openai.api-key=test",
        "logging.level.root=WARN"
})
class MeetSafeEndToEndTest {

    private static final io.zonky.test.db.postgres.embedded.EmbeddedPostgres PG = startPostgres();

    private static io.zonky.test.db.postgres.embedded.EmbeddedPostgres startPostgres() {
        try {
            return io.zonky.test.db.postgres.embedded.EmbeddedPostgres.builder().start();
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> PG.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "");
    }

    private static final String A = "+919100000001"; // goes to the meeting
    private static final String B = "+919100000002"; // trusted friend
    private static final String C = "+919100000003"; // stranger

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
    private MeetSafeScheduler watchdog;
    @MockBean
    private PushNotificationService push;

    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();
    private final BlockingQueue<JsonNode> toA = new LinkedBlockingQueue<>();
    private final BlockingQueue<JsonNode> toB = new LinkedBlockingQueue<>();
    private final BlockingQueue<JsonNode> toC = new LinkedBlockingQueue<>();
    private WebSocketStompClient stomp;

    @BeforeAll
    void setUp() throws Exception {
        for (String n : List.of(A, B, C)) {
            users.save(User.builder().number(n).name("User " + n.substring(n.length() - 1))
                    .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
        }
        connections.save(UserConnection.builder().senderId(A).receiverId(B).status(ConnectionStatus.ACCEPTED)
                .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
        stomp = new WebSocketStompClient(new StandardWebSocketClient());
        stomp.setMessageConverter(new MappingJackson2MessageConverter());
        org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler scheduler =
                new org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler();
        scheduler.initialize();
        stomp.setTaskScheduler(scheduler);
        listen(A, toA);
        listen(B, toB);
        listen(C, toC);
    }

    /** Matches a user however the number is written (+91..., 91..., 10 digits). */
    private static String user(String number) {
        String last10 = number.substring(number.length() - 10);
        return org.mockito.ArgumentMatchers.argThat(v -> v != null && v.replaceAll("\\D", "").endsWith(last10));
    }

    @org.junit.jupiter.api.BeforeEach
    void freshQueues() {
        jdbc.update("UPDATE meet_safe_sessions SET status = 'CANCELLED' WHERE status IN ('ACTIVE','AWAITING_CHECKIN','EMERGENCY_ALERT')");
        toA.clear();
        toB.clear();
        toC.clear();
        reset(push);
    }

    @AfterAll
    void tearDown() throws Exception {
        stomp.stop();
        PG.close();
    }

    private void listen(String user, BlockingQueue<JsonNode> sink) throws Exception {
        StompHeaders connect = new StompHeaders();
        connect.add("Authorization", "Bearer " + jwtService.generateAccessToken(user));
        StompSession s = stomp.connectAsync("ws://localhost:" + port + "/ws", new WebSocketHttpHeaders(),
                connect, new StompSessionHandlerAdapter() {}).get(10, TimeUnit.SECONDS);
        StompHeaders sub = new StompHeaders();
        sub.setDestination("/user/queue/meetsafe");
        s.subscribe(sub, new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return Map.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                sink.add(json.valueToTree(payload));
            }
        });
        Thread.sleep(300); // the simple broker sends no RECEIPT; let the SUBSCRIBE register
    }

    private record Reply(int status, JsonNode body) {}

    private Reply call(String method, String path, String as, Object body) throws Exception {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/meetsafe" + path))
                .header("Authorization", "Bearer " + jwtService.generateAccessToken(as))
                .header("Content-Type", "application/json")
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        HttpResponse<String> res = http.send(req.build(), HttpResponse.BodyHandlers.ofString());
        return new Reply(res.statusCode(), res.body().isBlank() ? null : json.readTree(res.body()));
    }

    /** Next update for this phone (within 3 s), skipping location-only repeats of an older status. */
    private static JsonNode next(BlockingQueue<JsonNode> q, String status) throws InterruptedException {
        long until = System.currentTimeMillis() + 3000;
        while (System.currentTimeMillis() < until) {
            JsonNode n = q.poll(until - System.currentTimeMillis(), TimeUnit.MILLISECONDS);
            if (n != null && status.equals(n.path("status").asText())) {
                return n;
            }
        }
        fail("no " + status + " update delivered");
        return null;
    }

    private String start(String as, String friend, int minutes) throws Exception {
        Reply r = call("POST", "/start", as, Map.of("trustedFriendId", friend, "durationMinutes", minutes,
                "initialLatitude", 17.385, "initialLongitude", 78.4867));
        assertEquals(201, r.status(), String.valueOf(r.body()));
        return r.body().get("id").asText();
    }

    private void moveClock(String id, int expectedMinutesAgo, int deadlineMinutesAgo) {
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        jdbc.update("UPDATE meet_safe_sessions SET checkin_expected_at = ?, checkin_deadline = ? WHERE id = ?",
                now.minusMinutes(expectedMinutesAgo), now.minusMinutes(deadlineMinutesAgo), id);
    }

    @Test
    void fullSessionLifecycleReachesBothPhonesInRealTime() throws Exception {
        // Only a contact can be the trusted friend.
        assertEquals(403, call("POST", "/start", C, Map.of("trustedFriendId", A, "durationMinutes", 30)).status());

        long t0 = System.nanoTime();
        String id = start(A, B, 30);
        JsonNode friendView = next(toB, "ACTIVE");
        long deliveredMs = (System.nanoTime() - t0) / 1_000_000;
        assertFalse(friendView.get("isInitiator").asBoolean());
        assertEquals("User 1", friendView.get("userName").asText());
        assertTrue(next(toA, "ACTIVE").get("isInitiator").asBoolean());
        assertFalse(friendView.has("userProfileImage"), "no avatar blobs on every update");
        verify(push, timeout(2000)).sendMeetSafeNotification(user(B), anyString(), anyString(), eq(id), eq("START"), anyMap());

        // Deadlines are UTC (the apps read zone-less times as UTC).
        LocalDateTime expected = LocalDateTime.parse(friendView.get("checkinExpectedAt").asText());
        long drift = Duration.between(LocalDateTime.now(ZoneOffset.UTC).plusMinutes(30), expected).abs().toSeconds();
        assertTrue(drift < 60, "check-in time is UTC, drift " + drift + " s");
        assertTrue(friendView.get("secondsRemaining").asLong() > 29 * 60);

        // One open session at a time.
        assertEquals(409, call("POST", "/start", A, Map.of("trustedFriendId", B, "durationMinutes", 10)).status());

        // A stranger can neither read it nor act on it, even passing the owner's id as a parameter.
        assertEquals(403, call("GET", "/" + id, C, null).status());
        assertEquals(403, call("POST", "/" + id + "/emergency", C, null).status());
        assertEquals(204, call("GET", "/active?userId=" + A, C, null).status());
        assertEquals(403, call("POST", "/" + id + "/safe?userId=" + A, C, null).status());
        assertTrue(toC.isEmpty(), "stranger received nothing");

        // Live location reaches the friend.
        assertEquals(200, call("PUT", "/" + id + "/location", A, Map.of("latitude", 17.4, "longitude", 78.5, "batteryLevel", 64)).status());
        JsonNode moved = next(toB, "ACTIVE");
        assertEquals(17.4, moved.get("lastLatitude").asDouble(), 1e-9);
        assertEquals(64, moved.get("batteryLevel").asInt());
        assertEquals(400, call("PUT", "/" + id + "/location", A, Map.of("latitude", 123, "longitude", 0)).status());

        // Meeting time over: the watchdog prompts the user exactly once.
        moveClock(id, 1, -4);
        watchdog.processWatchdogCheckins();
        watchdog.processWatchdogCheckins();
        next(toA, "AWAITING_CHECKIN");
        next(toB, "AWAITING_CHECKIN");
        verify(push, timeout(2000).times(1)).sendMeetSafeNotification(user(A), anyString(), anyString(), eq(id), eq("CHECKIN_PROMPT"), anyMap());

        // No answer within 5 minutes: emergency alert to the friend, exactly once.
        moveClock(id, 6, 1);
        watchdog.processWatchdogCheckins();
        watchdog.processWatchdogCheckins();
        assertTrue(next(toB, "EMERGENCY_ALERT").get("emergencyTriggered").asBoolean());
        next(toA, "EMERGENCY_ALERT");
        verify(push, timeout(2000).times(1)).sendMeetSafeNotification(user(B), anyString(), anyString(), eq(id), eq("EMERGENCY"), anyMap());

        // During an emergency the user must confirm safety, not quietly extend.
        assertEquals(409, call("POST", "/" + id + "/extend", A, Map.of("additionalMinutes", 15)).status());

        // "I'm safe" ends it for both.
        assertEquals(200, call("POST", "/" + id + "/safe", A, null).status());
        next(toB, "COMPLETED");
        next(toA, "COMPLETED");
        verify(push, timeout(2000)).sendMeetSafeNotification(user(B), anyString(), anyString(), eq(id), eq("SAFE"), anyMap());
        assertEquals(409, call("POST", "/" + id + "/safe", A, null).status());
        assertEquals(204, call("GET", "/active", B, null).status());

        System.out.printf("Meet Safe start -> friend's phone: %d ms%n", deliveredMs);
    }

    @Test
    void imSafeAlwaysBeatsTheWatchdogNoFalseAlarm() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 8; round++) {
                String id = start(A, B, 30);
                jdbc.update("UPDATE meet_safe_sessions SET status = 'AWAITING_CHECKIN' WHERE id = ?", id);
                moveClock(id, 6, 1);
                reset(push);

                CountDownLatch go = new CountDownLatch(1);
                var safe = pool.submit(() -> { go.await(); return call("POST", "/" + id + "/safe", A, null).status(); });
                var dog = pool.submit(() -> { go.await(); watchdog.processWatchdogCheckins(); return 0; });
                go.countDown();
                int safeStatus = safe.get(10, TimeUnit.SECONDS);
                dog.get(10, TimeUnit.SECONDS);

                String finalStatus = jdbc.queryForObject("SELECT status FROM meet_safe_sessions WHERE id = ?", String.class, id);
                assertEquals("COMPLETED", finalStatus, "round " + round + ": user said safe, session must end safe");
                assertEquals(200, safeStatus);
                if (Boolean.TRUE.equals(jdbc.queryForObject(
                        "SELECT emergency_triggered FROM meet_safe_sessions WHERE id = ?", Boolean.class, id))) {
                    // The watchdog got there first: the alert went out, then "safe" was confirmed to the friend.
                    verify(push, timeout(2000)).sendMeetSafeNotification(user(B), anyString(), anyString(), eq(id), eq("SAFE"), anyMap());
                } else {
                    verify(push, after(500).never()).sendMeetSafeNotification(any(), any(), any(), eq(id), eq("EMERGENCY"), any());
                }
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void friendRaisingTheAlarmAlertsTheUserAndCancelTellsTheFriend() throws Exception {
        String id = start(A, B, 60);
        assertEquals(200, call("POST", "/" + id + "/emergency", B, null).status());
        verify(push, timeout(2000)).sendMeetSafeNotification(user(A), anyString(), anyString(), eq(id), eq("EMERGENCY"), anyMap());
        next(toA, "EMERGENCY_ALERT");
        assertEquals(200, call("DELETE", "/" + id, A, null).status());
        next(toB, "CANCELLED");
        verify(push, timeout(2000)).sendMeetSafeNotification(user(B), anyString(), anyString(), eq(id), eq("CANCEL"), anyMap());
    }
}

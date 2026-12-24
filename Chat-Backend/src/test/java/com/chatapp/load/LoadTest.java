package com.chatapp.load;

import com.chatapp.security.jwt.service.JwtService;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.websocket.dto.ChatMessageDto;
import com.chatapp.websocket.service.MessageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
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
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Load test of the whole backend (real HTTP and real STOMP over WebSocket) on an in-memory
 * database. Not part of the normal build; run with:
 *
 * <pre>mvn -o test -Dtest=LoadTest -Dload=true [-Dload.users=2000 -Dload.concurrency=200 ...]</pre>
 *
 * Measures API latency per endpoint under concurrent load, and how long a chat message takes from
 * one user's send to the other user's screen while hundreds of sockets are connected.
 */
@EnabledIfSystemProperty(named = "load", matches = "true")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.driver-class-name=org.postgresql.Driver",
        "spring.datasource.hikari.maximum-pool-size=40",
        "spring.datasource.hikari.minimum-idle=10",
        "spring.jpa.hibernate.ddl-auto=create",
        "spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect",
        "spring.jpa.show-sql=false",
        "app.db.index-bootstrap.enabled=true",
        "app.otp.two-factor.api-key=stub",
        "spring.mail.host=",
        "app.jwt.secret=dGVzdC1zZWNyZXQtdGhhdC1pcy1hdC1sZWFzdC0yNTYtYml0cy1sb25nLWZvci1obWFjLXNoYQ==",
        "spring.ai.openai.api-key=test",
        "logging.level.root=WARN",
        "logging.level.com.chatapp=WARN"
})
class LoadTest {

    /** Real PostgreSQL (not your database): started for this run, deleted afterwards. */
    private static final io.zonky.test.db.postgres.embedded.EmbeddedPostgres PG = startPostgres();

    private static io.zonky.test.db.postgres.embedded.EmbeddedPostgres startPostgres() {
        try {
            return io.zonky.test.db.postgres.embedded.EmbeddedPostgres.builder()
                    .setServerConfig("max_connections", "200")
                    .setServerConfig("shared_buffers", "256MB")
                    .start();
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @org.springframework.test.context.DynamicPropertySource
    static void database(org.springframework.test.context.DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> PG.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "");
    }

    @org.junit.jupiter.api.AfterAll
    static void stopPostgres() throws java.io.IOException {
        PG.close();
    }

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    private static final int USERS = Integer.getInteger("load.users", 2000);
    private static final int CONCURRENCY = Integer.getInteger("load.concurrency", 200);
    private static final int REQUESTS = Integer.getInteger("load.requests", 20000);
    private static final int WS_PAIRS = Integer.getInteger("load.wsPairs", 250);
    private static final int WS_MESSAGES = Integer.getInteger("load.wsMessages", 20);
    private static final int WS_INTERVAL_MS = Integer.getInteger("load.wsIntervalMs", 50);
    private static final boolean SKIP_REST = Boolean.getBoolean("load.skipRest");
    private static final int HISTORY_PER_PAIR = 30;

    @LocalServerPort
    private int port;
    @Autowired
    private UserRepository users;
    @Autowired
    private UserConnectionRepository connections;
    @Autowired
    private MessageService messageService;
    @Autowired
    private JwtService jwtService;

    private final List<String> numbers = new ArrayList<>();
    private final Map<String, String> tokens = new ConcurrentHashMap<>();

    private static String phone(int i) {
        return "+91" + (9000000000L + i);
    }

    private static String last10(String phone) {
        return phone.substring(phone.length() - 10);
    }

    private void seed() {
        long t0 = System.nanoTime();
        List<User> batch = new ArrayList<>();
        for (int i = 0; i < USERS; i++) {
            String n = phone(i);
            numbers.add(n);
            batch.add(User.builder().number(n).name("User " + i).createdAt(LocalDateTime.now())
                    .updatedAt(LocalDateTime.now()).build());
        }
        users.saveAll(batch);
        // Each user is friends with the next one: user 2k and 2k+1 chat with each other.
        List<UserConnection> links = new ArrayList<>();
        for (int i = 0; i + 1 < USERS; i += 2) {
            links.add(UserConnection.builder().senderId(last10(phone(i))).receiverId(last10(phone(i + 1)))
                    .status(ConnectionStatus.ACCEPTED).createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
        }
        connections.saveAll(links);
        for (String n : numbers) {
            tokens.put(n, jwtService.generateAccessToken(n));
        }
        int pairsWithHistory = Math.min(USERS / 2, 300);
        for (int p = 0; p < pairsWithHistory; p++) {
            for (int m = 0; m < HISTORY_PER_PAIR; m++) {
                boolean fromA = m % 2 == 0;
                messageService.sendMessage(ChatMessageDto.builder()
                        .senderId(phone(2 * p + (fromA ? 0 : 1)))
                        .receiverId(phone(2 * p + (fromA ? 1 : 0)))
                        .text("ENC:v1:seed-" + m).messageType("text")
                        .clientMessageId(UUID.randomUUID().toString()).build());
            }
        }
        // Production indexes are built in the background at startup; wait for them, then refresh
        // the planner statistics as autovacuum would on a live database.
        for (int i = 0; i < 30; i++) {
            Integer pending = jdbc.queryForObject(
                    "SELECT count(*) FROM pg_stat_progress_create_index", Integer.class);
            if (pending == null || pending == 0) {
                break;
            }
            try {
                Thread.sleep(500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        jdbc.execute("ANALYZE");
        Integer indexes = jdbc.queryForObject(
                "SELECT count(*) FROM pg_indexes WHERE indexname LIKE 'idx_%'", Integer.class);
        System.out.printf(Locale.ROOT, "%nPostgreSQL %s, %d performance indexes present%n",
                jdbc.queryForObject("SHOW server_version", String.class), indexes);
        System.out.printf(Locale.ROOT, "%nSeeded %d users, %d friendships, %d messages in %.1f s%n",
                USERS, links.size(), pairsWithHistory * HISTORY_PER_PAIR, (System.nanoTime() - t0) / 1e9);
    }

    @Test
    void load() throws Exception {
        seed();
        if (!SKIP_REST) {
            restLoad();
        }
        realtimeLoad();
    }

    // ---------------------------------------------------------------- REST

    private record Call(String name, String method, String path, String body) {
    }

    private Call pick(int i, String me, String friend) {
        return switch (i % 8) {
            case 0, 1 -> new Call("GET  conversation list", "GET", "/messages/conversations/latest", null);
            case 2 -> new Call("GET  open chat (history)", "GET", "/messages/" + friend, null);
            case 3 -> new Call("POST send message", "POST", "/messages",
                    "{\"receiverId\":\"" + friend + "\",\"text\":\"ENC:v1:load\",\"messageType\":\"text\",\"clientMessageId\":\""
                            + UUID.randomUUID() + "\"}");
            case 4 -> new Call("GET  friends", "GET", "/connection/friends", null);
            case 5 -> new Call("GET  request count", "GET", "/connection/requests/count", null);
            case 6 -> new Call("GET  discover page", "GET", "/connection/discover/page?page=0&size=30", null);
            default -> new Call("GET  profile lookup", "GET", "/user/retrive/" + friend, null);
        };
    }

    private void restLoad() throws Exception {
        // Several clients: one JDK HttpClient funnels every request through a single selector
        // thread, which capped the test (the server's request threads were idle, not the bottleneck).
        HttpClient[] clients = new HttpClient[16];
        for (int c = 0; c < clients.length; c++) {
            clients[c] = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
                    .executor(Executors.newFixedThreadPool(4)).build();
        }
        HttpClient http = clients[0];
        Map<String, ConcurrentLinkedQueue<Long>> latencies = new ConcurrentHashMap<>();
        AtomicInteger errors = new AtomicInteger();
        Map<String, AtomicInteger> errorCodes = new ConcurrentHashMap<>();
        Semaphore inFlight = new Semaphore(CONCURRENCY);
        CountDownLatch done = new CountDownLatch(REQUESTS);

        // Warm-up (JIT, connection pools), not measured.
        for (int i = 0; i < 400; i++) {
            send(http, pick(i, numbers.get(0), numbers.get(1)), tokens.get(numbers.get(0)));
        }

        long start = System.nanoTime();
        try (Pool pool = new Pool()) {
            for (int i = 0; i < REQUESTS; i++) {
                int u = (i * 7919) % (USERS - (USERS % 2));
                String me = numbers.get(u);
                String friend = numbers.get(u % 2 == 0 ? u + 1 : u - 1);
                Call call = pick(i, me, friend);
                inFlight.acquire();
                pool.submit(() -> {
                    try {
                        long t = System.nanoTime();
                        int status = send(clients[Math.floorMod(me.hashCode(), clients.length)], call, tokens.get(me));
                        long took = System.nanoTime() - t;
                        latencies.computeIfAbsent(call.name(), k -> new ConcurrentLinkedQueue<>()).add(took);
                        if (status >= 400) {
                            errors.incrementAndGet();
                            errorCodes.computeIfAbsent(call.name() + " -> " + status, k -> new AtomicInteger()).incrementAndGet();
                        }
                    } catch (Exception e) {
                        errors.incrementAndGet();
                        errorCodes.computeIfAbsent(call.name() + " -> " + e.getClass().getSimpleName(),
                                k -> new AtomicInteger()).incrementAndGet();
                    } finally {
                        inFlight.release();
                        done.countDown();
                    }
                });
            }
            done.await(10, TimeUnit.MINUTES);
        }
        double seconds = (System.nanoTime() - start) / 1e9;

        System.out.printf(Locale.ROOT, "%n=== REST API: %d requests, %d concurrent users, %d registered users ===%n",
                REQUESTS, CONCURRENCY, USERS);
        System.out.printf(Locale.ROOT, "Throughput: %.0f requests/s   Errors: %d (%.2f%%)%n",
                REQUESTS / seconds, errors.get(), 100.0 * errors.get() / REQUESTS);
        System.out.printf(Locale.ROOT, "%-28s %7s %8s %8s %8s %8s%n", "endpoint", "count", "p50 ms", "p95 ms", "p99 ms", "max ms");
        List<Long> all = new ArrayList<>();
        for (Map.Entry<String, ConcurrentLinkedQueue<Long>> e : new TreeMap<>(latencies).entrySet()) {
            List<Long> l = new ArrayList<>(e.getValue());
            all.addAll(l);
            printRow(e.getKey(), l);
        }
        printRow("ALL", all);
        errorCodes.forEach((k, v) -> System.out.println("  error: " + k + " x" + v.get()));
    }

    private int send(HttpClient http, Call call, String token) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + call.path()))
                .timeout(Duration.ofSeconds(30))
                .header("Authorization", "Bearer " + token);
        if ("POST".equals(call.method())) {
            b.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(call.body()));
        } else {
            b.GET();
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    // ---------------------------------------------------------------- Real time

    private void realtimeLoad() throws Exception {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(4);
        scheduler.initialize();
        WebSocketStompClient stomp = new WebSocketStompClient(new StandardWebSocketClient());
        stomp.setMessageConverter(new MappingJackson2MessageConverter());
        stomp.setTaskScheduler(scheduler);
        stomp.setDefaultHeartbeat(new long[]{25_000, 25_000});
        stomp.setInboundMessageSizeLimit(256 * 1024);

        int sockets = WS_PAIRS * 2;
        Map<String, Long> sentAt = new ConcurrentHashMap<>();
        List<Long> delivery = Collections.synchronizedList(new ArrayList<>());
        int expected = WS_PAIRS * 2 * WS_MESSAGES;
        CountDownLatch received = new CountDownLatch(expected);
        List<StompSession> sessions = Collections.synchronizedList(new ArrayList<>());

        long connectStart = System.nanoTime();
        List<Long> connectTimes = Collections.synchronizedList(new ArrayList<>());
        try (Pool pool = new Pool()) {
            List<java.util.concurrent.Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < sockets; i++) {
                String me = numbers.get(i);
                futures.add(pool.submit(() -> {
                    long t = System.nanoTime();
                    StompHeaders connect = new StompHeaders();
                    connect.add("Authorization", "Bearer " + tokens.get(me));
                    StompSession s = stomp.connectAsync("ws://localhost:" + port + "/ws",
                            new WebSocketHttpHeaders(), connect, new StompSessionHandlerAdapter() { })
                            .get(30, TimeUnit.SECONDS);
                    s.subscribe("/user/queue/messages", new StompFrameHandler() {
                        @Override
                        public Type getPayloadType(StompHeaders headers) {
                            return ChatMessageDto.class;
                        }

                        @Override
                        public void handleFrame(StompHeaders headers, Object payload) {
                            ChatMessageDto msg = (ChatMessageDto) payload;
                            Long at = msg.getClientMessageId() == null ? null : sentAt.get(msg.getClientMessageId());
                            // Each message echoes to the sender too; count only the recipient's copy.
                            if (at != null && msg.getReceiverId() != null && last10(me).equals(last10(msg.getReceiverId()))) {
                                delivery.add(System.nanoTime() - at);
                                received.countDown();
                            }
                        }
                    });
                    sessionUsers.put(s, me);
                    sessions.add(s);
                    connectTimes.add(System.nanoTime() - t);
                    return null;
                }));
            }
            for (java.util.concurrent.Future<?> f : futures) {
                f.get(60, TimeUnit.SECONDS);
            }
        }
        double connectSeconds = (System.nanoTime() - connectStart) / 1e9;
        Thread.sleep(1000); // let every SUBSCRIBE register

        // Each user sends through their own session to their friend.
        List<StompSession> ordered = new ArrayList<>(sessions);

        long sendStart = System.nanoTime();
        try (Pool pool = new Pool()) {
            for (int i = 0; i < sockets; i++) {
                int idx = i;
                pool.submit(() -> {
                    StompSession s = ordered.get(idx);
                    String me = userOf(s);
                    int u = numbers.indexOf(me);
                    String friend = numbers.get(u % 2 == 0 ? u + 1 : u - 1);
                    for (int m = 0; m < WS_MESSAGES; m++) {
                        String id = UUID.randomUUID().toString();
                        sentAt.put(id, System.nanoTime());
                        s.send("/app/chat.send", ChatMessageDto.builder().receiverId(friend)
                                .text("ENC:v1:rt-" + m).messageType("text").clientMessageId(id).build());
                        try {
                            Thread.sleep(WS_INTERVAL_MS); // default 50 ms: about 20 messages a second per user
                        } catch (InterruptedException e) {
                            Thread.currentThread().interrupt();
                            return;
                        }
                    }
                });
            }
        }
        boolean all = received.await(120, TimeUnit.SECONDS);
        double sendSeconds = (System.nanoTime() - sendStart) / 1e9;

        System.out.printf(Locale.ROOT, "%n=== Real time: %d users online over WebSocket, each sending %d messages, one every %d ms ===%n",
                sockets, WS_MESSAGES, WS_INTERVAL_MS);
        System.out.printf(Locale.ROOT, "Connect: %d sockets in %.1f s%n", sockets, connectSeconds);
        printRow("socket connect", new ArrayList<>(connectTimes));
        System.out.printf(Locale.ROOT, "Delivered %d / %d messages to the other user (%s), %.0f messages/s%n",
                delivery.size(), expected, all ? "all" : "MISSING SOME", delivery.size() / sendSeconds);
        printRow("send -> other user's screen", new ArrayList<>(delivery));

        for (StompSession s : sessions) {
            try {
                s.disconnect();
            } catch (Exception ignored) {
                // closing
            }
        }
        scheduler.shutdown();
    }

    private final Map<StompSession, String> sessionUsers = new ConcurrentHashMap<>();

    private String userOf(StompSession s) {
        return sessionUsers.get(s);
    }

    private static void printRow(String name, List<Long> nanos) {
        if (nanos.isEmpty()) {
            System.out.printf(Locale.ROOT, "%-28s %7d%n", name, 0);
            return;
        }
        Collections.sort(nanos);
        System.out.printf(Locale.ROOT, "%-28s %7d %8.1f %8.1f %8.1f %8.1f%n", name, nanos.size(),
                pct(nanos, 50), pct(nanos, 95), pct(nanos, 99), nanos.get(nanos.size() - 1) / 1e6);
    }

    private static double pct(List<Long> sorted, int p) {
        int i = (int) Math.ceil(p / 100.0 * sorted.size()) - 1;
        return sorted.get(Math.max(0, Math.min(i, sorted.size() - 1))) / 1e6;
    }

    /** A thread pool that waits for its tasks when closed (Java 17 has no closeable executors). */
    private static final class Pool implements AutoCloseable {
        private final ExecutorService executor = Executors.newCachedThreadPool();

        java.util.concurrent.Future<?> submit(java.util.concurrent.Callable<?> task) {
            return executor.submit(task);
        }

        java.util.concurrent.Future<?> submit(Runnable task) {
            return executor.submit(task);
        }

        @Override
        public void close() throws InterruptedException {
            executor.shutdown();
            executor.awaitTermination(10, TimeUnit.MINUTES);
        }
    }
}

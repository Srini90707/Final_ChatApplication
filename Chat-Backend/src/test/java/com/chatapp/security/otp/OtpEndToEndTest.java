package com.chatapp.security.otp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The whole sign-in over real HTTP: the full application on an in-memory database, with a local
 * stub in place of 2Factor (which answers "OTP Matched" only for 246810).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:e2e;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
        "spring.flyway.enabled=false",
        "app.db.index-bootstrap.enabled=false",
        "app.otp.two-factor.api-key=stub-key",
        "app.jwt.secret=dGVzdC1zZWNyZXQtdGhhdC1pcy1hdC1sZWFzdC0yNTYtYml0cy1sb25nLWZvci1obWFjLXNoYQ==",
        "spring.ai.openai.api-key=test"
})
class OtpEndToEndTest {

    private static final String PHONE = "+919812345678";
    private static final List<String> STUB_PATHS = new CopyOnWriteArrayList<>();
    private static final HttpServer STUB = startStub();

    private static HttpServer startStub() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            s.createContext("/", ex -> {
                String path = ex.getRequestURI().getRawPath();
                STUB_PATHS.add(path);
                String body;
                int status = 200;
                if (path.endsWith("/AUTOGEN")) {
                    body = "{\"Status\":\"Success\",\"Details\":\"e2e-session-0001\"}";
                } else if (path.endsWith("/VERIFY/e2e-session-0001/246810")) {
                    body = "{\"Status\":\"Success\",\"Details\":\"OTP Matched\"}";
                } else {
                    status = 400;
                    body = "{\"Status\":\"Error\",\"Details\":\"OTP Mismatch\"}";
                }
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                ex.sendResponseHeaders(status, bytes.length);
                try (OutputStream os = ex.getResponseBody()) {
                    os.write(bytes);
                }
            });
            s.start();
            return s;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void stubUrl(DynamicPropertyRegistry registry) {
        registry.add("app.otp.two-factor.base-url",
                () -> "http://127.0.0.1:" + STUB.getAddress().getPort() + "/API/V1");
    }

    @AfterAll
    static void stopStub() {
        STUB.stop(0);
    }

    @LocalServerPort
    private int port;
    @Autowired
    private ObjectMapper json;
    private final HttpClient http = HttpClient.newHttpClient();

    private record Reply(int status, JsonNode body) { }

    private Reply post(String path, String body) throws Exception {
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(body)).build(),
                HttpResponse.BodyHandlers.ofString());
        return new Reply(res.statusCode(), res.body().isBlank() ? json.createObjectNode() : json.readTree(res.body()));
    }

    @Test
    void fullSignInFlow() throws Exception {
        // The old local-generation endpoint is gone.
        assertTrue(post("/otp/generate/" + PHONE, "").status() >= 400);

        // No tokens without a verified number.
        Reply noProof = post("/user/register", "{\"number\":\"" + PHONE + "\",\"name\":\"Asha\"}");
        assertEquals(401, noProof.status());
        assertEquals("VERIFICATION_REQUIRED", noProof.body().path("code").asText());

        // Send: 2Factor gets the 10-digit number; the answer carries no code.
        Reply sent = post("/otp/send", "{\"number\":\"" + PHONE + "\"}");
        assertEquals(200, sent.status());
        assertTrue(sent.body().path("success").asBoolean());
        assertFalse(sent.body().has("otp"));
        assertEquals(45, sent.body().path("cooldownSeconds").asInt());
        assertTrue(STUB_PATHS.contains("/API/V1/stub-key/SMS/9812345678/AUTOGEN"));

        // Immediate resend is refused with a wait time.
        Reply again = post("/otp/send", "{\"number\":\"" + PHONE + "\"}");
        assertEquals(429, again.status());
        assertEquals("RESEND_COOLDOWN", again.body().path("code").asText());
        assertTrue(again.body().path("retryAfterSeconds").asInt() > 0);

        // Wrong code counts down.
        Reply wrong = post("/otp/verify", "{\"number\":\"" + PHONE + "\",\"otp\":\"111111\"}");
        assertEquals(400, wrong.status());
        assertEquals("INVALID_OTP", wrong.body().path("code").asText());
        assertEquals(4, wrong.body().path("attemptsRemaining").asInt());

        // Right code: a verification token, new user.
        Reply ok = post("/otp/verify", "{\"number\":\"" + PHONE + "\",\"otp\":\"246810\"}");
        assertEquals(200, ok.status());
        assertTrue(ok.body().path("verified").asBoolean());
        assertFalse(ok.body().path("userExists").asBoolean());
        String token = ok.body().path("verificationToken").asText();
        assertFalse(token.isBlank());

        // A token for this number does not work for another number.
        Reply otherNumber = post("/user/register",
                "{\"number\":\"+919812345679\",\"name\":\"Mallory\",\"verificationToken\":\"" + token + "\"}");
        assertEquals(401, otherNumber.status());

        // Register with it: JWTs come back, the token is not echoed.
        Reply reg = post("/user/register",
                "{\"number\":\"" + PHONE + "\",\"name\":\"Asha\",\"verificationToken\":\"" + token + "\"}");
        assertEquals(201, reg.status(), reg.body().toString());
        assertFalse(reg.body().path("accessToken").asText().isBlank());
        assertFalse(reg.body().path("refreshToken").asText().isBlank());
        assertFalse(reg.body().toString().contains(token));

        // Single use: the same token cannot sign in again.
        Reply replay = post("/user/login", "{\"number\":\"" + PHONE + "\",\"verificationToken\":\"" + token + "\"}");
        assertEquals(401, replay.status());
        Reply bare = post("/user/login", "{\"number\":\"" + PHONE + "\"}");
        assertEquals(401, bare.status());
    }
}

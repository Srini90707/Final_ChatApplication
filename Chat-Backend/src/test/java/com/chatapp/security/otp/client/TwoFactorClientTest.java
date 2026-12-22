package com.chatapp.security.otp.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The 2Factor client against a local stub speaking 2Factor's wire format (as observed from the
 * live API): request paths, success parsing, and error mapping.
 */
class TwoFactorClientTest {

    private static final String KEY = "test-key-0000";

    private HttpServer server;
    private final List<String> paths = new ArrayList<>();
    /** path -> {status, body} */
    private final Map<String, Object[]> answers = new ConcurrentHashMap<>();

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getRawPath();
            paths.add(exchange.getRequestMethod() + " " + path);
            Object[] answer = answers.getOrDefault(path,
                    new Object[]{400, "{\"Status\":\"Error\",\"Details\":\"Invalid API Key - No Account Exists\"}"});
            byte[] bytes = ((String) answer[1]).getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders((Integer) answer[0], bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private TwoFactorClient client(String key, String template) {
        String base = "http://127.0.0.1:" + server.getAddress().getPort() + "/API/V1";
        return new TwoFactorClient(new ObjectMapper(), base, key, template, 2000, 2000);
    }

    @Test
    void sendUsesAutogenAndReturnsTheSessionId() {
        answers.put("/API/V1/" + KEY + "/SMS/9876543210/AUTOGEN",
                new Object[]{200, "{\"Status\":\"Success\",\"Details\":\"8f2b6c1e-1111-2222-3333-444455556666\"}"});

        assertEquals("8f2b6c1e-1111-2222-3333-444455556666", client(KEY, "").sendOtp("9876543210"));
        assertEquals(List.of("GET /API/V1/" + KEY + "/SMS/9876543210/AUTOGEN"), paths);
    }

    @Test
    void sendAppendsTheTemplateWhenConfigured() {
        answers.put("/API/V1/" + KEY + "/SMS/9876543210/AUTOGEN/Chat%20OTP",
                new Object[]{200, "{\"Status\":\"Success\",\"Details\":\"8f2b6c1e-1111-2222-3333-444455556666\"}"});

        client(KEY, "Chat OTP").sendOtp("9876543210");
        assertEquals(List.of("GET /API/V1/" + KEY + "/SMS/9876543210/AUTOGEN/Chat%20OTP"), paths);
    }

    @Test
    void invalidNumberIsFlagged() {
        answers.put("/API/V1/" + KEY + "/SMS/12345/AUTOGEN",
                new Object[]{400, "{\"Status\":\"Error\",\"Details\":\"Invalid Phone Number - Length Mismatch(Expected: 10)\"}"});

        TwoFactorClient.ProviderException e = assertThrows(TwoFactorClient.ProviderException.class,
                () -> client(KEY, "").sendOtp("12345"));
        assertTrue(e.isInvalidPhone());
    }

    @Test
    void badKeyIsAProviderErrorNotAnInvalidNumber() {
        TwoFactorClient.ProviderException e = assertThrows(TwoFactorClient.ProviderException.class,
                () -> client(KEY, "").sendOtp("9876543210"));
        assertFalse(e.isInvalidPhone());
    }

    @Test
    void verifyMapsMatchedMismatchAndExpired() {
        String base = "/API/V1/" + KEY + "/SMS/VERIFY/abcd-1234-efgh/";
        answers.put(base + "111111", new Object[]{200, "{\"Status\":\"Success\",\"Details\":\"OTP Matched\"}"});
        answers.put(base + "222222", new Object[]{400, "{\"Status\":\"Error\",\"Details\":\"OTP Mismatch\"}"});
        answers.put(base + "333333", new Object[]{400, "{\"Status\":\"Error\",\"Details\":\"OTP Expired\"}"});
        answers.put(base + "444444", new Object[]{400,
                "{\"Status\":\"Error\",\"Details\":\"Invalid API / SessionId Combination - No Entry Exists\"}"});

        TwoFactorClient c = client(KEY, "");
        assertEquals(TwoFactorClient.VerifyResult.MATCHED, c.verifyOtp("abcd-1234-efgh", "111111"));
        assertEquals(TwoFactorClient.VerifyResult.MISMATCH, c.verifyOtp("abcd-1234-efgh", "222222"));
        assertEquals(TwoFactorClient.VerifyResult.EXPIRED, c.verifyOtp("abcd-1234-efgh", "333333"));
        assertEquals(TwoFactorClient.VerifyResult.EXPIRED, c.verifyOtp("abcd-1234-efgh", "444444"));
    }

    @Test
    void unreadableAnswerIsAProviderError() {
        answers.put("/API/V1/" + KEY + "/SMS/9876543210/AUTOGEN", new Object[]{502, "<html>Bad Gateway</html>"});
        assertThrows(TwoFactorClient.ProviderException.class, () -> client(KEY, "").sendOtp("9876543210"));
    }

    @Test
    void withoutAKeyNothingIsCalled() {
        TwoFactorClient c = client("", "");
        assertFalse(c.isConfigured());
        assertThrows(TwoFactorClient.ProviderException.class, () -> c.sendOtp("9876543210"));
        assertTrue(paths.isEmpty());
    }
}

package com.chatapp.security.otp.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.regex.Pattern;

/**
 * Client for the 2Factor.in SMS OTP API. 2Factor generates the code, sends the SMS and checks
 * the code, so the code never exists on this server.
 *
 * <ul>
 *   <li>Send: {@code GET {base}/{apiKey}/SMS/{phone}/AUTOGEN[/{template}]} answers
 *       {@code {"Status":"Success","Details":"<session id>"}}.</li>
 *   <li>Verify: {@code GET {base}/{apiKey}/SMS/VERIFY/{sessionId}/{otp}} answers
 *       {@code {"Status":"Success","Details":"OTP Matched"}}, or {@code "Status":"Error"} with
 *       HTTP 400 and a reason such as "OTP Mismatch" or "OTP Expired".</li>
 * </ul>
 *
 * The API key is a path segment, so request URLs are never logged and exception messages from
 * the HTTP stack are not logged either.
 */
@Slf4j
@Component
public class TwoFactorClient {

    /** Outcome of a verification that 2Factor answered. */
    public enum VerifyResult { MATCHED, MISMATCH, EXPIRED }

    /** 2Factor could not be reached or answered something unusable. Safe to show: no secrets. */
    public static class ProviderException extends RuntimeException {
        private final boolean invalidPhone;

        public ProviderException(String message, boolean invalidPhone) {
            super(message);
            this.invalidPhone = invalidPhone;
        }

        public boolean isInvalidPhone() {
            return invalidPhone;
        }
    }

    private static final Pattern SAFE_SESSION_ID = Pattern.compile("[A-Za-z0-9-]{8,100}");

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String baseUrl;
    private final String apiKey;
    private final String template;
    private final Duration requestTimeout;

    public TwoFactorClient(
            ObjectMapper objectMapper,
            @Value("${app.otp.two-factor.base-url:https://2factor.in/API/V1}") String baseUrl,
            @Value("${app.otp.two-factor.api-key:}") String apiKey,
            @Value("${app.otp.two-factor.template:}") String template,
            @Value("${app.otp.two-factor.connect-timeout-ms:5000}") long connectTimeoutMs,
            @Value("${app.otp.two-factor.request-timeout-ms:10000}") long requestTimeoutMs) {
        this.objectMapper = objectMapper;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.template = template == null ? "" : template.trim();
        this.requestTimeout = Duration.ofMillis(requestTimeoutMs);
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(connectTimeoutMs))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        if (this.apiKey.isEmpty()) {
            log.warn("TWO_FACTOR_API_KEY is not set: OTP sign-in is disabled until it is configured");
        }
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    /**
     * Asks 2Factor to generate a code and send it by SMS.
     *
     * @param nationalNumber the 10-digit Indian mobile number (2Factor rejects other lengths)
     * @return the 2Factor session id that identifies this code at verification
     */
    public String sendOtp(String nationalNumber) {
        String path = "/SMS/" + segment(nationalNumber) + "/AUTOGEN"
                + (template.isEmpty() ? "" : "/" + segment(template));
        JsonNode body = call(path);
        String details = text(body, "Details");
        if (isSuccess(body) && SAFE_SESSION_ID.matcher(details).matches()) {
            return details;
        }
        boolean invalidPhone = details.toLowerCase().contains("phone number");
        log.warn("2Factor send rejected: {}", details);
        throw new ProviderException(details.isEmpty() ? "SMS provider rejected the request" : details, invalidPhone);
    }

    /** Checks a code against the session 2Factor returned when it was sent. */
    public VerifyResult verifyOtp(String sessionId, String otp) {
        JsonNode body = call("/SMS/VERIFY/" + segment(sessionId) + "/" + segment(otp));
        String details = text(body, "Details").toLowerCase();
        if (isSuccess(body) && details.contains("matched")) {
            return VerifyResult.MATCHED;
        }
        if (details.contains("mismatch")) {
            return VerifyResult.MISMATCH;
        }
        // "OTP Expired", or the session no longer exists at 2Factor ("No Entry Exists").
        if (details.contains("expired") || details.contains("no entry")) {
            return VerifyResult.EXPIRED;
        }
        log.warn("2Factor verify returned an unexpected answer: {}", text(body, "Details"));
        throw new ProviderException("SMS provider returned an unexpected answer", false);
    }

    private JsonNode call(String pathAfterKey) {
        if (!isConfigured()) {
            throw new ProviderException("SMS provider is not configured", false);
        }
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/" + segment(apiKey) + pathAfterKey))
                .timeout(requestTimeout)
                .header("Accept", "application/json")
                .GET()
                .build();
        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException("SMS provider call was interrupted", false);
        } catch (IOException e) {
            // Only the type: some HTTP stack messages can include the request URI, which holds the key.
            log.warn("2Factor call failed: {}", e.getClass().getSimpleName());
            throw new ProviderException("SMS provider is unreachable", false);
        }
        try {
            JsonNode body = objectMapper.readTree(response.body());
            if (body == null || !body.isObject()) {
                throw new IOException("not a JSON object");
            }
            return body;
        } catch (IOException e) {
            log.warn("2Factor answered HTTP {} with an unreadable body", response.statusCode());
            throw new ProviderException("SMS provider returned an unreadable answer", false);
        }
    }

    private static boolean isSuccess(JsonNode body) {
        return "success".equalsIgnoreCase(text(body, "Status"));
    }

    private static String text(JsonNode body, String field) {
        JsonNode node = body.get(field);
        return node == null || node.isNull() ? "" : node.asText("").trim();
    }

    private static String segment(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}

package com.chatapp.security.otp.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Per-client-IP budget for OTP sends and checks (fixed one-hour windows). The per-number limits
 * in {@link OtpSessionStore} stop one number being flooded; this stops a single client from
 * running SMS bills up across many numbers ("SMS pumping") or guessing across many numbers.
 *
 * In memory, so each instance keeps its own count: with several instances the effective budget is
 * the per-instance budget times the instance count. Move it to Redis when scaling out.
 */
@Component
public class OtpIpRateLimiter {

    private static final long WINDOW_SECONDS = 3600;

    private record Window(long startEpochSecond, int sends, int verifies) {
    }

    private final ConcurrentMap<String, Window> windows = new ConcurrentHashMap<>();
    private final int maxSendsPerHour;
    private final int maxVerifiesPerHour;

    public OtpIpRateLimiter(
            @Value("${app.otp.ip-max-sends-per-hour:20}") int maxSendsPerHour,
            @Value("${app.otp.ip-max-verifies-per-hour:60}") int maxVerifiesPerHour) {
        this.maxSendsPerHour = maxSendsPerHour;
        this.maxVerifiesPerHour = maxVerifiesPerHour;
    }

    /** @return seconds to wait when over budget, 0 when the send is allowed (and counted) */
    public long tryAcquireSend(String ip) {
        return tryAcquire(ip, true);
    }

    /** @return seconds to wait when over budget, 0 when the check is allowed (and counted) */
    public long tryAcquireVerify(String ip) {
        return tryAcquire(ip, false);
    }

    private long tryAcquire(String ip, boolean send) {
        if (ip == null || ip.isBlank()) {
            return 0;
        }
        long now = Instant.now().getEpochSecond();
        long[] retryAfter = {0};
        windows.compute(ip, (key, w) -> {
            if (w == null || now - w.startEpochSecond() >= WINDOW_SECONDS) {
                w = new Window(now, 0, 0);
            }
            int used = send ? w.sends() : w.verifies();
            int limit = send ? maxSendsPerHour : maxVerifiesPerHour;
            if (used >= limit) {
                retryAfter[0] = Math.max(1, WINDOW_SECONDS - (now - w.startEpochSecond()));
                return w;
            }
            return send ? new Window(w.startEpochSecond(), w.sends() + 1, w.verifies())
                    : new Window(w.startEpochSecond(), w.sends(), w.verifies() + 1);
        });
        return retryAfter[0];
    }

    @Scheduled(fixedDelay = 600_000, initialDelay = 600_000)
    public void evictExpired() {
        long now = Instant.now().getEpochSecond();
        windows.entrySet().removeIf(e -> now - e.getValue().startEpochSecond() >= WINDOW_SECONDS);
    }
}

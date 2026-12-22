package com.chatapp.admin.security;

import java.time.Clock;
import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Counts events per key (an email, an IP) in a fixed window and blocks the key once it reaches the
 * limit until the window ends. Used for failed admin logins and password-reset requests.
 *
 * In memory: each server instance counts on its own, and a restart clears the counts. Fine for one
 * instance; move it to Redis when running several.
 */
public class AttemptLimiter {

    private record Window(long startMillis, int count) {
    }

    private final ConcurrentMap<String, Window> windows = new ConcurrentHashMap<>();
    private final int maxAttempts;
    private final long windowMillis;
    private final Clock clock;

    public AttemptLimiter(int maxAttempts, Duration window, Clock clock) {
        this.maxAttempts = maxAttempts;
        this.windowMillis = window.toMillis();
        this.clock = clock;
    }

    /** Seconds the key must wait, or 0 when it may try now. Does not count anything. */
    public long retryAfterSeconds(String key) {
        if (key == null) {
            return 0;
        }
        Window w = windows.get(key);
        long now = clock.millis();
        if (w == null || now - w.startMillis() >= windowMillis || w.count() < maxAttempts) {
            return 0;
        }
        return Math.max(1, (w.startMillis() + windowMillis - now + 999) / 1000);
    }

    /** Counts one event (a failure, a request) for the key. */
    public void record(String key) {
        if (key == null) {
            return;
        }
        long now = clock.millis();
        windows.compute(key, (k, w) -> (w == null || now - w.startMillis() >= windowMillis)
                ? new Window(now, 1)
                : new Window(w.startMillis(), w.count() + 1));
    }

    /** Counts the event only when the key is under its limit; false when it is blocked. */
    public boolean tryAcquire(String key) {
        if (key == null) {
            return true;
        }
        long now = clock.millis();
        boolean[] allowed = {false};
        windows.compute(key, (k, w) -> {
            if (w == null || now - w.startMillis() >= windowMillis) {
                allowed[0] = true;
                return new Window(now, 1);
            }
            if (w.count() >= maxAttempts) {
                return w;
            }
            allowed[0] = true;
            return new Window(w.startMillis(), w.count() + 1);
        });
        return allowed[0];
    }

    public void reset(String key) {
        if (key != null) {
            windows.remove(key);
        }
    }

    /** Drops finished windows; call periodically. */
    public void evictExpired() {
        long now = clock.millis();
        windows.entrySet().removeIf(e -> now - e.getValue().startMillis() >= windowMillis);
    }
}

package com.chatapp.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.regex.Pattern;

/**
 * Logs every HTTP request that takes longer than {@code app.perf.slow-request-ms} (default 1000 ms)
 * as a WARN line with its method, path, status and time, so slow endpoints show up in the production
 * log (which runs at WARN) while real users test the app. Runs first, so the time includes
 * authentication. WebSocket handshakes and SockJS streams are skipped: they are long-lived by design.
 * Phone numbers in paths are masked, so the log does not collect who talks to whom.
 */
@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class SlowRequestLogFilter extends OncePerRequestFilter {

    /** Runs of 6 or more digits (phone numbers, with or without "+"), replaced by "*". */
    private static final Pattern NUMBERS = Pattern.compile("\\+?\\d{6,}");

    private final long thresholdMs;

    public SlowRequestLogFilter(@Value("${app.perf.slow-request-ms:1000}") long thresholdMs) {
        this.thresholdMs = thresholdMs;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return thresholdMs <= 0 || path == null || path.startsWith("/ws");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long start = System.nanoTime();
        try {
            chain.doFilter(request, response);
        } finally {
            long tookMs = (System.nanoTime() - start) / 1_000_000;
            if (tookMs >= thresholdMs) {
                log.warn("Slow request: {} {} -> {} in {} ms", request.getMethod(),
                        maskNumbers(request.getRequestURI()), response.getStatus(), tookMs);
            }
        }
    }

    static String maskNumbers(String path) {
        return path == null ? "" : NUMBERS.matcher(path).replaceAll("*");
    }
}

package com.chatapp.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Drops the {@code otps} table of the old, locally generated OTP flow. It held plaintext codes
 * keyed by phone number and nothing reads it since OTPs moved to 2Factor (state now lives in
 * {@code otp_sessions}). Idempotent; disable with {@code app.db.drop-legacy-otp-table=false}.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class LegacyOtpTableCleanup {

    private final JdbcTemplate jdbcTemplate;

    @Value("${app.db.drop-legacy-otp-table:true}")
    private boolean enabled;

    @EventListener(ApplicationReadyEvent.class)
    public void dropLegacyOtpTable() {
        if (!enabled) {
            return;
        }
        try {
            jdbcTemplate.execute("DROP TABLE IF EXISTS otps");
        } catch (Exception e) {
            log.warn("Could not drop legacy otps table: {}", e.getMessage());
        }
    }
}

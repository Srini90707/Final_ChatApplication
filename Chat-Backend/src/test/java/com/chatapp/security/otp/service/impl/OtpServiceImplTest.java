package com.chatapp.security.otp.service.impl;

import com.chatapp.security.otp.client.TwoFactorClient;
import com.chatapp.security.otp.dto.OtpSendResponse;
import com.chatapp.security.otp.dto.OtpVerifyResponse;
import com.chatapp.security.otp.exception.OtpException;
import com.chatapp.security.otp.exception.OtpException.Code;
import com.chatapp.security.otp.service.OtpIpRateLimiter;
import com.chatapp.security.otp.service.OtpSessionStore;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The OTP flow against the real store on an in-memory SQL database (H2, PostgreSQL mode) with a
 * fake 2Factor and a controllable clock: limits, single use, expiry, and that the code itself is
 * never part of any answer.
 */
class OtpServiceImplTest {

    private static final String PHONE = "+919876543210";
    private static final String NATIONAL = "9876543210";
    private static final String IP = "203.0.113.7";

    /** A clock tests can move forward. */
    private static final class TestClock extends Clock {
        private Instant now = Instant.parse("2026-12-22T10:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private TwoFactorClient twoFactor;
    private UserRepository users;
    private OtpSessionStore store;
    private TestClock clock;
    private OtpServiceImpl service;

    @BeforeEach
    void setUp() {
        DriverManagerDataSource ds = new DriverManagerDataSource(
                "jdbc:h2:mem:otp" + UUID.randomUUID() + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
                "sa", "");
        store = new OtpSessionStore(new JdbcTemplate(ds));
        twoFactor = mock(TwoFactorClient.class);
        users = mock(UserRepository.class);
        when(twoFactor.isConfigured()).thenReturn(true);
        when(twoFactor.sendOtp(NATIONAL)).thenReturn("session-0001");
        when(users.findByPhoneNormalized(anyString())).thenReturn(Optional.empty());
        clock = new TestClock();
        service = newService(new OtpIpRateLimiter(1000, 1000));
    }

    private OtpServiceImpl newService(OtpIpRateLimiter limiter) {
        // 5 min codes, 10 min tokens, 5 guesses, 45 s cooldown, 5 sends an hour.
        return new OtpServiceImpl(twoFactor, store, limiter, users, clock, 5, 10, 5, 45, 5);
    }

    private static OtpException otpError(Code expected, Executable call) {
        OtpException e = assertThrows(OtpException.class, call);
        assertEquals(expected, e.getCode());
        return e;
    }

    @Test
    void sendGoesTo2FactorWithTheTenDigitNumberAndNeverReturnsTheCode() {
        OtpSendResponse res = service.sendOtp("+91 98765-43210", IP);

        verify(twoFactor).sendOtp(NATIONAL);
        assertTrue(res.isSuccess());
        assertEquals(PHONE, res.getNumber());
        assertEquals(45, res.getCooldownSeconds());
        assertEquals(300, res.getExpiresInSeconds());
        assertEquals("session-0001", store.find(PHONE).orElseThrow().sessionId());
    }

    @Test
    void rejectsNumbersThatAreNotIndianMobiles() {
        otpError(Code.INVALID_PHONE, () -> service.sendOtp("12345", IP));
        otpError(Code.INVALID_PHONE, () -> service.sendOtp("+915876543210", IP));
        otpError(Code.INVALID_PHONE, () -> service.sendOtp(null, IP));
        verify(twoFactor, never()).sendOtp(anyString());
    }

    @Test
    void resendIsBlockedDuringCooldownAndAllowedAfterIt() {
        service.sendOtp(PHONE, IP);

        clock.advance(Duration.ofSeconds(10));
        OtpException e = otpError(Code.RESEND_COOLDOWN, () -> service.sendOtp(PHONE, IP));
        assertEquals(35, e.getRetryAfterSeconds());

        clock.advance(Duration.ofSeconds(35));
        assertDoesNotThrow(() -> service.sendOtp(PHONE, IP));
        verify(twoFactor, times(2)).sendOtp(NATIONAL);
    }

    @Test
    void hourlySendBudgetPerNumber() {
        for (int i = 0; i < 5; i++) {
            service.sendOtp(PHONE, IP);
            clock.advance(Duration.ofSeconds(46));
        }
        otpError(Code.SEND_LIMIT_REACHED, () -> service.sendOtp(PHONE, IP));

        clock.advance(Duration.ofHours(1));
        assertDoesNotThrow(() -> service.sendOtp(PHONE, IP));
    }

    @Test
    void failedProviderSendDoesNotStartTheCooldown() {
        when(twoFactor.sendOtp(NATIONAL))
                .thenThrow(new TwoFactorClient.ProviderException("down", false))
                .thenReturn("session-0002");

        otpError(Code.PROVIDER_UNAVAILABLE, () -> service.sendOtp(PHONE, IP));
        assertDoesNotThrow(() -> service.sendOtp(PHONE, IP));
        assertEquals("session-0002", store.find(PHONE).orElseThrow().sessionId());
    }

    @Test
    void providerRejectingTheNumberIsReportedAsInvalidPhone() {
        when(twoFactor.sendOtp(NATIONAL)).thenThrow(new TwoFactorClient.ProviderException("Invalid Phone Number", true));
        otpError(Code.INVALID_PHONE, () -> service.sendOtp(PHONE, IP));
    }

    @Test
    void notConfiguredFailsClosed() {
        when(twoFactor.isConfigured()).thenReturn(false);
        otpError(Code.NOT_CONFIGURED, () -> service.sendOtp(PHONE, IP));
        verify(twoFactor, never()).sendOtp(anyString());
    }

    @Test
    void correctCodeIssuesASingleUseTokenBoundToTheNumber() {
        service.sendOtp(PHONE, IP);
        when(twoFactor.verifyOtp("session-0001", "123456")).thenReturn(TwoFactorClient.VerifyResult.MATCHED);
        when(users.findByPhoneNormalized(PHONE)).thenReturn(Optional.of(new User()));

        OtpVerifyResponse res = service.verifyOtp(PHONE, "123456", IP);
        assertTrue(res.isVerified());
        assertTrue(res.isUserExists());
        assertEquals(600, res.getExpiresInSeconds());
        String token = res.getVerificationToken();
        assertNotNull(token);
        assertTrue(token.length() >= 40);

        // Another number cannot use it, the right number can use it exactly once.
        otpError(Code.VERIFICATION_REQUIRED, () -> service.consumeVerification("+919876543211", token));
        assertDoesNotThrow(() -> service.consumeVerification(PHONE, token));
        otpError(Code.VERIFICATION_REQUIRED, () -> service.consumeVerification(PHONE, token));

        // The code was used up too: it cannot mint a second token.
        otpError(Code.OTP_EXPIRED, () -> service.verifyOtp(PHONE, "123456", IP));
    }

    @Test
    void missingWrongOrExpiredTokenIsRejected() {
        otpError(Code.VERIFICATION_REQUIRED, () -> service.consumeVerification(PHONE, null));
        otpError(Code.VERIFICATION_REQUIRED, () -> service.consumeVerification(PHONE, "forged"));

        service.sendOtp(PHONE, IP);
        when(twoFactor.verifyOtp("session-0001", "123456")).thenReturn(TwoFactorClient.VerifyResult.MATCHED);
        String token = service.verifyOtp(PHONE, "123456", IP).getVerificationToken();

        clock.advance(Duration.ofMinutes(11));
        otpError(Code.VERIFICATION_REQUIRED, () -> service.consumeVerification(PHONE, token));
    }

    @Test
    void wrongCodesCountDownThenBurnTheCode() {
        service.sendOtp(PHONE, IP);
        when(twoFactor.verifyOtp("session-0001", "000000")).thenReturn(TwoFactorClient.VerifyResult.MISMATCH);

        for (int left = 4; left >= 1; left--) {
            OtpException e = otpError(Code.INVALID_OTP, () -> service.verifyOtp(PHONE, "000000", IP));
            assertEquals(left, e.getAttemptsRemaining());
        }
        otpError(Code.TOO_MANY_ATTEMPTS, () -> service.verifyOtp(PHONE, "000000", IP));

        // Even the right code is refused now, without asking 2Factor.
        otpError(Code.OTP_EXPIRED, () -> service.verifyOtp(PHONE, "123456", IP));
        verify(twoFactor, never()).verifyOtp("session-0001", "123456");
    }

    @Test
    void expiredCodeIsRefusedWithoutCalling2Factor() {
        service.sendOtp(PHONE, IP);
        clock.advance(Duration.ofMinutes(6));

        otpError(Code.OTP_EXPIRED, () -> service.verifyOtp(PHONE, "123456", IP));
        verify(twoFactor, never()).verifyOtp(anyString(), anyString());
    }

    @Test
    void codeExpiredAt2FactorEndsTheSession() {
        service.sendOtp(PHONE, IP);
        when(twoFactor.verifyOtp("session-0001", "123456")).thenReturn(TwoFactorClient.VerifyResult.EXPIRED);

        otpError(Code.OTP_EXPIRED, () -> service.verifyOtp(PHONE, "123456", IP));
        assertEquals(null, store.find(PHONE).orElseThrow().sessionId());
    }

    @Test
    void malformedCodeUsesNoAttempt() {
        service.sendOtp(PHONE, IP);
        otpError(Code.INVALID_OTP, () -> service.verifyOtp(PHONE, "12ab", IP));
        otpError(Code.INVALID_OTP, () -> service.verifyOtp(PHONE, "", IP));
        assertEquals(0, store.find(PHONE).orElseThrow().attempts());
        verify(twoFactor, never()).verifyOtp(anyString(), anyString());
    }

    @Test
    void providerFailureDuringVerifyRefundsTheAttempt() {
        service.sendOtp(PHONE, IP);
        when(twoFactor.verifyOtp("session-0001", "123456"))
                .thenThrow(new TwoFactorClient.ProviderException("down", false));

        otpError(Code.PROVIDER_UNAVAILABLE, () -> service.verifyOtp(PHONE, "123456", IP));
        assertEquals(0, store.find(PHONE).orElseThrow().attempts());
    }

    @Test
    void newCodeReplacesTheOldOne() {
        service.sendOtp(PHONE, IP);
        clock.advance(Duration.ofSeconds(46));
        when(twoFactor.sendOtp(NATIONAL)).thenReturn("session-0002");
        service.sendOtp(PHONE, IP);

        when(twoFactor.verifyOtp("session-0002", "654321")).thenReturn(TwoFactorClient.VerifyResult.MATCHED);
        assertTrue(service.verifyOtp(PHONE, "654321", IP).isVerified());
        verify(twoFactor, never()).verifyOtp("session-0001", "654321");
    }

    @Test
    void perIpBudgetStopsSmsPumpingAcrossNumbers() {
        service = newService(new OtpIpRateLimiter(2, 1000));
        when(twoFactor.sendOtp(anyString())).thenReturn("session-0009");

        service.sendOtp("+919876500001", IP);
        service.sendOtp("+919876500002", IP);
        OtpException e = otpError(Code.RATE_LIMITED, () -> service.sendOtp("+919876500003", IP));
        assertTrue(e.getRetryAfterSeconds() > 0);
        assertDoesNotThrow(() -> service.sendOtp("+919876500003", "198.51.100.9"));
    }

    @Test
    void canonicalNumberAcceptsCommonFormats() {
        assertEquals(PHONE, service.canonicalNumber("9876543210"));
        assertEquals(PHONE, service.canonicalNumber("919876543210"));
        assertEquals(PHONE, service.canonicalNumber("09876543210"));
        assertEquals(PHONE, service.canonicalNumber("+91 98765 43210"));
        assertFalse(PHONE.equals(service.canonicalNumber("+919876543211")));
    }
}

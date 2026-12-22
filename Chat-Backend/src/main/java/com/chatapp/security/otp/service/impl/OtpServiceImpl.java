package com.chatapp.security.otp.service.impl;

import com.chatapp.security.otp.client.TwoFactorClient;
import com.chatapp.security.otp.dto.OtpSendResponse;
import com.chatapp.security.otp.dto.OtpVerifyResponse;
import com.chatapp.security.otp.exception.OtpException;
import com.chatapp.security.otp.exception.OtpException.Code;
import com.chatapp.security.otp.service.OtpIpRateLimiter;
import com.chatapp.security.otp.service.OtpService;
import com.chatapp.security.otp.service.OtpSessionStore;
import com.chatapp.user.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * SMS OTP through 2Factor.in. The code is generated, delivered and checked by 2Factor; it is never
 * created, stored, returned or logged here.
 *
 * Abuse limits, all enforced server-side:
 * <ul>
 *   <li>per number: one code per resend cooldown and a few codes per hour;</li>
 *   <li>per code: a few guesses, then the code is burned and a new one must be requested;</li>
 *   <li>per client IP: an hourly send and verify budget against SMS pumping and spraying guesses.</li>
 * </ul>
 *
 * Deliberately not {@code @Transactional}: the 2Factor HTTP call must not hold a database
 * connection open, and every store update is a single atomic statement anyway.
 */
@Slf4j
@Service
public class OtpServiceImpl implements OtpService {

    private static final Pattern INDIAN_MOBILE = Pattern.compile("[6-9]\\d{9}");
    private static final Pattern OTP_FORMAT = Pattern.compile("\\d{4,8}");
    private static final long SEND_WINDOW_SECONDS = 3600;

    private final TwoFactorClient twoFactorClient;
    private final OtpSessionStore store;
    private final OtpIpRateLimiter ipRateLimiter;
    private final UserRepository userRepository;
    private final Clock clock;
    private final SecureRandom secureRandom = new SecureRandom();

    private final Duration codeValidity;
    private final Duration tokenValidity;
    private final int maxAttempts;
    private final long cooldownSeconds;
    private final int maxSendsPerHour;

    @org.springframework.beans.factory.annotation.Autowired
    public OtpServiceImpl(TwoFactorClient twoFactorClient,
                          OtpSessionStore store,
                          OtpIpRateLimiter ipRateLimiter,
                          UserRepository userRepository,
                          @Value("${app.otp.expiration-minutes:5}") long expirationMinutes,
                          @Value("${app.otp.verification-token-minutes:10}") long tokenMinutes,
                          @Value("${app.otp.max-attempts:5}") int maxAttempts,
                          @Value("${app.otp.cooldown-seconds:45}") long cooldownSeconds,
                          @Value("${app.otp.max-sends-per-hour:5}") int maxSendsPerHour) {
        this(twoFactorClient, store, ipRateLimiter, userRepository, Clock.systemUTC(),
                expirationMinutes, tokenMinutes, maxAttempts, cooldownSeconds, maxSendsPerHour);
    }

    OtpServiceImpl(TwoFactorClient twoFactorClient, OtpSessionStore store, OtpIpRateLimiter ipRateLimiter,
                   UserRepository userRepository, Clock clock, long expirationMinutes, long tokenMinutes,
                   int maxAttempts, long cooldownSeconds, int maxSendsPerHour) {
        this.twoFactorClient = twoFactorClient;
        this.store = store;
        this.ipRateLimiter = ipRateLimiter;
        this.userRepository = userRepository;
        this.clock = clock;
        this.codeValidity = Duration.ofMinutes(expirationMinutes);
        this.tokenValidity = Duration.ofMinutes(tokenMinutes);
        this.maxAttempts = maxAttempts;
        this.cooldownSeconds = cooldownSeconds;
        this.maxSendsPerHour = maxSendsPerHour;
    }

    @Override
    public OtpSendResponse sendOtp(String number, String clientIp) {
        String canonical = canonicalNumber(number);
        if (!twoFactorClient.isConfigured()) {
            throw new OtpException(Code.NOT_CONFIGURED, "Verification by SMS is not available right now. Please try again later.");
        }
        long ipWait = ipRateLimiter.tryAcquireSend(clientIp);
        if (ipWait > 0) {
            throw new OtpException(Code.RATE_LIMITED, "Too many requests. Please try again later.", ipWait, -1);
        }

        Instant now = clock.instant();
        if (!store.tryReserveSend(canonical, now, cooldownSeconds, SEND_WINDOW_SECONDS, maxSendsPerHour)) {
            throw sendRefused(canonical, now);
        }

        String sessionId;
        try {
            sessionId = twoFactorClient.sendOtp(national(canonical));
        } catch (TwoFactorClient.ProviderException e) {
            store.releaseSend(canonical);
            if (e.isInvalidPhone()) {
                throw new OtpException(Code.INVALID_PHONE, "This mobile number cannot receive SMS. Please check it and try again.");
            }
            throw new OtpException(Code.PROVIDER_UNAVAILABLE, "We couldn't send the code right now. Please try again in a moment.");
        } catch (RuntimeException e) {
            store.releaseSend(canonical);
            throw e;
        }

        store.startSession(canonical, sessionId, now.plus(codeValidity));
        log.info("OTP sent to {}", mask(canonical));
        return OtpSendResponse.builder()
                .success(true)
                .message("Verification code sent by SMS.")
                .number(canonical)
                .cooldownSeconds(cooldownSeconds)
                .expiresInSeconds(codeValidity.toSeconds())
                .build();
    }

    @Override
    public OtpVerifyResponse verifyOtp(String number, String otp, String clientIp) {
        String canonical = canonicalNumber(number);
        String code = otp == null ? "" : otp.trim();
        if (!OTP_FORMAT.matcher(code).matches()) {
            // Not a guess worth sending to 2Factor, so no attempt is used.
            throw new OtpException(Code.INVALID_OTP, "Enter the code from the SMS.");
        }
        long ipWait = ipRateLimiter.tryAcquireVerify(clientIp);
        if (ipWait > 0) {
            throw new OtpException(Code.RATE_LIMITED, "Too many attempts. Please try again later.", ipWait, -1);
        }

        Instant now = clock.instant();
        Optional<String> session = store.tryUseAttempt(canonical, now, maxAttempts);
        if (session.isEmpty() || session.get() == null) {
            throw verifyRefused(canonical, now);
        }
        String sessionId = session.get();

        TwoFactorClient.VerifyResult result;
        try {
            result = twoFactorClient.verifyOtp(sessionId, code);
        } catch (TwoFactorClient.ProviderException e) {
            store.refundAttempt(canonical, sessionId);
            throw new OtpException(Code.PROVIDER_UNAVAILABLE, "We couldn't check the code right now. Please try again in a moment.");
        }

        switch (result) {
            case MATCHED -> {
                String token = newToken();
                if (!store.completeSession(canonical, sessionId, sha256(token), now.plus(tokenValidity))) {
                    // A newer code replaced this one while it was being checked.
                    throw new OtpException(Code.OTP_EXPIRED, "This code is no longer valid. Use the latest code we sent.");
                }
                log.info("OTP verified for {}", mask(canonical));
                return OtpVerifyResponse.builder()
                        .verified(true)
                        .number(canonical)
                        .verificationToken(token)
                        .expiresInSeconds(tokenValidity.toSeconds())
                        .userExists(userRepository.findByPhoneNormalized(canonical).isPresent())
                        .build();
            }
            case EXPIRED -> {
                store.endSession(canonical, sessionId);
                throw new OtpException(Code.OTP_EXPIRED, "This code has expired. Please request a new one.");
            }
            default -> {
                int used = store.find(canonical).map(OtpSessionStore.Row::attempts).orElse(maxAttempts);
                int remaining = Math.max(0, maxAttempts - used);
                if (remaining == 0) {
                    store.endSession(canonical, sessionId);
                    throw new OtpException(Code.TOO_MANY_ATTEMPTS,
                            "Too many incorrect attempts. Please request a new code.", resendWait(canonical, now), 0);
                }
                throw new OtpException(Code.INVALID_OTP,
                        "Incorrect code. " + remaining + (remaining == 1 ? " attempt" : " attempts") + " left.", 0, remaining);
            }
        }
    }

    @Override
    public void consumeVerification(String number, String verificationToken) {
        String canonical = canonicalNumber(number);
        String token = verificationToken == null ? "" : verificationToken.trim();
        if (token.isEmpty() || token.length() > 128
                || !store.consumeVerification(canonical, sha256(token), clock.instant())) {
            throw new OtpException(Code.VERIFICATION_REQUIRED,
                    "Please verify your mobile number with the code we send by SMS.");
        }
    }

    @Override
    public String canonicalNumber(String number) {
        String digits = number == null ? "" : number.replaceAll("\\D", "");
        if (digits.length() == 12 && digits.startsWith("91")) {
            digits = digits.substring(2);
        } else if (digits.length() == 11 && digits.startsWith("0")) {
            digits = digits.substring(1);
        }
        if (!INDIAN_MOBILE.matcher(digits).matches()) {
            throw new OtpException(Code.INVALID_PHONE, "Please enter a valid 10-digit Indian mobile number.");
        }
        return "+91" + digits;
    }

    private OtpException sendRefused(String canonical, Instant now) {
        Optional<OtpSessionStore.Row> row = store.find(canonical);
        if (row.isPresent() && row.get().lastSentAt() != null) {
            long cooldownLeft = cooldownSeconds - Duration.between(row.get().lastSentAt(), now).toSeconds();
            if (cooldownLeft > 0) {
                return new OtpException(Code.RESEND_COOLDOWN,
                        "Please wait " + cooldownLeft + " seconds before requesting a new code.", cooldownLeft, -1);
            }
        }
        long windowLeft = row.map(OtpSessionStore.Row::windowStart)
                .map(start -> SEND_WINDOW_SECONDS - Duration.between(start, now).toSeconds())
                .orElse(SEND_WINDOW_SECONDS);
        return new OtpException(Code.SEND_LIMIT_REACHED,
                "Too many codes requested for this number. Please try again later.", Math.max(1, windowLeft), -1);
    }

    private OtpException verifyRefused(String canonical, Instant now) {
        Optional<OtpSessionStore.Row> row = store.find(canonical);
        boolean live = row.isPresent() && row.get().sessionId() != null
                && row.get().sessionExpiresAt() != null && row.get().sessionExpiresAt().isAfter(now);
        if (live && row.get().attempts() >= maxAttempts) {
            return new OtpException(Code.TOO_MANY_ATTEMPTS,
                    "Too many incorrect attempts. Please request a new code.", resendWait(canonical, now), 0);
        }
        return new OtpException(Code.OTP_EXPIRED, "This code has expired. Please request a new one.");
    }

    private long resendWait(String canonical, Instant now) {
        return store.find(canonical)
                .map(OtpSessionStore.Row::lastSentAt)
                .map(sent -> Math.max(0, cooldownSeconds - Duration.between(sent, now).toSeconds()))
                .orElse(0L);
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String national(String canonical) {
        return canonical.substring(3);
    }

    private static String mask(String canonical) {
        return "******" + canonical.substring(canonical.length() - 4);
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}

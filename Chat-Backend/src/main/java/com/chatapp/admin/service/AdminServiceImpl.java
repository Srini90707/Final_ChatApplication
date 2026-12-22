package com.chatapp.admin.service;

import com.chatapp.admin.dto.AdminLoginResponse;
import com.chatapp.admin.dto.AdminUserDto;
import com.chatapp.admin.entity.AdminUser;
import com.chatapp.admin.mapper.AdminUserMapper;
import com.chatapp.admin.repository.AdminUserRepository;
import com.chatapp.admin.security.AdminCredentialStore;
import com.chatapp.admin.security.AdminMailer;
import com.chatapp.admin.security.AttemptLimiter;
import com.chatapp.security.jwt.service.JwtService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

@Slf4j
@Service
public class AdminServiceImpl implements AdminService {

    /** Same answer for every address, so the endpoint does not reveal which ones are admins. */
    static final String RESET_REQUESTED_MESSAGE =
            "If an admin account exists for this email, a reset code has been sent to it.";

    private static final Pattern BCRYPT = Pattern.compile("^\\$2[aby]?\\$\\d{2}\\$.{53}$");
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final int RESET_CODE_MAX_ATTEMPTS = 5;

    private final AdminUserRepository adminUserRepository;
    private final AdminUserMapper adminUserMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AdminCredentialStore credentialStore;
    private final AdminMailer mailer;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    /** The admin panel has no refresh flow, so its access token carries the whole session. */
    private final long adminAccessTokenExpirationMs;
    private final Duration resetCodeValidity;

    // Brute force: failures per email lock that email; failures per IP lock that IP.
    private final AttemptLimiter loginFailuresByEmail;
    private final AttemptLimiter loginFailuresByIp;
    // Reset requests: one email per minute, a few per hour per IP; code guesses per IP.
    private final AttemptLimiter resetRequestsByEmail;
    private final AttemptLimiter resetRequestsByIp;
    private final AttemptLimiter resetGuessesByIp;

    /** A bcrypt hash checked when the email is unknown, so unknown and known emails take as long. */
    private final String dummyHash;

    @Autowired
    public AdminServiceImpl(AdminUserRepository adminUserRepository,
                            AdminUserMapper adminUserMapper,
                            PasswordEncoder passwordEncoder,
                            JwtService jwtService,
                            AdminCredentialStore credentialStore,
                            AdminMailer mailer,
                            @Value("${app.jwt.admin-access-token-expiration-ms:86400000}") long adminAccessTokenExpirationMs,
                            @Value("${app.admin.login-max-failures:5}") int maxFailuresPerEmail,
                            @Value("${app.admin.login-max-failures-per-ip:20}") int maxFailuresPerIp,
                            @Value("${app.admin.login-lock-minutes:15}") long lockMinutes,
                            @Value("${app.admin.reset-code-minutes:15}") long resetCodeMinutes) {
        this(adminUserRepository, adminUserMapper, passwordEncoder, jwtService, credentialStore, mailer,
                Clock.systemUTC(), adminAccessTokenExpirationMs, maxFailuresPerEmail, maxFailuresPerIp,
                lockMinutes, resetCodeMinutes);
    }

    AdminServiceImpl(AdminUserRepository adminUserRepository, AdminUserMapper adminUserMapper,
                     PasswordEncoder passwordEncoder, JwtService jwtService, AdminCredentialStore credentialStore,
                     AdminMailer mailer, Clock clock, long adminAccessTokenExpirationMs, int maxFailuresPerEmail,
                     int maxFailuresPerIp, long lockMinutes, long resetCodeMinutes) {
        this.adminUserRepository = adminUserRepository;
        this.adminUserMapper = adminUserMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.credentialStore = credentialStore;
        this.mailer = mailer;
        this.clock = clock;
        this.adminAccessTokenExpirationMs = adminAccessTokenExpirationMs;
        this.resetCodeValidity = Duration.ofMinutes(resetCodeMinutes);
        Duration lock = Duration.ofMinutes(lockMinutes);
        this.loginFailuresByEmail = new AttemptLimiter(maxFailuresPerEmail, lock, clock);
        this.loginFailuresByIp = new AttemptLimiter(maxFailuresPerIp, lock, clock);
        this.resetRequestsByEmail = new AttemptLimiter(1, Duration.ofMinutes(1), clock);
        this.resetRequestsByIp = new AttemptLimiter(10, Duration.ofHours(1), clock);
        this.resetGuessesByIp = new AttemptLimiter(20, Duration.ofHours(1), clock);
        this.dummyHash = passwordEncoder.encode("not-a-real-password-" + random.nextLong());
    }

    @Override
    @Transactional
    public AdminLoginResponse verifyLoginCredentials(String email, String password, String clientIp) {
        String normalizedEmail = normalizeEmail(email);
        String emailKey = "email:" + normalizedEmail;
        String ipKey = "ip:" + clientIp;

        long wait = Math.max(loginFailuresByEmail.retryAfterSeconds(emailKey), loginFailuresByIp.retryAfterSeconds(ipKey));
        if (wait > 0) {
            throw tooManyRequests("Too many failed sign-in attempts. Try again in " + minutes(wait) + ".", wait);
        }

        Optional<AdminUser> found = normalizedEmail.isEmpty() ? Optional.empty() : adminUserRepository.findByEmail(normalizedEmail);
        boolean matches = found.isPresent()
                ? passwordMatches(found.get(), password)
                : burnTime(password);

        if (!matches) {
            loginFailuresByEmail.record(emailKey);
            loginFailuresByIp.record(ipKey);
            log.warn("Failed admin sign-in attempt");
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        loginFailuresByEmail.reset(emailKey);
        AdminUser admin = found.get();
        log.info("Admin signed in");

        AdminUserDto adminDto = adminUserMapper.toDto(admin);
        adminDto.setPassword(null);
        return AdminLoginResponse.builder()
                .accessToken(jwtService.generateAdminAccessToken(admin.getEmail(), adminAccessTokenExpirationMs))
                .tokenType("Bearer")
                .admin(adminDto)
                .build();
    }

    @Override
    @Transactional
    public String requestPasswordReset(String email, String clientIp) {
        if (!mailer.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Password reset by email is not set up on this server. Contact another administrator.");
        }
        String normalizedEmail = normalizeEmail(email);
        if (normalizedEmail.isEmpty() || !normalizedEmail.contains("@")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email address");
        }
        if (!resetRequestsByIp.tryAcquire("ip:" + clientIp)) {
            long wait = resetRequestsByIp.retryAfterSeconds("ip:" + clientIp);
            throw tooManyRequests("Too many reset requests. Try again in " + minutes(wait) + ".", wait);
        }
        // One code per address per minute. Silent: refusing visibly would reveal the address is real.
        if (!resetRequestsByEmail.tryAcquire("email:" + normalizedEmail)) {
            return RESET_REQUESTED_MESSAGE;
        }

        adminUserRepository.findByEmail(normalizedEmail).ifPresent(admin -> {
            String code = String.format("%06d", random.nextInt(1_000_000));
            credentialStore.saveResetCode(admin.getEmail(), sha256(admin.getEmail() + ":" + code),
                    clock.instant().plus(resetCodeValidity));
            mailer.sendResetCode(admin.getEmail(), code, resetCodeValidity.toMinutes());
        });
        return RESET_REQUESTED_MESSAGE;
    }

    @Override
    @Transactional
    public String resetPasswordWithCode(String email, String code, String newPassword, String clientIp) {
        String normalizedEmail = normalizeEmail(email);
        String trimmedCode = code == null ? "" : code.trim();
        String ipKey = "ip:" + clientIp;
        if (!resetGuessesByIp.tryAcquire(ipKey)) {
            long wait = resetGuessesByIp.retryAfterSeconds(ipKey);
            throw tooManyRequests("Too many attempts. Try again in " + minutes(wait) + ".", wait);
        }
        String next = requireStrongPassword(newPassword);

        Optional<AdminUser> found = normalizedEmail.isEmpty() ? Optional.empty() : adminUserRepository.findByEmail(normalizedEmail);
        boolean valid = found.isPresent() && trimmedCode.matches("\\d{6}")
                && credentialStore.consumeResetCode(found.get().getEmail(),
                sha256(found.get().getEmail() + ":" + trimmedCode), clock.instant(), RESET_CODE_MAX_ATTEMPTS);
        if (!valid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The reset code is invalid or has expired. Request a new code.");
        }

        AdminUser admin = found.get();
        setPassword(admin, next);
        loginFailuresByEmail.reset("email:" + admin.getEmail());
        log.info("Admin password reset with an emailed code");
        return "Your password has been reset. Sign in with your new password.";
    }

    @Override
    @Transactional
    public String changePassword(String email, String currentPassword, String newPassword) {
        String normalizedEmail = normalizeEmail(email);
        AdminUser admin = adminUserRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to change your password"));

        String emailKey = "change:" + normalizedEmail;
        long wait = loginFailuresByEmail.retryAfterSeconds(emailKey);
        if (wait > 0) {
            throw tooManyRequests("Too many wrong passwords. Try again in " + minutes(wait) + ".", wait);
        }
        if (currentPassword == null || !passwordMatches(admin, currentPassword)) {
            loginFailuresByEmail.record(emailKey);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password is incorrect");
        }
        loginFailuresByEmail.reset(emailKey);
        String next = requireStrongPassword(newPassword);
        if (passwordEncoder.matches(next, admin.getPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a password different from the current one");
        }
        setPassword(admin, next);
        log.info("Admin changed their password");
        return "Password changed. Other sessions have been signed out; sign in again with your new password.";
    }

    /**
     * Checks a password against the stored one. Accounts inserted with a plaintext password (from
     * before hashing) still sign in once and are upgraded to bcrypt on the spot. A stored bcrypt hash
     * is never accepted as a password itself (that let a leaked hash sign in).
     */
    private boolean passwordMatches(AdminUser admin, String password) {
        String stored = admin.getPassword();
        if (password == null || password.isEmpty() || stored == null || stored.isEmpty()) {
            burnTime(password);
            return false;
        }
        if (BCRYPT.matcher(stored).matches()) {
            return passwordEncoder.matches(password, stored);
        }
        boolean legacyMatch = MessageDigest.isEqual(
                stored.getBytes(StandardCharsets.UTF_8), password.getBytes(StandardCharsets.UTF_8));
        burnTime(password);
        if (legacyMatch) {
            admin.setPassword(passwordEncoder.encode(password));
            adminUserRepository.save(admin);
            log.warn("Upgraded an admin password stored in plaintext to bcrypt");
        }
        return legacyMatch;
    }

    /** Runs one bcrypt check so a missing account costs as much time as a wrong password. */
    private boolean burnTime(String password) {
        passwordEncoder.matches(password == null ? "" : password, dummyHash);
        return false;
    }

    private void setPassword(AdminUser admin, String newPassword) {
        admin.setPassword(passwordEncoder.encode(newPassword));
        adminUserRepository.save(admin);
        credentialStore.deleteResetCode(admin.getEmail());
        // Signs out every session issued before now, including a stolen one.
        credentialStore.markCredentialsChanged(admin.getEmail(), clock.instant());
    }

    private static String requireStrongPassword(String password) {
        String next = password == null ? "" : password;
        if (next.length() < MIN_PASSWORD_LENGTH || next.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "New password must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }
        if (next.length() > 128) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password is too long");
        }
        return next;
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private static ResponseStatusException tooManyRequests(String message, long retryAfterSeconds) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
        return new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message) {
            @Override
            public HttpHeaders getHeaders() {
                return headers;
            }
        };
    }

    private static String minutes(long seconds) {
        long m = Math.max(1, (seconds + 59) / 60);
        return m + (m == 1 ? " minute" : " minutes");
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    @Scheduled(fixedDelay = 600_000, initialDelay = 600_000)
    public void evictLimiterWindows() {
        loginFailuresByEmail.evictExpired();
        loginFailuresByIp.evictExpired();
        resetRequestsByEmail.evictExpired();
        resetRequestsByIp.evictExpired();
        resetGuessesByIp.evictExpired();
    }
}

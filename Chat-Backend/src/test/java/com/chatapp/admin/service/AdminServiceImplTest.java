package com.chatapp.admin.service;

import com.chatapp.admin.dto.AdminUserDto;
import com.chatapp.admin.entity.AdminUser;
import com.chatapp.admin.mapper.AdminUserMapper;
import com.chatapp.admin.repository.AdminUserRepository;
import com.chatapp.admin.security.AdminCredentialStore;
import com.chatapp.admin.security.AdminMailer;
import com.chatapp.security.jwt.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Admin sign-in hardening and the emailed reset code, on the real credential store (H2). */
class AdminServiceImplTest {

    private static final String EMAIL = "admin@example.com";
    private static final String PASSWORD = "correct-horse-1";
    private static final String IP = "203.0.113.5";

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

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private final Map<String, AdminUser> admins = new HashMap<>();
    private AdminMailer mailer;
    private AdminCredentialStore store;
    private TestClock clock;
    private AdminServiceImpl service;

    @BeforeEach
    void setUp() {
        AdminUserRepository repo = mock(AdminUserRepository.class);
        when(repo.findByEmail(anyString())).thenAnswer(i -> Optional.ofNullable(admins.get(i.<String>getArgument(0))));
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        AdminUserMapper mapper = mock(AdminUserMapper.class);
        when(mapper.toDto(any())).thenReturn(new AdminUserDto());
        JwtService jwt = mock(JwtService.class);
        when(jwt.generateAdminAccessToken(anyString(), anyLong())).thenReturn("admin-jwt");
        mailer = mock(AdminMailer.class);
        when(mailer.isConfigured()).thenReturn(true);
        store = new AdminCredentialStore(new JdbcTemplate(new DriverManagerDataSource(
                "jdbc:h2:mem:adm" + UUID.randomUUID() + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
                "sa", "")));
        clock = new TestClock();
        service = new AdminServiceImpl(repo, mapper, encoder, jwt, store, mailer, clock,
                86_400_000L, 5, 20, 15, 15);

        AdminUser admin = new AdminUser();
        admin.setEmail(EMAIL);
        admin.setPassword(encoder.encode(PASSWORD));
        admins.put(EMAIL, admin);
    }

    private static ResponseStatusException status(HttpStatus expected, Executable call) {
        ResponseStatusException e = assertThrows(ResponseStatusException.class, call);
        assertEquals(expected.value(), e.getStatusCode().value());
        return e;
    }

    private String requestCode() {
        service.requestPasswordReset(EMAIL, IP);
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(mailer).sendResetCode(eq(EMAIL), code.capture(), eq(15L));
        return code.getValue();
    }

    @Test
    void correctPasswordSignsIn() {
        assertEquals("admin-jwt", service.verifyLoginCredentials(" Admin@Example.com ", PASSWORD, IP).getAccessToken());
    }

    @Test
    void storedHashIsNotAcceptedAsThePassword() {
        String hash = admins.get(EMAIL).getPassword();
        status(HttpStatus.UNAUTHORIZED, () -> service.verifyLoginCredentials(EMAIL, hash, IP));
    }

    @Test
    void plaintextLegacyPasswordWorksOnceAndIsUpgradedToBcrypt() {
        admins.get(EMAIL).setPassword("legacy-plain-1");
        assertDoesNotThrow(() -> service.verifyLoginCredentials(EMAIL, "legacy-plain-1", IP));
        String stored = admins.get(EMAIL).getPassword();
        assertTrue(stored.startsWith("$2"));
        assertTrue(encoder.matches("legacy-plain-1", stored));
    }

    @Test
    void fiveFailuresLockTheEmailEvenForTheRightPassword() {
        for (int i = 0; i < 5; i++) {
            status(HttpStatus.UNAUTHORIZED, () -> service.verifyLoginCredentials(EMAIL, "wrong", IP));
        }
        ResponseStatusException locked = status(HttpStatus.TOO_MANY_REQUESTS,
                () -> service.verifyLoginCredentials(EMAIL, PASSWORD, "198.51.100.1"));
        assertEquals("900", locked.getHeaders().getFirst("Retry-After"));

        clock.advance(Duration.ofMinutes(15));
        assertDoesNotThrow(() -> service.verifyLoginCredentials(EMAIL, PASSWORD, IP));
    }

    @Test
    void oneIpGuessingAcrossManyEmailsIsLocked() {
        for (int i = 0; i < 20; i++) {
            String email = "user" + i + "@example.com";
            status(HttpStatus.UNAUTHORIZED, () -> service.verifyLoginCredentials(email, "guess", IP));
        }
        status(HttpStatus.TOO_MANY_REQUESTS, () -> service.verifyLoginCredentials(EMAIL, PASSWORD, IP));
        assertDoesNotThrow(() -> service.verifyLoginCredentials(EMAIL, PASSWORD, "198.51.100.2"));
    }

    @Test
    void forgotPasswordAnswersTheSameForUnknownEmails() {
        String known = service.requestPasswordReset(EMAIL, IP);
        String unknown = service.requestPasswordReset("nobody@example.com", IP);
        assertEquals(known, unknown);
        verify(mailer, never()).sendResetCode(eq("nobody@example.com"), anyString(), anyLong());
    }

    @Test
    void forgotPasswordWithoutMailSetupSaysSo() {
        when(mailer.isConfigured()).thenReturn(false);
        status(HttpStatus.SERVICE_UNAVAILABLE, () -> service.requestPasswordReset(EMAIL, IP));
    }

    @Test
    void emailedCodeResetsThePasswordOnceAndSignsOutOldSessions() {
        Instant oldSession = clock.instant();
        clock.advance(Duration.ofSeconds(5));
        String code = requestCode();
        assertTrue(code.matches("\\d{6}"));

        service.resetPasswordWithCode(EMAIL, code, "brand-new-pass", IP);
        assertTrue(encoder.matches("brand-new-pass", admins.get(EMAIL).getPassword()));
        assertFalse(store.isSessionCurrent(EMAIL, oldSession));
        assertTrue(store.isSessionCurrent(EMAIL, clock.instant()));

        status(HttpStatus.BAD_REQUEST, () -> service.resetPasswordWithCode(EMAIL, code, "another-pass-1", IP));
        status(HttpStatus.UNAUTHORIZED, () -> service.verifyLoginCredentials(EMAIL, PASSWORD, IP));
        assertDoesNotThrow(() -> service.verifyLoginCredentials(EMAIL, "brand-new-pass", IP));
    }

    @Test
    void wrongCodesBurnTheCode() {
        String code = requestCode();
        String wrong = code.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 5; i++) {
            status(HttpStatus.BAD_REQUEST, () -> service.resetPasswordWithCode(EMAIL, wrong, "brand-new-pass", IP));
        }
        status(HttpStatus.BAD_REQUEST, () -> service.resetPasswordWithCode(EMAIL, code, "brand-new-pass", IP));
        assertTrue(encoder.matches(PASSWORD, admins.get(EMAIL).getPassword()));
    }

    @Test
    void expiredCodeIsRefused() {
        String code = requestCode();
        clock.advance(Duration.ofMinutes(16));
        status(HttpStatus.BAD_REQUEST, () -> service.resetPasswordWithCode(EMAIL, code, "brand-new-pass", IP));
    }

    @Test
    void weakNewPasswordIsRefused() {
        String code = requestCode();
        status(HttpStatus.BAD_REQUEST, () -> service.resetPasswordWithCode(EMAIL, code, "short", IP));
    }

    @Test
    void changePasswordNeedsTheCurrentOne() {
        status(HttpStatus.BAD_REQUEST, () -> service.changePassword(EMAIL, "wrong", "brand-new-pass"));
        status(HttpStatus.BAD_REQUEST, () -> service.changePassword(EMAIL, PASSWORD, PASSWORD));

        Instant before = clock.instant();
        clock.advance(Duration.ofSeconds(2));
        service.changePassword(EMAIL, PASSWORD, "brand-new-pass");
        assertNotEquals(PASSWORD, admins.get(EMAIL).getPassword());
        assertFalse(store.isSessionCurrent(EMAIL, before));
    }
}

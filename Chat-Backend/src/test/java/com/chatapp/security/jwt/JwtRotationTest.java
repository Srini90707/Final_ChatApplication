package com.chatapp.security.jwt;

import com.chatapp.security.jwt.dto.JwtResponseDto;
import com.chatapp.security.jwt.service.RefreshTokenStore;
import com.chatapp.security.jwt.service.impl.JwtServiceImpl;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Refresh token rotation with reuse detection, against real signed JWTs and an in-memory store.
 */
class JwtRotationTest {

    /** 256-bit test key (base64), unrelated to any real environment. */
    private static final String SECRET = "dGVzdC1vbmx5LXNlY3JldC1mb3Itand0LXJvdGF0aW9uLXRlc3RzLTEyMzQ1Ng==";
    private static final String ME = "9000000001";

    /** Same contract as the JDBC store, kept in memory. */
    static class InMemoryStore extends RefreshTokenStore {
        final Map<String, String> familyOf = new HashMap<>();
        final Set<String> used = new HashSet<>();
        final Set<String> revokedFamilies = new HashSet<>();

        InMemoryStore() {
            super(null);
        }

        @Override
        public void save(String jti, String familyId, String userNumber, Instant expiresAt) {
            familyOf.put(jti, familyId);
        }

        @Override
        public ConsumeResult consume(String jti, String familyId) {
            if (!familyId.equals(familyOf.get(jti))) {
                return ConsumeResult.INVALID;
            }
            if (used.contains(jti)) {
                return ConsumeResult.REUSED;
            }
            if (revokedFamilies.contains(familyId)) {
                return ConsumeResult.INVALID;
            }
            used.add(jti);
            return ConsumeResult.CONSUMED;
        }

        @Override
        public void revokeFamily(String familyId) {
            revokedFamilies.add(familyId);
        }
    }

    private InMemoryStore store;
    private JwtServiceImpl jwt;

    @BeforeEach
    void setUp() {
        store = new InMemoryStore();
        jwt = new JwtServiceImpl(store);
        ReflectionTestUtils.setField(jwt, "jwtSecret", SECRET);
        ReflectionTestUtils.setField(jwt, "accessTokenExpirationMs", 900_000L);
        ReflectionTestUtils.setField(jwt, "refreshTokenExpirationMs", 2_592_000_000L);
    }

    @Test
    void refreshIssuesANewRefreshTokenEveryTime() {
        JwtResponseDto first = jwt.createTokens(ME);
        JwtResponseDto second = jwt.rotateRefreshToken(first.getRefreshToken()).orElseThrow();
        JwtResponseDto third = jwt.rotateRefreshToken(second.getRefreshToken()).orElseThrow();

        assertNotEquals(first.getRefreshToken(), second.getRefreshToken());
        assertNotEquals(second.getRefreshToken(), third.getRefreshToken());
        assertEquals(Optional.of(ME), jwt.getNumberFromAccessToken(third.getAccessToken()));
    }

    @Test
    void reusingAnOldRefreshTokenRevokesTheWholeSession() {
        JwtResponseDto first = jwt.createTokens(ME);
        JwtResponseDto second = jwt.rotateRefreshToken(first.getRefreshToken()).orElseThrow();

        // Someone replays the first (already used) token: refused, and the family dies.
        assertTrue(jwt.rotateRefreshToken(first.getRefreshToken()).isEmpty());
        // So the legitimate, newest token no longer works either.
        assertTrue(jwt.rotateRefreshToken(second.getRefreshToken()).isEmpty());
    }

    @Test
    void logoutRevokesTheSession() {
        JwtResponseDto tokens = jwt.createTokens(ME);
        jwt.revokeRefreshToken(tokens.getRefreshToken());
        assertTrue(jwt.rotateRefreshToken(tokens.getRefreshToken()).isEmpty());
    }

    @Test
    void tokenTypesCannotBeSwapped() {
        JwtResponseDto tokens = jwt.createTokens(ME);
        assertTrue(jwt.getNumberFromAccessToken(tokens.getRefreshToken()).isEmpty(),
                "a refresh token must not authenticate API calls");
        assertTrue(jwt.rotateRefreshToken(tokens.getAccessToken()).isEmpty(),
                "an access token must not be exchangeable for new tokens");
    }

    @Test
    void forgedOrGarbageTokensAreRejected() {
        String forged = Jwts.builder().setSubject(ME).claim("type", "ACCESS")
                .setExpiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(
                        "b3RoZXIta2V5LW90aGVyLWtleS1vdGhlci1rZXktb3RoZXIta2V5LTEyMzQ1Ng==")), SignatureAlgorithm.HS256)
                .compact();
        assertTrue(jwt.getNumberFromAccessToken(forged).isEmpty());
        assertTrue(jwt.getNumberFromAccessToken("not-a-jwt").isEmpty());
        assertTrue(jwt.rotateRefreshToken(null).isEmpty());
    }

    @Test
    void expiredAccessTokenIsRejected() {
        String expired = Jwts.builder().setSubject(ME).claim("type", "ACCESS")
                .setExpiration(new Date(System.currentTimeMillis() - 1_000))
                .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET)), SignatureAlgorithm.HS256)
                .compact();
        assertTrue(jwt.getNumberFromAccessToken(expired).isEmpty());
    }

    @Test
    void preRotationRefreshTokenMigratesOnceIntoATrackedFamily() {
        String legacy = Jwts.builder().setSubject(ME).claim("type", "REFRESH")
                .setExpiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET)), SignatureAlgorithm.HS256)
                .compact();
        JwtResponseDto migrated = jwt.rotateRefreshToken(legacy).orElseThrow();
        // The replacement is tracked: it rotates, and replaying it is detected.
        JwtResponseDto next = jwt.rotateRefreshToken(migrated.getRefreshToken()).orElseThrow();
        assertTrue(jwt.rotateRefreshToken(migrated.getRefreshToken()).isEmpty());
        assertTrue(jwt.rotateRefreshToken(next.getRefreshToken()).isEmpty());
    }
}

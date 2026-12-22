package com.chatapp.security.jwt.service.impl;

import com.chatapp.security.jwt.dto.JwtResponseDto;
import com.chatapp.security.jwt.service.JwtService;
import com.chatapp.security.jwt.service.RefreshTokenStore;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.Key;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class JwtServiceImpl implements JwtService {

    static final String CLAIM_TYPE = "type";
    private static final String CLAIM_ROLE = "role";
    private static final String ROLE_ADMIN = "ADMIN";
    static final String CLAIM_FAMILY = "fam";
    static final String TYPE_ACCESS = "ACCESS";
    static final String TYPE_REFRESH = "REFRESH";

    private final RefreshTokenStore refreshTokenStore;

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Value("${app.jwt.access-token-expiration-ms}")
    private long accessTokenExpirationMs;

    @Value("${app.jwt.refresh-token-expiration-ms}")
    private long refreshTokenExpirationMs;

    private volatile Key signingKey;

    /*
     * jjwt 0.11 looks up its JSON (de)serializer through ServiceLoader on every Jwts.parserBuilder()
     * .build() and every builder.compact() that is not given one. That lookup reads the application
     * JAR under a lock, so with every request parsing a token, ~90% of request threads were blocked on
     * it under load (measured: 100 concurrent users got only 3x the throughput of one). Both are now
     * created once; JwtParser is immutable and thread-safe.
     */
    private static final io.jsonwebtoken.io.Serializer<java.util.Map<String, ?>> JSON_SERIALIZER =
            new io.jsonwebtoken.jackson.io.JacksonSerializer<>();
    private static final io.jsonwebtoken.io.Deserializer<java.util.Map<String, ?>> JSON_DESERIALIZER =
            new io.jsonwebtoken.jackson.io.JacksonDeserializer<>();
    private volatile io.jsonwebtoken.JwtParser parser;

    private io.jsonwebtoken.JwtParser parser() {
        io.jsonwebtoken.JwtParser p = parser;
        if (p == null) {
            p = Jwts.parserBuilder()
                    .setSigningKey(getSigningKey())
                    .deserializeJsonWith(JSON_DESERIALIZER)
                    .build();
            parser = p;
        }
        return p;
    }

    private Key getSigningKey() {
        Key key = signingKey;
        if (key == null) {
            key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(jwtSecret));
            signingKey = key;
        }
        return key;
    }

    @Override
    public String generateAccessToken(String number) {
        return buildAccessToken(number, accessTokenExpirationMs);
    }

    @Override
    public String generateAccessToken(String subject, long ttlMs) {
        return buildAccessToken(subject, ttlMs);
    }

    private String buildAccessToken(String subject, long ttlMs) {
        return buildAccessToken(subject, ttlMs, null);
    }

    private String buildAccessToken(String subject, long ttlMs, String role) {
        Date now = new Date();
        io.jsonwebtoken.JwtBuilder builder = Jwts.builder().serializeToJsonWith(JSON_SERIALIZER)
                .setSubject(subject)
                .claim(CLAIM_TYPE, TYPE_ACCESS)
                .setIssuedAt(now)
                .setExpiration(new Date(now.getTime() + ttlMs));
        if (role != null) {
            builder.claim(CLAIM_ROLE, role);
        }
        return builder.signWith(getSigningKey(), SignatureAlgorithm.HS256).compact();
    }

    @Override
    public String generateAdminAccessToken(String email, long ttlMs) {
        return buildAccessToken(email, ttlMs, ROLE_ADMIN);
    }

    @Override
    public Optional<java.time.Instant> getAdminTokenIssuedAt(String token) {
        return parse(token)
                .filter(c -> TYPE_ACCESS.equals(c.get(CLAIM_TYPE, String.class)))
                .filter(c -> ROLE_ADMIN.equals(c.get(CLAIM_ROLE, String.class)))
                .map(Claims::getIssuedAt)
                .map(Date::toInstant);
    }

    /** Issues the next refresh token of a family and records it as unused. */
    private String issueRefreshToken(String number, String familyId) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + refreshTokenExpirationMs);
        String jti = UUID.randomUUID().toString();
        refreshTokenStore.save(jti, familyId, number, expiry.toInstant());
        return Jwts.builder().serializeToJsonWith(JSON_SERIALIZER)
                .setSubject(number)
                .setId(jti)
                .claim(CLAIM_TYPE, TYPE_REFRESH)
                .claim(CLAIM_FAMILY, familyId)
                .setIssuedAt(now)
                .setExpiration(expiry)
                .signWith(getSigningKey(), SignatureAlgorithm.HS256)
                .compact();
    }

    private JwtResponseDto buildPair(String number, String familyId) {
        return JwtResponseDto.builder()
                .accessToken(generateAccessToken(number))
                .refreshToken(issueRefreshToken(number, familyId))
                .tokenType("Bearer")
                .number(number)
                .build();
    }

    @Override
    @Transactional
    public JwtResponseDto createTokens(String number) {
        return buildPair(number, UUID.randomUUID().toString());
    }

    @Override
    @Transactional
    public Optional<JwtResponseDto> rotateRefreshToken(String refreshToken) {
        Optional<Claims> parsed = parse(refreshToken);
        if (parsed.isEmpty() || !TYPE_REFRESH.equals(parsed.get().get(CLAIM_TYPE, String.class))) {
            return Optional.empty();
        }
        Claims claims = parsed.get();
        String number = claims.getSubject();
        if (number == null || number.isBlank()) {
            return Optional.empty();
        }

        String jti = claims.getId();
        String familyId = claims.get(CLAIM_FAMILY, String.class);
        if (jti == null || familyId == null) {
            // Issued before rotation existed: signature and expiry are valid, so move the session
            // onto a tracked family once instead of signing every user out on deploy.
            log.info("Migrating untracked refresh token to a rotating token family");
            return Optional.of(buildPair(number, UUID.randomUUID().toString()));
        }

        switch (refreshTokenStore.consume(jti, familyId)) {
            case CONSUMED:
                return Optional.of(buildPair(number, familyId));
            case REUSED:
                // A used token came back: a copy exists somewhere. Kill every token of the family.
                log.warn("Refresh token reuse detected; revoking token family");
                refreshTokenStore.revokeFamily(familyId);
                return Optional.empty();
            default:
                return Optional.empty();
        }
    }

    @Override
    @Transactional
    public Optional<String> revokeRefreshToken(String refreshToken) {
        Optional<Claims> claims = parse(refreshToken)
                .filter(c -> TYPE_REFRESH.equals(c.get(CLAIM_TYPE, String.class)));
        claims.map(c -> c.get(CLAIM_FAMILY, String.class)).ifPresent(refreshTokenStore::revokeFamily);
        return claims.map(Claims::getSubject).filter(s -> !s.isBlank());
    }

    @Override
    public Optional<String> getNumberFromAccessToken(String token) {
        return parse(token)
                .filter(c -> TYPE_ACCESS.equals(c.get(CLAIM_TYPE, String.class)))
                .map(Claims::getSubject)
                .filter(s -> !s.isBlank());
    }

    private Optional<Claims> parse(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(parser()
                    .parseClaimsJws(token)
                    .getBody());
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    @Override
    public boolean validateToken(String token) {
        return parse(token).isPresent();
    }

    @Override
    public String getNumberFromToken(String token) {
        return parse(token).map(Claims::getSubject)
                .orElseThrow(() -> new IllegalArgumentException("Invalid token"));
    }
}

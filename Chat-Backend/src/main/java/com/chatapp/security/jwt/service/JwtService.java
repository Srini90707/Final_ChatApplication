package com.chatapp.security.jwt.service;

import com.chatapp.security.jwt.dto.JwtResponseDto;

import java.util.Optional;

public interface JwtService {

    String generateAccessToken(String number);

    /** Access token with a custom lifetime (admin panel sessions, which do not refresh). */
    String generateAccessToken(String subject, long ttlMs);

    /**
     * Admin panel session token: an access token carrying {@code role=ADMIN}. Only these tokens
     * reach /api/admin/** (an app user's token does not).
     */
    String generateAdminAccessToken(String email, long ttlMs);

    /**
     * Issue time of a valid, unexpired ADMIN access token; empty for user tokens and anything invalid.
     * Lets sessions issued before a password change be refused.
     */
    Optional<java.time.Instant> getAdminTokenIssuedAt(String token);

    /**
     * Signs in a user: issues an access token plus the first refresh token of a new token family.
     */
    JwtResponseDto createTokens(String number);

    /**
     * Rotates a refresh token. The presented token is consumed (single use) and a new access/refresh
     * pair in the same family is returned. Presenting an already-used refresh token is treated as
     * theft: the whole family is revoked and the call fails.
     *
     * @return the new tokens, or empty if the refresh token is invalid, expired, revoked or reused
     */
    Optional<JwtResponseDto> rotateRefreshToken(String refreshToken);

    /**
     * Revokes the family of the given refresh token (logout). Invalid tokens are ignored.
     */
    Optional<String> revokeRefreshToken(String refreshToken);

    /**
     * Returns the phone number of a valid, unexpired ACCESS token; empty for anything else
     * (bad signature, expired, or a refresh token presented as an access token).
     */
    Optional<String> getNumberFromAccessToken(String token);

    /** Signature + expiry check only, for any token type. Prefer {@link #getNumberFromAccessToken}. */
    boolean validateToken(String token);

    String getNumberFromToken(String token);
}

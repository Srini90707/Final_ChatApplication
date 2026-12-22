package com.chatapp.security.jwt.controller;

import com.chatapp.security.jwt.dto.JwtResponseDto;
import com.chatapp.security.jwt.dto.RefreshTokenRequestDto;
import com.chatapp.security.jwt.service.JwtService;
import com.chatapp.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/jwt")
@RequiredArgsConstructor
public class JwtController {

    private final JwtService jwtService;
    private final UserRepository userRepository;

    /**
     * Exchanges a refresh token for a new access token AND a new refresh token. The presented
     * refresh token is consumed; using it again revokes the whole session (reuse detection).
     */
    @PostMapping("/refresh")
    public ResponseEntity<JwtResponseDto> refreshToken(@RequestBody(required = false) RefreshTokenRequestDto requestDto) {
        String refreshToken = requestDto == null ? null : requestDto.getRefreshToken();
        return jwtService.rotateRefreshToken(refreshToken)
                .map(tokens -> ResponseEntity.ok()
                        .cacheControl(CacheControl.noStore())
                        .body(tokens))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED).build());
    }

    /**
     * Ends the session on the server: the refresh token family is revoked, so a copy of the
     * refresh token left on the device (or stolen) can no longer mint access tokens.
     */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestBody(required = false) RefreshTokenRequestDto requestDto) {
        if (requestDto != null) {
            // Only a valid refresh token identifies the user, so nobody can unregister someone else.
            jwtService.revokeRefreshToken(requestDto.getRefreshToken())
                    .ifPresent(userRepository::clearFcmTokenForNumber);
        }
        return ResponseEntity.noContent().build();
    }
}

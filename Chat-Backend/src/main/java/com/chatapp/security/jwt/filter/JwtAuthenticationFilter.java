package com.chatapp.security.jwt.filter;

import com.chatapp.security.jwt.service.JwtService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Collections;

@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final com.chatapp.admin.security.AdminCredentialStore adminCredentialStore;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            // Only ACCESS tokens authenticate requests: a refresh token (longer lived, meant only
            // for /jwt/refresh) must never be usable as a bearer token.
            jwtService.getNumberFromAccessToken(token).ifPresent(number -> {
                // Admin panel tokens carry role=ADMIN, which alone opens /api/admin/**. One issued
                // before the admin's last password change is refused (reset signs out every session).
                java.util.List<org.springframework.security.core.GrantedAuthority> authorities = Collections.emptyList();
                java.util.Optional<java.time.Instant> adminIssuedAt = jwtService.getAdminTokenIssuedAt(token);
                if (adminIssuedAt.isPresent()) {
                    if (!adminCredentialStore.isSessionCurrent(number.trim().toLowerCase(), adminIssuedAt.get())) {
                        return;
                    }
                    authorities = java.util.List.of(
                            new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"));
                }
                UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                        number,
                        null,
                        authorities
                );
                authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(authentication);
            });
        }

        filterChain.doFilter(request, response);
    }
}

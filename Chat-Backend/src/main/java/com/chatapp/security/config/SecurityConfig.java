package com.chatapp.security.config;

import com.chatapp.security.jwt.filter.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(Customizer.withDefaults())
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // Missing / expired token -> 401 (not Spring's default 403), so clients refresh their
                // access token and retry instead of failing until the user signs in again.
                .exceptionHandling(ex -> ex.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/otp/**").permitAll()
                        // Public-key reads/writes need a token: writes are bound to the caller, and reads are only
                        // useful to signed-in users who are about to message someone.
                        // Sign-in only. Profile lookups (/user/retrive) need a token: public, they let anyone
                        // enumerate which numbers are registered and read names and photos.
                        .requestMatchers("/user/register", "/user/login").permitAll()
                        .requestMatchers("/jwt/refresh", "/jwt/logout").permitAll()
                        .requestMatchers("/api/admin/auth/login", "/api/admin/auth/forgot-password",
                                "/api/admin/auth/reset-password", "/api/admin/auth/logout").permitAll()
                        // Everything else of the admin panel needs an ADMIN token: an app user's token is
                        // not enough (it could send push broadcasts to every user).
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        // Calls, mutes, chats and AI act for the signed-in user: they require a valid token.
                        // (Previously public: anyone could accept/decline/end calls or read call tokens
                        // with ?userId=, list users, or spend the AI quota.)

                        // Downloads: image/video players cannot send a token. Names are random UUIDs, and
                        // photos/videos/voice notes are end-to-end encrypted. Uploads (/media/upload) need a
                        // token, so strangers cannot use the bucket as free file hosting.
                        .requestMatchers(HttpMethod.GET, "/uploads/**", "/avatars/**").permitAll()
                        .requestMatchers(HttpMethod.HEAD, "/uploads/**", "/avatars/**").permitAll()
                        .requestMatchers("/ws/**", "/ws", "/ws-sockjs/**", "/ws-sockjs").permitAll()

                        .requestMatchers("/health").permitAll()
                        // Landing page for shared invite links (opens the app; the token is claimed in-app).
                        .requestMatchers(HttpMethod.GET, "/invite").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers("/error").permitAll()

                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /**
     * Browser origins allowed to call the API (the admin panel). The mobile app is not a browser
     * and is unaffected. Was "*" with credentials, which let any website call the API from a
     * signed-in admin's browser. Patterns such as https://*.vercel.app are accepted.
     */
    @org.springframework.beans.factory.annotation.Value("${app.cors.allowed-origins:}")
    private String allowedOrigins;

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(o -> !o.isEmpty())
                .toList();
        configuration.setAllowedOriginPatterns(origins);
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(Arrays.asList("Authorization", "Content-Type", "Accept", "X-Requested-With"));
        configuration.setExposedHeaders(List.of("Authorization"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}

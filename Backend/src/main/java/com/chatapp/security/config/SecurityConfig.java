package com.chatapp.security.config;

import com.chatapp.security.jwt.filter.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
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
                .authorizeHttpRequests(auth -> auth
                        // 1. Public Authentication & Registration
                        .requestMatchers("/otp/**").permitAll()
                        .requestMatchers("/user/register", "/user/login", "/user/retrive/**", "/user/retrieve/**", "/user/search/**", "/user/check/**", "/user/public-key/**", "/user/keys/**", "/user/public-key", "/user/keys").permitAll()
                        .requestMatchers("/jwt/refresh", "/jwt/**").permitAll()
                        .requestMatchers("/api/admin/auth/login", "/api/admin/login", "/admin/login").permitAll()
                        .requestMatchers("/api/admin/auth/forgot-password", "/api/admin/forgot-password", "/forgot-password").permitAll()
                        .requestMatchers("/api/admin/auth/reset-password", "/api/admin/reset-password", "/reset-password").permitAll()

                        // 2. Public Static Assets, Media downloads & WebSocket Handshake
                        .requestMatchers("/media/**", "/uploads/**").permitAll()
                        .requestMatchers("/ws/**", "/ws", "/ws-sockjs/**", "/ws-sockjs").permitAll()

                        // 3. Public Health, Error & API Documentation
                        .requestMatchers("/actuator/health", "/actuator/info", "/health", "/api/health").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers("/error").permitAll()

                        // 4. All other endpoints (messages, chats, groups, connections, profile, calls, admin actions) REQUIRE authentication
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(List.of("*"));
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

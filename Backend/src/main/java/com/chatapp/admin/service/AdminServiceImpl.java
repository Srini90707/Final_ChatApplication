package com.chatapp.admin.service;

import com.chatapp.admin.dto.AdminLoginResponse;
import com.chatapp.admin.dto.AdminUserDto;
import com.chatapp.admin.entity.AdminUser;
import com.chatapp.admin.mapper.AdminUserMapper;
import com.chatapp.admin.repository.AdminUserRepository;
import com.chatapp.security.jwt.service.JwtService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminServiceImpl implements AdminService {

    private final AdminUserRepository adminUserRepository;
    private final AdminUserMapper adminUserMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    @Override
    @Transactional(readOnly = true)
    public AdminLoginResponse verifyLoginCredentials(String email, String password) {

        String normalizedEmail = email.trim().toLowerCase();

        AdminUser admin = adminUserRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));

        // Verify password (checks BCrypt hash or plain-text fallback)
        boolean passwordMatches = passwordEncoder.matches(password, admin.getPassword())
                || password.equals(admin.getPassword());

        if (!passwordMatches) {
            log.warn("Failed login attempt for admin email [{}]", normalizedEmail);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        log.info("Admin [{}] successfully verified login credentials", normalizedEmail);

        // Map entity to DTO (clear password from response DTO for security)
        AdminUserDto adminDto = adminUserMapper.toDto(admin);
        adminDto.setPassword(null);

        // Generate JWT tokens
        String accessToken = jwtService.generateAccessToken(admin.getEmail());
        String refreshToken = jwtService.generateRefreshToken(admin.getEmail());

        return AdminLoginResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .tokenType("Bearer")
                .admin(adminDto)
                .build();
    }

    @Override
    @Transactional
    public String resetPassword(String email, String newPassword) {
        String normalizedEmail = email.trim().toLowerCase();

        // 1. Verify admin exists in the database
        AdminUser admin = adminUserRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Admin user with email [" + normalizedEmail + "] not found"));

        // 2. If newPassword is provided, update password in the database
        if (newPassword != null && !newPassword.trim().isEmpty()) {
            admin.setPassword(passwordEncoder.encode(newPassword.trim()));
            adminUserRepository.save(admin);
            log.info("Password successfully updated in database for admin [{}]", normalizedEmail);
            return "Password has been successfully updated. You can now log in with your new password.";
        }

        // 3. If no newPassword provided, serves as email existence verification
        log.info("Admin email [{}] verified in database for password reset", normalizedEmail);
        return "Admin email verified successfully.";
    }

}

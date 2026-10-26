package com.chatapp.admin.controller;

import com.chatapp.admin.dto.AdminLoginResponse;
import com.chatapp.admin.service.AdminService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@Slf4j
@RestController
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

   
    @PostMapping({"/api/admin/auth/login", "/api/admin/login", "/admin/login"})
    public ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, String> payload) {
        String email = payload.get("email");
        String password = payload.get("password");

        log.info("Admin login request received for email: {}", email);

        AdminLoginResponse loginResponse = adminService.verifyLoginCredentials(email, password);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", "Login successful");
        response.put("data", loginResponse);

        // Also expose root-level properties for versatile frontend consumption
        response.put("accessToken", loginResponse.getAccessToken());
        response.put("refreshToken", loginResponse.getRefreshToken());
        response.put("tokenType", loginResponse.getTokenType());
        response.put("admin", loginResponse.getAdmin());

        return ResponseEntity.ok(response);
    }

    /**
     * Admin logout endpoint.
     */
    @PostMapping({"/api/admin/auth/logout", "/api/admin/logout"})
    public ResponseEntity<Map<String, Object>> logout() {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", "Logged out successfully");
        return ResponseEntity.ok(response);
    }



    @PostMapping({"/api/admin/auth/reset-password", "/api/admin/auth/forgot-password", "/reset-password", "/forgot-password"})
    public ResponseEntity<Map<String, Object>> resetPassword(@RequestBody Map<String, String> payload) {
        String email = payload.get("email");
        String newPassword = payload.get("newPassword");
        if (newPassword == null || newPassword.isBlank()) {
            newPassword = payload.get("password");
        }
        log.info("Admin password reset/verification request for email: {}", email);
        String message = adminService.resetPassword(email, newPassword);
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", message);
        return ResponseEntity.ok(response);
    }
}

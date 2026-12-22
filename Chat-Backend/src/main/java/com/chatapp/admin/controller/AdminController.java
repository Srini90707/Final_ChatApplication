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

   
    @PostMapping("/api/admin/auth/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, String> payload,
                                                     jakarta.servlet.http.HttpServletRequest http) {
        String email = payload.get("email");
        String password = payload.get("password");

        AdminLoginResponse loginResponse = adminService.verifyLoginCredentials(email, password, http.getRemoteAddr());

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", "Login successful");
        response.put("data", loginResponse);

        response.put("accessToken", loginResponse.getAccessToken());
        response.put("refreshToken", loginResponse.getRefreshToken());
        response.put("tokenType", loginResponse.getTokenType());
        response.put("admin", loginResponse.getAdmin());

        return ResponseEntity.ok(response);
    }

    /**
     * Admin logout endpoint.
     */
    @PostMapping("/api/admin/auth/logout")
    public ResponseEntity<Map<String, Object>> logout() {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", "Logged out successfully");
        return ResponseEntity.ok(response);
    }

    /** Step 1 of a forgotten password: emails a 6-digit code (same answer for any address). */
    @PostMapping("/api/admin/auth/forgot-password")
    public ResponseEntity<Map<String, Object>> forgotPassword(@RequestBody Map<String, String> payload,
                                                              jakarta.servlet.http.HttpServletRequest http) {
        return ok(adminService.requestPasswordReset(payload.get("email"), http.getRemoteAddr()));
    }

    /** Step 2: the emailed code plus a new password. Public, but useless without the code. */
    @PostMapping("/api/admin/auth/reset-password")
    public ResponseEntity<Map<String, Object>> resetPassword(@RequestBody Map<String, String> payload,
                                                             jakarta.servlet.http.HttpServletRequest http) {
        requireConfirmation(payload);
        return ok(adminService.resetPasswordWithCode(payload.get("email"), payload.get("code"),
                payload.get("newPassword"), http.getRemoteAddr()));
    }

    /** A signed-in admin changes their own password (Settings). */
    @PostMapping("/api/admin/auth/change-password")
    public ResponseEntity<Map<String, Object>> changePassword(@RequestBody Map<String, String> payload,
                                                              java.security.Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.UNAUTHORIZED, "Sign in to change your password");
        }
        requireConfirmation(payload);
        return ok(adminService.changePassword(principal.getName(), payload.get("currentPassword"),
                payload.get("newPassword")));
    }

    private static void requireConfirmation(Map<String, String> payload) {
        String confirm = payload.get("confirmPassword");
        if (confirm != null && !confirm.equals(payload.get("newPassword"))) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "Passwords do not match");
        }
    }

    private static ResponseEntity<Map<String, Object>> ok(String message) {
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", message);
        return ResponseEntity.ok(response);
    }
}

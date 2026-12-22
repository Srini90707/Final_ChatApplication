package com.chatapp.admin.service;

import com.chatapp.admin.dto.AdminLoginResponse;

public interface AdminService {

    /**
     * Checks an admin's email and password. Repeated failures lock the email, and the client IP,
     * for a while (429 with Retry-After).
     */
    AdminLoginResponse verifyLoginCredentials(String email, String password, String clientIp);

    /**
     * Emails a single-use reset code if the address belongs to an admin. Answers the same way
     * either way, so it cannot be used to find out which addresses are admins.
     */
    String requestPasswordReset(String email, String clientIp);

    /** Sets a new password with the emailed code; signs out every existing admin session. */
    String resetPasswordWithCode(String email, String code, String newPassword, String clientIp);

    /** Changes the signed-in admin's own password after checking the current one. */
    String changePassword(String email, String currentPassword, String newPassword);
}

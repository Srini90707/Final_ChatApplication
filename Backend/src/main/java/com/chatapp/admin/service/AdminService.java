package com.chatapp.admin.service;

import com.chatapp.admin.dto.AdminLoginResponse;

public interface AdminService {

    AdminLoginResponse verifyLoginCredentials(String email, String password);

    String resetPassword(String email, String newPassword);
}

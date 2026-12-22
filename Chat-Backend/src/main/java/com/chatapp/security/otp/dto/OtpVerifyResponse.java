package com.chatapp.security.otp.dto;

import lombok.Builder;
import lombok.Value;

/**
 * Answer to a correct code. {@code verificationToken} proves the number was verified: pass it to
 * {@code /user/login} or {@code /user/register}. It is single use, bound to this number, and
 * expires after {@code expiresInSeconds}.
 */
@Value
@Builder
public class OtpVerifyResponse {
    boolean verified;
    String number;
    String verificationToken;
    long expiresInSeconds;
    /** True when an account exists for the number (sign in), false when it must register. */
    boolean userExists;
}

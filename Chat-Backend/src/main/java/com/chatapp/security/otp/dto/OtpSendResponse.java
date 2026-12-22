package com.chatapp.security.otp.dto;

import lombok.Builder;
import lombok.Value;

/** Answer to {@code POST /otp/send}. It never contains the code: only the SMS carries it. */
@Value
@Builder
public class OtpSendResponse {
    boolean success;
    String message;
    /** The number the code was sent to, in canonical +91XXXXXXXXXX form. */
    String number;
    /** Seconds before another code may be requested. */
    long cooldownSeconds;
    /** Seconds the code stays valid. */
    long expiresInSeconds;
}

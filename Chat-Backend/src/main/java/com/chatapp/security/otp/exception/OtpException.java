package com.chatapp.security.otp.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * A failed OTP step, carrying the HTTP status, a stable machine-readable code the app switches on,
 * and, for rate limits, how long the client must wait.
 */
@Getter
public class OtpException extends RuntimeException {

    public enum Code {
        INVALID_PHONE(HttpStatus.BAD_REQUEST),
        INVALID_OTP(HttpStatus.BAD_REQUEST),
        OTP_EXPIRED(HttpStatus.BAD_REQUEST),
        RESEND_COOLDOWN(HttpStatus.TOO_MANY_REQUESTS),
        SEND_LIMIT_REACHED(HttpStatus.TOO_MANY_REQUESTS),
        TOO_MANY_ATTEMPTS(HttpStatus.TOO_MANY_REQUESTS),
        RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS),
        VERIFICATION_REQUIRED(HttpStatus.UNAUTHORIZED),
        PROVIDER_UNAVAILABLE(HttpStatus.BAD_GATEWAY),
        NOT_CONFIGURED(HttpStatus.SERVICE_UNAVAILABLE);

        private final HttpStatus status;

        Code(HttpStatus status) {
            this.status = status;
        }

        public HttpStatus status() {
            return status;
        }
    }

    private final Code code;
    /** Seconds until the client may retry; 0 when not applicable. */
    private final long retryAfterSeconds;
    /** Verification attempts left for the current code; -1 when not applicable. */
    private final int attemptsRemaining;

    public OtpException(Code code, String message) {
        this(code, message, 0, -1);
    }

    public OtpException(Code code, String message, long retryAfterSeconds, int attemptsRemaining) {
        super(message);
        this.code = code;
        this.retryAfterSeconds = Math.max(0, retryAfterSeconds);
        this.attemptsRemaining = attemptsRemaining;
    }
}

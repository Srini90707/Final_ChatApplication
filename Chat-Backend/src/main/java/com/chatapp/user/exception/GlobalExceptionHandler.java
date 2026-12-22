package com.chatapp.user.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(com.chatapp.security.otp.exception.OtpException.class)
    public ResponseEntity<Map<String, Object>> handleOtp(com.chatapp.security.otp.exception.OtpException ex) {
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("error", ex.getMessage());
        body.put("code", ex.getCode().name());
        if (ex.getRetryAfterSeconds() > 0) {
            body.put("retryAfterSeconds", ex.getRetryAfterSeconds());
        }
        if (ex.getAttemptsRemaining() >= 0) {
            body.put("attemptsRemaining", ex.getAttemptsRemaining());
        }
        ResponseEntity.BodyBuilder response = ResponseEntity.status(ex.getCode().status());
        if (ex.getRetryAfterSeconds() > 0) {
            response.header("Retry-After", String.valueOf(ex.getRetryAfterSeconds()));
        }
        return response.body(body);
    }

    /** Keeps the reason (and headers such as Retry-After) of a ResponseStatusException. */
    @ExceptionHandler(org.springframework.web.server.ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> handleResponseStatus(org.springframework.web.server.ResponseStatusException ex) {
        String reason = ex.getReason() == null ? HttpStatus.valueOf(ex.getStatusCode().value()).getReasonPhrase() : ex.getReason();
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("success", false);
        body.put("error", reason);
        body.put("message", reason);
        return ResponseEntity.status(ex.getStatusCode()).headers(ex.getHeaders()).body(body);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgument(IllegalArgumentException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> handleIllegalState(IllegalStateException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleUserNotFound(UserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(UserAlreadyExistsException.class)
    public ResponseEntity<Map<String, String>> handleUserAlreadyExists(UserAlreadyExistsException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(ConnectionException.class)
    public ResponseEntity<Map<String, String>> handleConnectionException(ConnectionException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler({SecurityException.class, org.springframework.security.access.AccessDeniedException.class})
    public ResponseEntity<Map<String, String>> handleAccessDenied(Exception ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", ex.getMessage()));
    }
}

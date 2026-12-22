package com.chatapp.security.otp.controller;

import com.chatapp.security.otp.dto.OtpDto;
import com.chatapp.security.otp.dto.OtpSendResponse;
import com.chatapp.security.otp.dto.OtpVerifyResponse;
import com.chatapp.security.otp.service.OtpService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public phone-verification endpoints (no access token: the user is signing in).
 *
 * <pre>
 * POST /otp/send    {"number":"+919876543210"}                 -> 200 OtpSendResponse
 * POST /otp/verify  {"number":"+919876543210","otp":"123456"}  -> 200 OtpVerifyResponse
 * </pre>
 *
 * Errors answer {@code {"error", "code", "retryAfterSeconds"?, "attemptsRemaining"?}} with 400, 429
 * (plus a Retry-After header), 502 or 503; see OtpException.Code.
 */
@RestController
@RequestMapping("/otp")
@RequiredArgsConstructor
public class OtpController {

    private final OtpService otpService;

    @PostMapping("/send")
    public ResponseEntity<OtpSendResponse> sendOtp(@RequestBody(required = false) OtpDto request,
                                                   HttpServletRequest http) {
        String number = request == null ? null : request.getNumber();
        return ResponseEntity.ok(otpService.sendOtp(number, http.getRemoteAddr()));
    }

    @PostMapping("/verify")
    public ResponseEntity<OtpVerifyResponse> verifyOtp(@RequestBody(required = false) OtpDto request,
                                                       HttpServletRequest http) {
        String number = request == null ? null : request.getNumber();
        String otp = request == null ? null : request.getOtp();
        return ResponseEntity.ok(otpService.verifyOtp(number, otp, http.getRemoteAddr()));
    }
}

package com.chatapp.security.otp.service;

import com.chatapp.security.otp.dto.OtpSendResponse;
import com.chatapp.security.otp.dto.OtpVerifyResponse;

/**
 * Phone verification by SMS code, sent and checked by 2Factor.in.
 *
 * <ol>
 *   <li>{@link #sendOtp}: 2Factor generates the code and texts it; this server keeps only the
 *       2Factor session id.</li>
 *   <li>{@link #verifyOtp}: 2Factor checks the code; a match yields a single-use verification token.</li>
 *   <li>{@link #consumeVerification}: login and register exchange that token, once, for JWTs.</li>
 * </ol>
 *
 * Failures are thrown as {@link com.chatapp.security.otp.exception.OtpException}.
 */
public interface OtpService {

    OtpSendResponse sendOtp(String number, String clientIp);

    OtpVerifyResponse verifyOtp(String number, String otp, String clientIp);

    /**
     * Uses up the verification token issued for {@code number}. Call it inside the sign-in
     * transaction: if the sign-in then fails, the rollback restores the token.
     *
     * @throws com.chatapp.security.otp.exception.OtpException VERIFICATION_REQUIRED when the token
     *         is missing, wrong, expired, already used, or was issued for another number
     */
    void consumeVerification(String number, String verificationToken);

    /** The number in canonical {@code +91XXXXXXXXXX} form; INVALID_PHONE when it is not an Indian mobile. */
    String canonicalNumber(String number);
}

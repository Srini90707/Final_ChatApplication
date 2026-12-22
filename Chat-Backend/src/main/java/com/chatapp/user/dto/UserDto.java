package com.chatapp.user.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserDto {

    private String number;
    private String name;
    /** Accepted on register/login, never serialized: a device push token is nobody else's business. */
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private String fcmToken;
    /**
     * Proof from {@code POST /otp/verify} that the caller owns {@code number}; required on register
     * and login, single use, never serialized.
     */
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private String verificationToken;
    private byte[] profileImage;
    private String publicKey;
}

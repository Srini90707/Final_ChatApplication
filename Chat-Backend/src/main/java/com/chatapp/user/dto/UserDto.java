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
    /**
     * Responses: URL of the profile photo ({@code /avatars/<uuid>.jpg}, relative to the API base URL).
     * Updates: base64 image data (or a data:image/...;base64, URI) to set a new photo, empty string
     * to remove it, or the current URL / null to leave it unchanged.
     */
    private String profileImage;
    private String publicKey;
}

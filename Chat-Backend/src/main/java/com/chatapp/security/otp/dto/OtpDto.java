package com.chatapp.security.otp.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Request body of {@code POST /otp/send} ({@code number}) and {@code POST /otp/verify} (both). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OtpDto {

    private String number;
    private String otp;
}

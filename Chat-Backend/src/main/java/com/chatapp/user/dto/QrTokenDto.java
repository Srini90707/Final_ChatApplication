package com.chatapp.user.dto;

import lombok.*;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QrTokenDto {

    private String token;
    private String userId;
    private String qrLink;
    private boolean instantConnect;
    private boolean revoked;
    private LocalDateTime expiresAt;
    private LocalDateTime createdAt;
}

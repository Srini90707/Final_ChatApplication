package com.chatapp.user.dto;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QrClaimResponseDto {

    private String status; // "CONNECTED", "REQUEST_SENT", "ALREADY_CONNECTED"
    private String connectionId;
    private String targetUserId;
    private String targetUserName;
    private byte[] targetProfileImage;
    private boolean instantConnect;
    private String message;
}

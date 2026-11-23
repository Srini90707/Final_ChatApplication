package com.chatapp.user.service;

import com.chatapp.user.dto.QrClaimResponseDto;
import com.chatapp.user.dto.QrTokenDto;

public interface QrInviteService {

   
    QrTokenDto getOrCreateActiveToken(String userId);

   
    QrTokenDto regenerateToken(String userId);

   
    QrTokenDto updateQrSettings(String userId, boolean instantConnect);

   
    QrClaimResponseDto claimQrToken(String scannerUserId, String token);

   
    void revokeActiveToken(String userId);
}

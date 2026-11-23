package com.chatapp.user.controller;

import com.chatapp.user.dto.QrClaimResponseDto;
import com.chatapp.user.dto.QrTokenDto;
import com.chatapp.user.helper.QrInviteHelper;
import com.chatapp.user.service.QrInviteService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

@RestController
@RequestMapping("/connection/qr")
@RequiredArgsConstructor
public class QrInviteController {

    private final QrInviteService qrInviteService;
    private final QrInviteHelper qrInviteHelper;

    /**
     * GET /connection/qr/my-token
     * Retrieves or generates the user's active QR token.
     */
    @GetMapping("/my-token")
    public ResponseEntity<QrTokenDto> getMyQrToken(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = qrInviteHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(qrInviteService.getOrCreateActiveToken(currentUserId));
    }

    /**
     * POST /connection/qr/regenerate
     * Revokes prior QR code and generates a fresh active token.
     */
    @PostMapping("/regenerate")
    public ResponseEntity<QrTokenDto> regenerateQrToken(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = qrInviteHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(qrInviteService.regenerateToken(currentUserId));
    }

    /**
     * PUT /connection/qr/settings
     * Updates instant-connect mode (true = auto connect, false = send chat request).
     */
    @PutMapping("/settings")
    public ResponseEntity<QrTokenDto> updateQrSettings(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId,
            @RequestBody Map<String, Object> payload
    ) {
        String currentUserId = qrInviteHelper.resolveUserId(principal, userId);
        boolean instantConnect = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("instantConnect", true)));
        return ResponseEntity.ok(qrInviteService.updateQrSettings(currentUserId, instantConnect));
    }

    /**
     * POST /connection/qr/claim
     * Scans and claims another user's QR token to connect.
     */
    @PostMapping("/claim")
    public ResponseEntity<QrClaimResponseDto> claimQrToken(
            Principal principal,
            @RequestBody Map<String, String> payload
    ) {
        String scannerUserId = qrInviteHelper.resolveUserId(principal, payload.get("scannerUserId"));
        return ResponseEntity.ok(qrInviteService.claimQrToken(scannerUserId, payload.get("token")));
    }

    /**
     * DELETE /connection/qr/my-token
     * Revokes the user's active QR code.
     */
    @DeleteMapping("/my-token")
    public ResponseEntity<Map<String, String>> revokeMyQrToken(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = qrInviteHelper.resolveUserId(principal, userId);
        qrInviteService.revokeActiveToken(currentUserId);
        return ResponseEntity.ok(Map.of("status", "success", "message", "QR token revoked"));
    }
}

package com.chatapp.chat.controller;

import com.chatapp.chat.dto.MuteRequestDto;
import com.chatapp.chat.dto.MuteStatusDto;
import com.chatapp.chat.service.ChatMuteService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/chats")
@RequiredArgsConstructor
public class ChatMuteController {

    private final ChatMuteService chatMuteService;

    @PostMapping("/mute")
    public ResponseEntity<MuteStatusDto> muteChat(
            @RequestBody MuteRequestDto request,
            @RequestParam(value = "userId", required = false) String userIdParam,
            Principal principal
    ) {
        String effectiveUserId = (principal != null && principal.getName() != null)
                ? principal.getName()
                : (userIdParam != null ? userIdParam : request.getUserId());

        MuteStatusDto result = chatMuteService.muteChat(effectiveUserId, request);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/unmute")
    public ResponseEntity<MuteStatusDto> unmuteChat(
            @RequestBody(required = false) Map<String, String> body,
            @RequestParam(value = "targetId", required = false) String targetIdParam,
            @RequestParam(value = "userId", required = false) String userIdParam,
            Principal principal
    ) {
        String targetId = targetIdParam;
        if ((targetId == null || targetId.isBlank()) && body != null) {
            targetId = body.get("targetId");
        }

        String effectiveUserId = (principal != null && principal.getName() != null)
                ? principal.getName()
                : (userIdParam != null ? userIdParam : (body != null ? body.get("userId") : null));

        MuteStatusDto result = chatMuteService.unmuteChat(effectiveUserId, targetId);
        return ResponseEntity.ok(result);
    }

    @GetMapping("/mutes")
    public ResponseEntity<List<MuteStatusDto>> getActiveMutes(
            @RequestParam(value = "userId", required = false) String userIdParam,
            Principal principal
    ) {
        String effectiveUserId = (principal != null && principal.getName() != null)
                ? principal.getName()
                : userIdParam;

        List<MuteStatusDto> mutes = chatMuteService.getActiveMutes(effectiveUserId);
        return ResponseEntity.ok(mutes);
    }

    @GetMapping("/{targetId}/mute-status")
    public ResponseEntity<MuteStatusDto> getMuteStatus(
            @PathVariable("targetId") String targetId,
            @RequestParam(value = "userId", required = false) String userIdParam,
            Principal principal
    ) {
        String effectiveUserId = (principal != null && principal.getName() != null)
                ? principal.getName()
                : userIdParam;

        MuteStatusDto status = chatMuteService.getMuteStatus(effectiveUserId, targetId);
        return ResponseEntity.ok(status);
    }
}


package com.chatapp.chat.controller;

import com.chatapp.chat.dto.MuteRequestDto;
import com.chatapp.chat.dto.MuteStatusDto;
import com.chatapp.chat.service.ChatMuteService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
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

    /**
     * The acting user always comes from the JWT. These paths are permitAll, so an expired token
     * reaches here without a principal: answer 401 so the app refreshes its token and retries
     * (previously this failed with 400 and mute/unmute broke until another request refreshed it).
     * Never trust a userId from the request: it let a caller read or change another user's mutes.
     */
    private static String requireUser(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return principal.getName();
    }

    @PostMapping("/mute")
    public ResponseEntity<MuteStatusDto> muteChat(@RequestBody MuteRequestDto request, Principal principal) {
        return ResponseEntity.ok(chatMuteService.muteChat(requireUser(principal), request));
    }

    @PostMapping("/unmute")
    public ResponseEntity<MuteStatusDto> unmuteChat(
            @RequestBody(required = false) Map<String, String> body,
            @RequestParam(value = "targetId", required = false) String targetIdParam,
            Principal principal
    ) {
        String userId = requireUser(principal);
        String targetId = targetIdParam;
        if ((targetId == null || targetId.isBlank()) && body != null) {
            targetId = body.get("targetId");
        }
        if (targetId == null || targetId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "targetId is required");
        }
        return ResponseEntity.ok(chatMuteService.unmuteChat(userId, targetId));
    }

    @GetMapping("/mutes")
    public ResponseEntity<List<MuteStatusDto>> getActiveMutes(Principal principal) {
        return ResponseEntity.ok(chatMuteService.getActiveMutes(requireUser(principal)));
    }

    @GetMapping("/{targetId}/mute-status")
    public ResponseEntity<MuteStatusDto> getMuteStatus(@PathVariable("targetId") String targetId, Principal principal) {
        return ResponseEntity.ok(chatMuteService.getMuteStatus(requireUser(principal), targetId));
    }
}

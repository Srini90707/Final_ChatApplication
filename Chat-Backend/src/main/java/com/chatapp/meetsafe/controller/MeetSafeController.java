package com.chatapp.meetsafe.controller;

import com.chatapp.meetsafe.dto.*;
import com.chatapp.meetsafe.helper.MeetSafeHelper;
import com.chatapp.meetsafe.service.MeetSafeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Optional;

@Slf4j
@RestController
@RequestMapping("/api/v1/meetsafe")
@RequiredArgsConstructor
public class MeetSafeController {

    private final MeetSafeService meetSafeService;
    private final MeetSafeHelper helper;

    @PostMapping("/start")
    public ResponseEntity<MeetSafeSessionDto> startSession(
            @Valid @RequestBody StartMeetSafeRequest request,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        MeetSafeSessionDto created = meetSafeService.startSession(actorId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{sessionId}/location")
    public ResponseEntity<MeetSafeSessionDto> updateLocation(
            @PathVariable("sessionId") String sessionId,
            @Valid @RequestBody UpdateLocationRequest request,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        MeetSafeSessionDto updated = meetSafeService.updateLocation(actorId, sessionId, request);
        return ResponseEntity.ok(updated);
    }

    @PostMapping("/{sessionId}/safe")
    public ResponseEntity<MeetSafeSessionDto> markSafe(
            @PathVariable("sessionId") String sessionId,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        MeetSafeSessionDto updated = meetSafeService.markSafe(actorId, sessionId);
        return ResponseEntity.ok(updated);
    }

    @PostMapping("/{sessionId}/extend")
    public ResponseEntity<MeetSafeSessionDto> extendSession(
            @PathVariable("sessionId") String sessionId,
            @Valid @RequestBody ExtendMeetSafeRequest request,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        MeetSafeSessionDto updated = meetSafeService.extendSession(actorId, sessionId, request);
        return ResponseEntity.ok(updated);
    }

    @PostMapping("/{sessionId}/emergency")
    public ResponseEntity<MeetSafeSessionDto> triggerEmergency(
            @PathVariable("sessionId") String sessionId,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        MeetSafeSessionDto updated = meetSafeService.triggerEmergency(actorId, sessionId);
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/active")
    public ResponseEntity<MeetSafeSessionDto> getActiveSession(
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Optional<MeetSafeSessionDto> activeOpt = meetSafeService.getActiveSession(actorId);
        return activeOpt.map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/{sessionId}")
    public ResponseEntity<MeetSafeSessionDto> getSessionById(
            @PathVariable("sessionId") String sessionId,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        MeetSafeSessionDto dto = meetSafeService.getSessionById(actorId, sessionId);
        return ResponseEntity.ok(dto);
    }

    @DeleteMapping("/{sessionId}")
    public ResponseEntity<MeetSafeSessionDto> cancelSession(
            @PathVariable("sessionId") String sessionId,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        MeetSafeSessionDto cancelled = meetSafeService.cancelSession(actorId, sessionId);
        return ResponseEntity.ok(cancelled);
    }

    @GetMapping("/history")
    public ResponseEntity<Page<MeetSafeSessionDto>> getSessionHistory(
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = helper.resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        int clampedPage = Math.max(page, 0);
        int clampedSize = Math.min(Math.max(size, 1), 100);
        Pageable pageable = PageRequest.of(clampedPage, clampedSize);

        Page<MeetSafeSessionDto> history = meetSafeService.getSessionHistory(actorId, pageable);
        return ResponseEntity.ok(history);
    }
}

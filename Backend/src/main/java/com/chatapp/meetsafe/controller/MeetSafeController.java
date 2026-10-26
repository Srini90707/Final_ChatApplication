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

/**
 * Production-ready REST controller for the Meet Safe safety session ecosystem.
 * Supports starting sessions, real-time GPS telemetry updates, check-in confirmations,
 * duration extensions, emergency triggers, active session queries, and safety session history.
 *
 * All caller ID resolutions and security verifications are delegated to MeetSafeHelper,
 * ensuring clean separation of concerns and maximum throughput.
 */
@Slf4j
@RestController
@RequestMapping({"/api/v1/meetsafe", "/meetsafe"})
@RequiredArgsConstructor
public class MeetSafeController {

    private final MeetSafeService meetSafeService;
    private final MeetSafeHelper helper;

    /**
     * POST /api/v1/meetsafe/start
     * Initiates a new safety session with a designated trusted friend.
     */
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

    /**
     * PUT /api/v1/meetsafe/{sessionId}/location
     * Ingests real-time GPS coordinates and broadcasts them via WebSocket to the trusted friend.
     */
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

    /**
     * POST /api/v1/meetsafe/{sessionId}/safe
     * Initiator confirms safety ("I'm Safe"), ending the session and notifying the friend.
     */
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

    /**
     * POST /api/v1/meetsafe/{sessionId}/extend
     * Extends the session duration by additional minutes.
     */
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

    /**
     * POST /api/v1/meetsafe/{sessionId}/emergency or /sos
     * Panic button: escalates immediately to emergency status and alerts the trusted friend.
     */
    @PostMapping({"/{sessionId}/emergency", "/{sessionId}/sos"})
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

    /**
     * GET /api/v1/meetsafe/active
     * Retrieves the current user's active session (as initiator or trusted friend).
     */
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

    /**
     * GET /api/v1/meetsafe/{sessionId}
     * Retrieves full session details by ID (initiator or trusted friend only).
     */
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

    /**
     * DELETE /api/v1/meetsafe/{sessionId}
     * Cancels an ongoing safety session (initiator only).
     */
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

    /**
     * GET /api/v1/meetsafe/history
     * Retrieves paginated safety session history for the caller.
     */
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

package com.chatapp.user.controller;

import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.dto.DiscoverUserDto;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.service.ConnectionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/connection")
@RequiredArgsConstructor
public class ConnectionController {

    private final ConnectionService connectionService;

    private String resolveUserId(Principal principal, String fallbackId) {
        if (fallbackId != null && !fallbackId.isBlank()) {
            return fallbackId.trim();
        }
        if (principal != null && !"anonymousUser".equalsIgnoreCase(principal.getName()) && !principal.getName().isBlank()) {
            return principal.getName().trim();
        }
        return null;
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgument(IllegalArgumentException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> handleIllegalState(IllegalStateException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", ex.getMessage()));
    }

    /**
     * POST /connection/request
     * Send a connection request to a target phone number.
     * Body: { "targetNumber": "+919876543210", "senderId": "+919876543211" }
     */
    @PostMapping("/request")
    public ResponseEntity<ConnectionDto> sendConnectionRequest(
            @RequestBody Map<String, String> payload,
            Principal principal
    ) {
        String senderId = resolveUserId(principal, payload.get("senderId"));
        String targetNumber = payload.get("targetNumber");

        if (senderId == null || targetNumber == null || targetNumber.isBlank()) {
            return ResponseEntity.badRequest().build();
        }

        ConnectionDto response = connectionService.sendConnectionRequest(senderId, targetNumber);
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    /**
     * POST /connection/accept/{connectionId}
     * Accept a pending incoming connection request.
     */
    @PostMapping("/accept/{connectionId}")
    public ResponseEntity<ConnectionDto> acceptConnectionRequest(
            @PathVariable("connectionId") String connectionId,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        ConnectionDto response = connectionService.acceptConnectionRequest(currentUserId, connectionId);
        return ResponseEntity.ok(response);
    }

    /**
     * POST /connection/reject/{connectionId}
     * Decline an incoming request or cancel an outgoing pending request.
     */
    @PostMapping("/reject/{connectionId}")
    public ResponseEntity<ConnectionDto> rejectConnectionRequest(
            @PathVariable("connectionId") String connectionId,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        ConnectionDto response = connectionService.rejectConnectionRequest(currentUserId, connectionId);
        return ResponseEntity.ok(response);
    }

    /**
     * DELETE /connection/{targetNumber}
     * Unfriend or cancel connection with a target user.
     */
    @DeleteMapping("/{targetNumber}")
    public ResponseEntity<Map<String, String>> removeConnection(
            @PathVariable("targetNumber") String targetNumber,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        connectionService.removeConnection(currentUserId, targetNumber);
        return ResponseEntity.ok(Map.of("status", "success", "message", "Connection removed"));
    }

    /**
     * GET /connection/friends
     * Retrieve all ACCEPTED friends for the authenticated user.
     * Replaces the old /user/all list in the Main Chat view.
     */
    @GetMapping("/friends")
    public ResponseEntity<List<UserDto>> getAcceptedFriends(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        List<UserDto> friends = connectionService.getAcceptedFriends(currentUserId);
        return ResponseEntity.ok(friends);
    }

    /**
     * GET /connection/requests/incoming
     * List all incoming pending requests awaiting response.
     */
    @GetMapping("/requests/incoming")
    public ResponseEntity<List<ConnectionDto>> getIncomingRequests(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        List<ConnectionDto> requests = connectionService.getIncomingPendingRequests(currentUserId);
        return ResponseEntity.ok(requests);
    }

    /**
     * GET /connection/requests/outgoing
     * List all outgoing pending requests sent by the current user.
     */
    @GetMapping("/requests/outgoing")
    public ResponseEntity<List<ConnectionDto>> getOutgoingRequests(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        List<ConnectionDto> requests = connectionService.getOutgoingPendingRequests(currentUserId);
        return ResponseEntity.ok(requests);
    }

    /**
     * GET /connection/requests/count
     * Badge count for pending incoming requests.
     */
    @GetMapping("/requests/count")
    public ResponseEntity<Map<String, Long>> getPendingRequestCount(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        long count = connectionService.getPendingRequestCount(currentUserId);
        return ResponseEntity.ok(Map.of("count", count));
    }

    /**
     * GET /connection/discover
     * List all registered users with their relationship status relative to current user.
     * Used by the new "Discover People" screen.
     */
    @GetMapping("/discover")
    public ResponseEntity<List<DiscoverUserDto>> getDiscoverUsers(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = resolveUserId(principal, userId);
        if (currentUserId == null) {
            return ResponseEntity.badRequest().build();
        }
        List<DiscoverUserDto> users = connectionService.getDiscoverUsers(currentUserId);
        return ResponseEntity.ok(users);
    }
}

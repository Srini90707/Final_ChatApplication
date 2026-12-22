package com.chatapp.user.controller;

import com.chatapp.user.dto.BlockStatusDto;
import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.dto.DiscoverUserDto;
import com.chatapp.user.dto.UserDto;
import com.chatapp.user.helper.ConnectionHelper;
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
    private final ConnectionHelper connectionHelper;

    @PostMapping("/request")
    public ResponseEntity<ConnectionDto> sendConnectionRequest(
            @RequestBody Map<String, String> payload,
            Principal principal
    ) {
        String senderId = connectionHelper.resolveUserId(principal, payload != null ? payload.get("senderId") : null);
        String targetNumber = payload != null ? payload.get("targetNumber") : null;
        ConnectionDto response = connectionService.sendConnectionRequest(senderId, targetNumber);
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    @PostMapping("/accept/{connectionId}")
    public ResponseEntity<ConnectionDto> acceptConnectionRequest(
            @PathVariable("connectionId") String connectionId,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.acceptConnectionRequest(currentUserId, connectionId));
    }

    @PostMapping("/reject/{connectionId}")
    public ResponseEntity<ConnectionDto> rejectConnectionRequest(
            @PathVariable("connectionId") String connectionId,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.rejectConnectionRequest(currentUserId, connectionId));
    }

    @DeleteMapping(value = {"/{targetNumber}", ""})
    public ResponseEntity<Map<String, String>> removeConnection(
            @PathVariable(value = "targetNumber", required = false) String pathTarget,
            @RequestParam(value = "targetNumber", required = false) String paramTarget,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        String targetNumber = connectionHelper.resolveTargetNumber(pathTarget, paramTarget, null);
        connectionService.removeConnection(currentUserId, targetNumber);
        return ResponseEntity.ok(Map.of("status", "success", "message", "Connection removed"));
    }

    @GetMapping("/friends")
    public ResponseEntity<List<UserDto>> getAcceptedFriends(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.getAcceptedFriends(currentUserId));
    }

    @GetMapping("/requests/incoming")
    public ResponseEntity<List<ConnectionDto>> getIncomingRequests(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.getIncomingPendingRequests(currentUserId));
    }

    @GetMapping("/requests/outgoing")
    public ResponseEntity<List<ConnectionDto>> getOutgoingRequests(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.getOutgoingPendingRequests(currentUserId));
    }

    @GetMapping("/requests/count")
    public ResponseEntity<Map<String, Long>> getPendingRequestCount(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(Map.of("count", connectionService.getPendingRequestCount(currentUserId)));
    }

    @GetMapping("/discover")
    public ResponseEntity<List<DiscoverUserDto>> getDiscoverUsers(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.getDiscoverUsers(currentUserId));
    }

    /**
     * GET /connection/discover/page?page=0&size=30&q=...
     * Discover People one page at a time, with server-side search by name or number.
     */
    @GetMapping("/discover/page")
    public ResponseEntity<com.chatapp.user.dto.DiscoverPageDto> getDiscoverPage(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "30") int size
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.getDiscoverPage(currentUserId, query,
                page, Math.min(size, 50)));
    }

    @PostMapping(value = {"/block/{targetNumber}", "/block"})
    public ResponseEntity<ConnectionDto> blockUser(
            @PathVariable(value = "targetNumber", required = false) String pathTarget,
            @RequestParam(value = "targetNumber", required = false) String paramTarget,
            @RequestBody(required = false) Map<String, String> body,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        String targetNumber = connectionHelper.resolveTargetNumber(pathTarget, paramTarget, body);
        return ResponseEntity.ok(connectionService.blockUser(currentUserId, targetNumber));
    }

    @PostMapping(value = {"/unblock/{targetNumber}", "/unblock"})
    public ResponseEntity<ConnectionDto> unblockUser(
            @PathVariable(value = "targetNumber", required = false) String pathTarget,
            @RequestParam(value = "targetNumber", required = false) String paramTarget,
            @RequestBody(required = false) Map<String, String> body,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        String targetNumber = connectionHelper.resolveTargetNumber(pathTarget, paramTarget, body);
        return ResponseEntity.ok(connectionService.unblockUser(currentUserId, targetNumber));
    }

    @GetMapping("/blocked")
    public ResponseEntity<List<UserDto>> getBlockedUsers(
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        return ResponseEntity.ok(connectionService.getBlockedUsers(currentUserId));
    }

    @GetMapping(value = {"/block-status/{targetNumber}", "/block-status"})
    public ResponseEntity<BlockStatusDto> getBlockStatus(
            @PathVariable(value = "targetNumber", required = false) String pathTarget,
            @RequestParam(value = "targetNumber", required = false) String paramTarget,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String currentUserId = connectionHelper.resolveUserId(principal, userId);
        String targetNumber = connectionHelper.resolveTargetNumber(pathTarget, paramTarget, null);
        return ResponseEntity.ok(connectionService.getBlockStatus(currentUserId, targetNumber));
    }
}

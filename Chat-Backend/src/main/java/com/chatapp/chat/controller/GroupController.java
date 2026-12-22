package com.chatapp.chat.controller;

import com.chatapp.chat.dto.*;
import com.chatapp.chat.service.GroupService;
import com.chatapp.user.dto.UserDto;
import com.chatapp.websocket.dto.ChatMessageDto;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/groups")
@RequiredArgsConstructor
public class GroupController {

    private final GroupService groupService;
    private final com.chatapp.chat.e2ee.GroupKeyService groupKeyService;

    /**
     * Helper to resolve active caller ID from Principal or query/header fallback.
     */
    private String resolveUserId(Principal principal, String fallbackId) {
        // The signed-in user always wins: a userId sent by the client is only a fallback for
        // unauthenticated calls (these endpoints require a token, so normally never). Preferring the
        // parameter let any user act as anyone else by passing another number.
        if (principal != null && principal.getName() != null && !principal.getName().isBlank()
                && !"anonymousUser".equalsIgnoreCase(principal.getName())) {
            return principal.getName().trim();
        }
        if (fallbackId != null && !fallbackId.isBlank()) {
            return fallbackId.trim();
        }
        return null;
    }

    /**
     * POST /groups
     * Create a new custom group.
     * Enforces that all invited members must have an ACCEPTED connection with the creator.
     */
    @PostMapping
    public ResponseEntity<GroupDto> createGroup(
            @Valid @RequestBody CreateGroupRequest request,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String fallback = (userId != null && !userId.isBlank()) ? userId : request.getCreatorId();
        String actorId = resolveUserId(principal, fallback);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        GroupDto group = groupService.createGroup(request, actorId);
        return ResponseEntity.status(HttpStatus.CREATED).body(group);
    }

    /**
     * GET /groups
     * Retrieve all groups that the caller belongs to.
     */
    @GetMapping
    public ResponseEntity<List<GroupDto>> getUserGroups(
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        List<GroupDto> groups = groupService.getUserGroups(actorId);
        return ResponseEntity.ok(groups);
    }

    /**
     * GET /groups/{groupId}
     * Get details and participant roster for a group.
     */
    @GetMapping("/{groupId}")
    public ResponseEntity<GroupDto> getGroupById(
            @PathVariable String groupId,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        GroupDto group = groupService.getGroupById(groupId, actorId);
        return ResponseEntity.ok(group);
    }

    /**
     * POST /groups/{groupId}/members
     * Add member(s) to an existing group.
     * Requires caller to be an ADMIN, and added users must be ACCEPTED friends.
     */
    @PostMapping("/{groupId}/members")
    public ResponseEntity<GroupDto> addMembers(
            @PathVariable String groupId,
            @Valid @RequestBody AddGroupMembersRequest request,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        GroupDto updated = groupService.addMembers(groupId, request, actorId);
        return ResponseEntity.ok(updated);
    }

    /**
     * DELETE /groups/{groupId}/members/{targetUserId}
     * Remove member (admin kick) or leave group (targetUserId == actorId).
     */
    @DeleteMapping("/{groupId}/members/{targetUserId}")
    public ResponseEntity<Void> removeMember(
            @PathVariable String groupId,
            @PathVariable String targetUserId,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        groupService.removeMember(groupId, targetUserId, actorId);
        return ResponseEntity.noContent().build();
    }

    /**
     * PATCH /groups/{groupId}
     * Update group profile (name, description, avatar). Requires ADMIN role.
     */
    @PatchMapping("/{groupId}")
    public ResponseEntity<GroupDto> updateGroup(
            @PathVariable String groupId,
            @Valid @RequestBody UpdateGroupRequest request,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        GroupDto updated = groupService.updateGroup(groupId, request, actorId);
        return ResponseEntity.ok(updated);
    }

    /**
     * GET /groups/{groupId}/candidates
     * Get caller's ACCEPTED friends who are NOT currently members of this group.
     * Directly powers the member picker to show only eligible people.
     */
    @GetMapping("/{groupId}/candidates")
    public ResponseEntity<List<UserDto>> getEligibleCandidates(
            @PathVariable String groupId,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        List<UserDto> candidates = groupService.getEligibleCandidates(groupId, actorId);
        return ResponseEntity.ok(candidates);
    }

    /**
     * GET /groups/{groupId}/messages
     * Retrieve paginated chat history for the group.
     */
    @GetMapping("/{groupId}/messages")
    public ResponseEntity<Page<ChatMessageDto>> getGroupMessages(
            @PathVariable String groupId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "50") int size,
            @RequestParam(value = "userId", required = false) String userId,
            Principal principal
    ) {
        String actorId = resolveUserId(principal, userId);
        if (actorId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Page<ChatMessageDto> messages = groupService.getGroupMessages(groupId, page, size, actorId);
        return ResponseEntity.ok(messages);
    }

    /**
     * DELETE /groups/{groupId}/messages
     * "Clear chat" for the caller only. Uses the authenticated user, never a request parameter,
     * so nobody can clear a chat on behalf of someone else.
     */
    @DeleteMapping("/{groupId}/messages")
    public ResponseEntity<Map<String, Object>> clearGroupChat(@PathVariable String groupId, Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()
                || "anonymousUser".equalsIgnoreCase(principal.getName())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        int hidden = groupService.clearGroupChatForUser(groupId, principal.getName());
        return ResponseEntity.ok(Map.of("status", "success", "clearedCount", hidden));
    }

    private String requireCaller(Principal principal) {
        String caller = resolveUserId(principal, null);
        if (caller == null) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return caller;
    }

    /**
     * GET /groups/{groupId}/keys
     * The caller's sealed copies of the group key (every epoch they were a member for), the current
     * epoch, whether a new key is required, and the members' public keys for sealing a new one.
     */
    @GetMapping("/{groupId}/keys")
    public ResponseEntity<com.chatapp.chat.e2ee.GroupKeyService.KeyBundle> getGroupKeys(
            @PathVariable String groupId, Principal principal) {
        return ResponseEntity.ok()
                .cacheControl(org.springframework.http.CacheControl.noStore())
                .body(groupKeyService.getBundle(groupId, requireCaller(principal)));
    }

    /**
     * POST /groups/{groupId}/keys
     * Publishes a new key epoch sealed to every current member. 409 when another member rotated
     * first or the member list changed: reload the bundle and retry.
     */
    @PostMapping("/{groupId}/keys")
    public ResponseEntity<com.chatapp.chat.e2ee.GroupKeyService.KeyBundle> rotateGroupKey(
            @PathVariable String groupId,
            @RequestBody com.chatapp.chat.e2ee.GroupKeyService.RotateRequest request,
            Principal principal) {
        return ResponseEntity.ok(groupKeyService.rotate(groupId, requireCaller(principal), request));
    }
}

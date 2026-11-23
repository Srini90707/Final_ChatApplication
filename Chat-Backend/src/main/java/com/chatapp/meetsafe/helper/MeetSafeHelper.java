package com.chatapp.meetsafe.helper;

import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.meetsafe.dto.MeetSafeSessionDto;
import com.chatapp.meetsafe.entity.MeetSafeSession;
import com.chatapp.meetsafe.mapper.MeetSafeMapper;
import com.chatapp.meetsafe.repository.MeetSafeSessionRepository;
import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.entity.User;
import com.chatapp.user.exception.UserNotFoundException;
import com.chatapp.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Production-grade helper component encapsulating session lookups, participant authorization,
 * caller ID resolution, user profile caching for high-speed response times, WebSocket broadcasting,
 * and FCM notification dispatch for Meet Safe.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MeetSafeHelper {

    private final MeetSafeSessionRepository repository;
    private final MeetSafeMapper mapper;
    private final UserRepository userRepository;
    private final PushNotificationService pushNotificationService;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * In-memory cache for user profile snippets (name and avatar).
     * Drastically boosts response time for high-frequency location pings and paginated history
     * by preventing repetitive N+1 database queries and large blob re-fetching.
     */
    private final ConcurrentMap<String, UserProfileSnippet> profileCache = new ConcurrentHashMap<>();

    public record UserProfileSnippet(String name, byte[] profileImage) {}

    /**
     * Resolves authenticated caller ID from Spring Security's Principal,
     * falling back to the explicitly supplied parameter (for testing/backward compatibility).
     */
    public String resolveUserId(Principal principal, String fallbackId) {
        if (principal != null && !"anonymousUser".equalsIgnoreCase(principal.getName()) && !principal.getName().isBlank()) {
            return principal.getName().trim();
        }
        if (fallbackId != null && !fallbackId.isBlank()) {
            return fallbackId.trim();
        }
        return null;
    }

    /**
     * Resolves an existing safety session by ID or throws an IllegalArgumentException.
     */
    public MeetSafeSession findSessionOrThrow(String sessionId) {
        return repository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Meet Safe session not found with ID: " + sessionId));
    }

    /**
     * Finds a user by normalized phone number or throws UserNotFoundException.
     */
    public User findUserOrThrow(String identifier) {
        return userRepository.findByPhoneNormalized(identifier)
                .orElseThrow(() -> new UserNotFoundException("User not found with ID: " + identifier));
    }

    /**
     * Finds a user by normalized phone number optionally.
     */
    public Optional<User> findUser(String identifier) {
        return userRepository.findByPhoneNormalized(identifier);
    }

    /**
     * Validates that the executing actor is the original session initiator.
     */
    public void validateInitiator(MeetSafeSession session, String actorId) {
        if (!actorId.equalsIgnoreCase(session.getUserId())) {
            throw new SecurityException("Only the meeting initiator is authorized to perform this action.");
        }
    }

    /**
     * Validates that the executing actor is either the initiator or the designated trusted friend.
     */
    public void validateParticipant(MeetSafeSession session, String actorId) {
        if (!actorId.equalsIgnoreCase(session.getUserId()) && !actorId.equalsIgnoreCase(session.getTrustedFriendId())) {
            throw new SecurityException("You do not have access to this safety session.");
        }
    }

    /**
     * Validates that the safety session is still active and has not terminated.
     */
    public void validateActive(MeetSafeSession session) {
        if (session.isEnded()) {
            throw new IllegalStateException("Cannot perform this action on an ended session.");
        }
    }

    /**
     * Retrieves or fetches a cached user profile snippet.
     * Prevents database bottlenecks during high-frequency location updates.
     */
    public UserProfileSnippet resolveUserProfile(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            return null;
        }
        String cleanId = UserIdNormaliser.normalise(identifier);
        return profileCache.computeIfAbsent(cleanId, id ->
                userRepository.findByPhoneNormalized(id)
                        .map(u -> new UserProfileSnippet(u.getName(), u.getProfileImage()))
                        .orElse(new UserProfileSnippet(id, null))
        );
    }

    /**
     * Converts a MeetSafeSession entity into an enriched DTO with cached user details.
     */
    public MeetSafeSessionDto toEnrichedDto(MeetSafeSession session, String requestingUserId) {
        MeetSafeSessionDto dto = mapper.toDto(session);
        dto.setIsInitiator(requestingUserId != null && requestingUserId.equalsIgnoreCase(session.getUserId()));

        UserProfileSnippet initiator = resolveUserProfile(session.getUserId());
        if (initiator != null) {
            dto.setUserName(initiator.name());
            dto.setUserProfileImage(initiator.profileImage());
        }

        UserProfileSnippet friend = resolveUserProfile(session.getTrustedFriendId());
        if (friend != null) {
            dto.setTrustedFriendName(friend.name());
            dto.setTrustedFriendProfileImage(friend.profileImage());
        }

        return dto;
    }

    /**
     * Converts a MeetSafeSession entity into an enriched DTO using pre-fetched user entities.
     * Also seeds the in-memory profile cache for subsequent requests.
     */
    public MeetSafeSessionDto toEnrichedDto(MeetSafeSession session, String requestingUserId, User initiator, User friend) {
        MeetSafeSessionDto dto = mapper.toDto(session);
        dto.setIsInitiator(requestingUserId != null && requestingUserId.equalsIgnoreCase(session.getUserId()));

        if (initiator != null) {
            dto.setUserName(initiator.getName());
            dto.setUserProfileImage(initiator.getProfileImage());
            if (session.getUserId() != null) {
                profileCache.put(UserIdNormaliser.normalise(session.getUserId()),
                        new UserProfileSnippet(initiator.getName(), initiator.getProfileImage()));
            }
        }
        if (friend != null) {
            dto.setTrustedFriendName(friend.getName());
            dto.setTrustedFriendProfileImage(friend.getProfileImage());
            if (session.getTrustedFriendId() != null) {
                profileCache.put(UserIdNormaliser.normalise(session.getTrustedFriendId()),
                        new UserProfileSnippet(friend.getName(), friend.getProfileImage()));
            }
        }

        return dto;
    }

    /**
     * Broadcasts the updated session DTO over STOMP WebSocket topic /topic/meetsafe.{sessionId}
     */
    public void broadcastSessionUpdate(String sessionId, MeetSafeSessionDto dto) {
        try {
            messagingTemplate.convertAndSend("/topic/meetsafe." + sessionId, dto);
        } catch (Exception e) {
            log.warn("Failed to broadcast Meet Safe update to WebSocket topic: {}", e.getMessage());
        }
    }

    /**
     * Notifies the trusted friend that a new Meet Safe session has been started.
     */
    public void notifySessionStarted(MeetSafeSession session, String initiatorName) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        pushNotificationService.sendMeetSafeNotification(
                session.getTrustedFriendId(),
                "🛡️ Meet Safe Started",
                displayName + " started a Meet Safe session with you.",
                session.getId(),
                "START",
                Map.of("initiatorId", session.getUserId(), "durationMinutes", String.valueOf(session.getDurationMinutes()))
        );
    }

    /**
     * Notifies the trusted friend that the initiator has confirmed they are safe.
     */
    public void notifyMarkedSafe(MeetSafeSession session, String initiatorName) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        pushNotificationService.sendMeetSafeNotification(
                session.getTrustedFriendId(),
                "🛡️ Friend is Safe",
                displayName + " has confirmed they are safe. Session ended.",
                session.getId(),
                "SAFE",
                Map.of("sessionId", session.getId())
        );
    }

    /**
     * Notifies the trusted friend that the initiator extended the meeting duration.
     */
    public void notifySessionExtended(MeetSafeSession session, String initiatorName, int additionalMinutes) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        pushNotificationService.sendMeetSafeNotification(
                session.getTrustedFriendId(),
                "🛡️ Meeting Extended",
                displayName + " extended their Meet Safe session by " + additionalMinutes + " mins.",
                session.getId(),
                "EXTEND",
                Map.of("newCheckinExpectedAt", session.getCheckinExpectedAt().toString())
        );
    }

    /**
     * Prompts the meeting initiator to confirm their safety at meeting conclusion.
     */
    public void notifyUserCheckinPrompt(MeetSafeSession session) {
        pushNotificationService.sendMeetSafeNotification(
                session.getUserId(),
                "🛡️ Are you okay?",
                "Your meeting duration has ended. Please tap to confirm you are safe within 5 minutes.",
                session.getId(),
                "CHECKIN_PROMPT",
                Map.of("deadline", session.getCheckinDeadline().toString())
        );
    }

    /**
     * Dispatches an emergency push notification with location telemetry to the trusted friend.
     */
    public void dispatchEmergencyAlert(MeetSafeSession session, String initiatorName) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        Map<String, String> alertData = new HashMap<>();
        alertData.put("sessionId", session.getId());
        if (session.getLastLatitude() != null && session.getLastLongitude() != null) {
            alertData.put("latitude", String.valueOf(session.getLastLatitude()));
            alertData.put("longitude", String.valueOf(session.getLastLongitude()));
        }

        pushNotificationService.sendMeetSafeNotification(
                session.getTrustedFriendId(),
                "🚨 MISSED SAFETY CHECK-IN",
                "URGENT: " + displayName + " missed their safety check-in! Last known location is attached.",
                session.getId(),
                "EMERGENCY",
                alertData
        );
    }
}

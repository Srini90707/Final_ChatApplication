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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.security.Principal;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Session lookups, participant authorization, caller resolution, real-time delivery and push
 * dispatch for Meet Safe.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MeetSafeHelper {

    /** Per-user STOMP queue that carries every session update to both participants. */
    public static final String USER_QUEUE = "/queue/meetsafe";

    private final MeetSafeSessionRepository repository;
    private final MeetSafeMapper mapper;
    private final UserRepository userRepository;
    private final PushNotificationService pushNotificationService;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * The caller is always the authenticated principal. A client-supplied user id is never trusted:
     * honouring it would let anyone act on (or read the location of) somebody else's session.
     */
    public String resolveUserId(Principal principal, String ignoredClientUserId) {
        if (principal == null || principal.getName() == null) {
            return null;
        }
        String name = principal.getName().trim();
        return name.isEmpty() || "anonymousUser".equalsIgnoreCase(name) ? null : name;
    }

    public MeetSafeSession findSessionOrThrow(String sessionId) {
        return repository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Meet Safe session not found."));
    }

    /** Loads the session with a row lock, for actions that change it. */
    public MeetSafeSession findSessionForUpdateOrThrow(String sessionId) {
        return repository.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Meet Safe session not found."));
    }

    public User findUserOrThrow(String identifier) {
        return userRepository.findByPhoneNormalized(identifier)
                .orElseThrow(() -> new UserNotFoundException("User not found."));
    }

    public Optional<User> findUser(String identifier) {
        return userRepository.findByPhoneNormalized(identifier);
    }

    public void validateInitiator(MeetSafeSession session, String actorId) {
        if (!sameUser(actorId, session.getUserId())) {
            throw new SecurityException("Only the meeting initiator is authorized to perform this action.");
        }
    }

    public void validateParticipant(MeetSafeSession session, String actorId) {
        if (!isParticipant(session, actorId)) {
            throw new SecurityException("You do not have access to this safety session.");
        }
    }

    public boolean isParticipant(MeetSafeSession session, String actorId) {
        return sameUser(actorId, session.getUserId()) || sameUser(actorId, session.getTrustedFriendId());
    }

    public void validateActive(MeetSafeSession session) {
        if (session.isEnded()) {
            throw new IllegalStateException("This Meet Safe session has already ended.");
        }
    }

    private static boolean sameUser(String a, String b) {
        if (a == null || b == null) return false;
        return UserIdNormaliser.normalise(a).equalsIgnoreCase(UserIdNormaliser.normalise(b));
    }

    /** DTO as seen by {@code viewerId} (isInitiator differs between the two participants). */
    public MeetSafeSessionDto toEnrichedDto(MeetSafeSession session, String viewerId) {
        return toEnrichedDto(session, viewerId,
                findUser(session.getUserId()).orElse(null),
                findUser(session.getTrustedFriendId()).orElse(null));
    }

    public MeetSafeSessionDto toEnrichedDto(MeetSafeSession session, String viewerId, User initiator, User friend) {
        MeetSafeSessionDto dto = mapper.toDto(session);
        dto.setIsInitiator(sameUser(viewerId, session.getUserId()));
        dto.setUserName(initiator != null ? initiator.getName() : session.getUserId());
        dto.setTrustedFriendName(friend != null ? friend.getName() : session.getTrustedFriendId());
        return dto;
    }

    /**
     * Sends the session's new state to both participants' private queues, once the change is
     * committed (a rolled-back change is never announced, and a client that refetches on the
     * update always reads the new state).
     */
    public void broadcastSessionUpdate(MeetSafeSession session) {
        User initiator = findUser(session.getUserId()).orElse(null);
        User friend = findUser(session.getTrustedFriendId()).orElse(null);
        MeetSafeSessionDto forInitiator = toEnrichedDto(session, session.getUserId(), initiator, friend);
        MeetSafeSessionDto forFriend = toEnrichedDto(session, session.getTrustedFriendId(), initiator, friend);
        afterCommit(() -> {
            send(initiator, session.getUserId(), forInitiator);
            send(friend, session.getTrustedFriendId(), forFriend);
        });
    }

    private void send(User user, String fallbackId, MeetSafeSessionDto dto) {
        // The STOMP principal is the number the user registered with (the JWT subject).
        String target = user != null && user.getNumber() != null ? user.getNumber() : fallbackId;
        try {
            messagingTemplate.convertAndSendToUser(target, USER_QUEUE, dto);
        } catch (Exception e) {
            log.warn("Failed to deliver Meet Safe update for session [{}]: {}", dto.getId(), e.getMessage());
        }
    }

    private static void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    public void notifySessionStarted(MeetSafeSession session, String initiatorName) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        push(session.getTrustedFriendId(),
                "🛡️ Meet Safe Started",
                displayName + " started a Meet Safe session with you.",
                session.getId(),
                "START",
                Map.of("initiatorId", session.getUserId(), "durationMinutes", String.valueOf(session.getDurationMinutes())));
    }

    public void notifyMarkedSafe(MeetSafeSession session, String initiatorName) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        push(session.getTrustedFriendId(),
                "🛡️ Friend is Safe",
                displayName + " has confirmed they are safe. Session ended.",
                session.getId(),
                "SAFE",
                Map.of("sessionId", session.getId()));
    }

    public void notifySessionExtended(MeetSafeSession session, String initiatorName, int additionalMinutes) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        push(session.getTrustedFriendId(),
                "🛡️ Meeting Extended",
                displayName + " extended their Meet Safe session by " + additionalMinutes + " mins.",
                session.getId(),
                "EXTEND",
                Map.of("newCheckinExpectedAt", session.getCheckinExpectedAt().toString()));
    }

    public void notifySessionCancelled(MeetSafeSession session, String initiatorName) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        push(session.getTrustedFriendId(),
                "🛡️ Meet Safe Cancelled",
                displayName + " cancelled their Meet Safe session.",
                session.getId(),
                "CANCEL",
                Map.of("sessionId", session.getId()));
    }

    public void notifyUserCheckinPrompt(MeetSafeSession session) {
        push(session.getUserId(),
                "🛡️ Are you okay?",
                "Your meeting duration has ended. Please tap to confirm you are safe within 5 minutes.",
                session.getId(),
                "CHECKIN_PROMPT",
                Map.of("deadline", session.getCheckinDeadline().toString()));
    }

    /**
     * Emergency alert with the last known location to the trusted friend.
     *
     * @param manual true when the user pressed SOS, false when the check-in was missed
     */
    public void dispatchEmergencyAlert(MeetSafeSession session, String initiatorName, boolean manual) {
        String displayName = initiatorName != null ? initiatorName : session.getUserId();
        Map<String, String> alertData = new HashMap<>();
        alertData.put("sessionId", session.getId());
        if (session.getLastLatitude() != null && session.getLastLongitude() != null) {
            alertData.put("latitude", String.valueOf(session.getLastLatitude()));
            alertData.put("longitude", String.valueOf(session.getLastLongitude()));
        }
        String title = manual ? "🚨 SOS FROM " + displayName.toUpperCase() : "🚨 MISSED SAFETY CHECK-IN";
        String body = manual
                ? "URGENT: " + displayName + " pressed SOS and needs help. Last known location is attached."
                : "URGENT: " + displayName + " missed their safety check-in! Last known location is attached.";
        push(session.getTrustedFriendId(), title, body, session.getId(), "EMERGENCY", alertData);
    }

    public void notifyEmergencyRaisedByFriend(MeetSafeSession session, String friendName) {
        String displayName = friendName != null ? friendName : session.getTrustedFriendId();
        push(session.getUserId(),
                "🚨 Emergency alert raised",
                displayName + " raised an emergency alert for your Meet Safe session. Open the app and confirm you are safe.",
                session.getId(),
                "EMERGENCY",
                Map.of("sessionId", session.getId()));
    }

    /** Push after commit, so an alert is never sent for a change that was rolled back. */
    private void push(String recipient, String title, String body, String sessionId, String eventType,
                      Map<String, String> data) {
        afterCommit(() -> pushNotificationService.sendMeetSafeNotification(recipient, title, body, sessionId, eventType, data));
    }
}

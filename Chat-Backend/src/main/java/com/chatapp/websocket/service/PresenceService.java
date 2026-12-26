package com.chatapp.websocket.service;

import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.repository.UserConnectionRepository;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Tracks which users have a live WebSocket session and tells their contacts when that changes.
 *
 * Scale: presence used to be broadcast on /topic/presence to every connected user, so each
 * connect/disconnect cost one frame per online user (quadratic: with 10K users reconnecting on
 * network changes that is tens of thousands of frames per second, and it exposed everyone's online
 * state to everyone). Now each change goes only to the user's accepted contacts that are online,
 * on /user/queue/presence, so the cost is proportional to the size of one contact list.
 *
 * A disconnect is announced only after OFFLINE_GRACE_MS: phones drop and re-open the socket on
 * every network switch, and those blips no longer cost two fan-outs or make the dot flicker.
 * Contact lookups (a database query) and fan-out run on a small dedicated pool, never on the
 * WebSocket inbound thread.
 */
@Slf4j
@Service
public class PresenceService {

    static final long OFFLINE_GRACE_MS = 5_000;
    private static final String PRESENCE_QUEUE = "/queue/presence";

    private final SimpMessagingTemplate messagingTemplate;
    private final UserConnectionRepository connectionRepository;

    /** Principal name -> live session ids. */
    private final Map<String, Set<String>> userSessions = new ConcurrentHashMap<>();
    private final Map<String, String> sessionToUser = new ConcurrentHashMap<>();
    /**
     * Normalised (last 10 digits) id -> principal names used by that user's sessions. The principal
     * is the number exactly as registered ("+91...", "91...", 10 digits), while stored ids
     * (group members, connections) are normalised, so this is how a stored id finds its sessions.
     */
    private final Map<String, Set<String>> principalsByNumber = new ConcurrentHashMap<>();
    private final Map<String, String> lastSeenMap = new ConcurrentHashMap<>();
    private final Map<String, ScheduledFuture<?>> pendingOffline = new ConcurrentHashMap<>();

    private final ScheduledExecutorService executor = Executors.newScheduledThreadPool(2, r -> {
        Thread t = new Thread(r, "presence-");
        t.setDaemon(true);
        return t;
    });

    public PresenceService(SimpMessagingTemplate messagingTemplate, UserConnectionRepository connectionRepository) {
        this.messagingTemplate = messagingTemplate;
        this.connectionRepository = connectionRepository;
    }

    @PreDestroy
    void shutdown() {
        executor.shutdownNow();
    }

    public void userConnected(String userId, String sessionId) {
        if (userId == null || userId.isBlank() || sessionId == null) return;
        sessionToUser.put(sessionId, userId);
        String number = UserIdNormaliser.normalise(userId);
        if (number != null && !number.isBlank()) {
            principalsByNumber.computeIfAbsent(number, k -> ConcurrentHashMap.newKeySet()).add(userId);
        }
        boolean[] firstSession = {false};
        userSessions.compute(userId, (k, set) -> {
            Set<String> sessions = set != null ? set : ConcurrentHashMap.newKeySet();
            firstSession[0] = sessions.isEmpty();
            sessions.add(sessionId);
            return sessions;
        });
        boolean wasOffline = firstSession[0];

        ScheduledFuture<?> pending = pendingOffline.remove(userId);
        if (pending != null && pending.cancel(false)) {
            // Reconnected within the grace period: contacts never saw them go offline.
            return;
        }
        if (wasOffline) {
            executor.execute(() -> notifyContacts(userId, true));
        }
    }

    public void userDisconnected(String sessionId) {
        if (sessionId == null) return;
        String userId = sessionToUser.remove(sessionId);
        if (userId == null) return;

        boolean[] lastSession = {false};
        userSessions.computeIfPresent(userId, (k, set) -> {
            set.remove(sessionId);
            lastSession[0] = set.isEmpty();
            return set;
        });
        if (!lastSession[0]) return;

        ScheduledFuture<?> task = executor.schedule(() -> {
            pendingOffline.remove(userId);
            // Atomic: a reconnect racing with this check keeps its session entry.
            boolean[] wentOffline = {false};
            userSessions.computeIfPresent(userId, (k, set) -> {
                if (set.isEmpty()) {
                    wentOffline[0] = true;
                    return null;
                }
                return set;
            });
            if (!wentOffline[0]) return;
            lastSeenMap.put(userId, Instant.now().toString());
            notifyContacts(userId, false);
        }, OFFLINE_GRACE_MS, TimeUnit.MILLISECONDS);
        ScheduledFuture<?> previous = pendingOffline.put(userId, task);
        if (previous != null) previous.cancel(false);
    }

    /**
     * Distinct users with at least one live WebSocket session right now (admin dashboard). One user
     * signed in on two devices, or under two number formats, counts once.
     */
    public int onlineUserCount() {
        Set<String> online = new HashSet<>();
        userSessions.forEach((principal, sessions) -> {
            if (!sessions.isEmpty()) {
                String number = UserIdNormaliser.normalise(principal);
                online.add(number == null || number.isBlank() ? principal : number);
            }
        });
        return online.size();
    }

    public boolean isOnline(String userId) {
        return !onlinePrincipals(userId).isEmpty();
    }

    /** Principal names with a live session for this user id, in any number format. */
    public Set<String> onlinePrincipals(String userId) {
        if (userId == null || userId.isBlank()) return Set.of();
        Set<String> result = new HashSet<>();
        if (hasSessions(userId)) result.add(userId);
        Set<String> principals = principalsByNumber.get(UserIdNormaliser.normalise(userId));
        if (principals != null) {
            for (String principal : principals) {
                if (hasSessions(principal)) result.add(principal);
            }
        }
        return result;
    }

    private boolean hasSessions(String principal) {
        Set<String> sessions = userSessions.get(principal);
        return sessions != null && !sessions.isEmpty();
    }

    public String getLastSeen(String userId) {
        return lastSeenMap.get(userId);
    }

    private void notifyContacts(String userId, boolean isOnline) {
        try {
            String me = UserIdNormaliser.normalise(userId);
            if (me == null || me.isBlank()) return;
            List<UserConnection> accepted = connectionRepository.findAllAcceptedForUser(me);
            if (accepted.isEmpty()) return;

            Map<String, Object> payload = Map.of(
                    "userId", userId,
                    "isOnline", isOnline,
                    "lastSeenAt", lastSeenMap.getOrDefault(userId, Instant.now().toString())
            );
            Set<String> sent = new HashSet<>();
            for (UserConnection c : accepted) {
                String other = me.equals(UserIdNormaliser.normalise(c.getSenderId())) ? c.getReceiverId() : c.getSenderId();
                // Only contacts with a live session: nobody else could receive it anyway.
                for (String principal : onlinePrincipals(other)) {
                    if (sent.add(principal)) {
                        messagingTemplate.convertAndSendToUser(principal, PRESENCE_QUEUE, payload);
                    }
                }
            }
        } catch (Exception e) {
            log.debug("Presence update for {} not delivered: {}", userId, e.getMessage());
        }
    }
}

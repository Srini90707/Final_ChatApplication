package com.chatapp.websocket.service;

import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class PresenceService {

    private final SimpMessagingTemplate messagingTemplate;

    private final Map<String, Set<String>> userSessions = new ConcurrentHashMap<>();
    private final Map<String, String> sessionToUser = new ConcurrentHashMap<>();
    private final Map<String, String> lastSeenMap = new ConcurrentHashMap<>();

    public void userConnected(String userId, String sessionId) {
        if (userId == null || userId.isBlank() || sessionId == null) return;
        sessionToUser.put(sessionId, userId);
        Set<String> sessions = userSessions.computeIfAbsent(userId, k -> ConcurrentHashMap.newKeySet());
        boolean wasOffline = sessions.isEmpty();
        sessions.add(sessionId);

        if (wasOffline) {
            broadcastPresence(userId, true);
        }
    }

    public void userDisconnected(String sessionId) {
        if (sessionId == null) return;
        String userId = sessionToUser.remove(sessionId);
        if (userId == null) return;

        Set<String> sessions = userSessions.get(userId);
        if (sessions != null) {
            sessions.remove(sessionId);
            if (sessions.isEmpty()) {
                userSessions.remove(userId);
                lastSeenMap.put(userId, Instant.now().toString());
                broadcastPresence(userId, false);
            }
        }
    }

    public boolean isOnline(String userId) {
        if (userId == null) return false;
        Set<String> sessions = userSessions.get(userId);
        return sessions != null && !sessions.isEmpty();
    }

    public String getLastSeen(String userId) {
        return lastSeenMap.get(userId);
    }

    private void broadcastPresence(String userId, boolean isOnline) {
        Map<String, Object> payload = Map.of(
                "userId", userId,
                "isOnline", isOnline,
                "lastSeenAt", lastSeenMap.getOrDefault(userId, Instant.now().toString())
        );
        messagingTemplate.convertAndSend("/topic/presence", payload);
    }
}

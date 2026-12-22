package com.chatapp.websocket.service;

import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.repository.UserConnectionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PresenceServiceTest {

    private static final String ALICE = "+919000000001"; // registered with country code
    private static final String BOB = "9000000002";
    private static final String STRANGER = "9000000003";

    private SimpMessagingTemplate template;
    private PresenceService presence;

    @BeforeEach
    void setUp() {
        template = mock(SimpMessagingTemplate.class);
        UserConnectionRepository connections = mock(UserConnectionRepository.class);
        UserConnection aliceBob = new UserConnection();
        aliceBob.setSenderId("9000000001");
        aliceBob.setReceiverId(BOB);
        when(connections.findAllAcceptedForUser(anyString())).thenReturn(List.of());
        when(connections.findAllAcceptedForUser("9000000001")).thenReturn(List.of(aliceBob));
        when(connections.findAllAcceptedForUser(BOB)).thenReturn(List.of(aliceBob));
        presence = new PresenceService(template, connections);
    }

    private static Map<String, Object> isFor(String user, boolean online) {
        return argThat((Map<String, Object> m) -> user.equals(m.get("userId")) && Boolean.valueOf(online).equals(m.get("isOnline")));
    }

    @Test
    void onlineGoesOnlyToConnectedContactsNeverToEveryone() {
        presence.userConnected(BOB, "s-bob");
        presence.userConnected(STRANGER, "s-stranger");
        presence.userConnected(ALICE, "s-alice");

        verify(template, timeout(2000)).convertAndSendToUser(eq(BOB), eq("/queue/presence"), isFor(ALICE, true));
        verify(template, after(300).never()).convertAndSendToUser(eq(STRANGER), anyString(), any(Object.class));
        verify(template, never()).convertAndSend(eq("/topic/presence"), any(Object.class));
    }

    @Test
    void storedTenDigitIdsFindSessionsOfAnyNumberFormat() {
        presence.userConnected(ALICE, "s-alice");
        assertEquals(Set.of(ALICE), presence.onlinePrincipals("9000000001"));
        assertTrue(presence.isOnline("919000000001"));
        assertFalse(presence.isOnline(BOB));
    }

    @Test
    void reconnectWithinGracePeriodIsNotAnnounced() {
        presence.userConnected(BOB, "s-bob");
        presence.userConnected(ALICE, "s-1");
        verify(template, timeout(2000)).convertAndSendToUser(eq(BOB), eq("/queue/presence"), isFor(ALICE, true));

        presence.userDisconnected("s-1");
        presence.userConnected(ALICE, "s-2"); // network switch
        verify(template, after(PresenceService.OFFLINE_GRACE_MS + 1000).never())
                .convertAndSendToUser(eq(BOB), eq("/queue/presence"), isFor(ALICE, false));
        assertTrue(presence.isOnline(ALICE));
    }

    @Test
    void offlineIsAnnouncedAfterTheGracePeriod() {
        presence.userConnected(BOB, "s-bob");
        presence.userConnected(ALICE, "s-1");
        presence.userDisconnected("s-1");
        assertFalse(presence.isOnline(ALICE));
        verify(template, timeout(PresenceService.OFFLINE_GRACE_MS + 2000))
                .convertAndSendToUser(eq(BOB), eq("/queue/presence"), isFor(ALICE, false));
    }
}

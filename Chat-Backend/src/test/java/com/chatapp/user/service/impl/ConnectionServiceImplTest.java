package com.chatapp.user.service.impl;

import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.dto.ConnectionDto;
import com.chatapp.user.entity.User;
import com.chatapp.user.entity.UserConnection;
import com.chatapp.user.enums.ConnectionStatus;
import com.chatapp.user.helper.ConnectionHelper;
import com.chatapp.user.mapper.UserMapper;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Request lifecycle rules: only pending requests can be accepted or declined. */
class ConnectionServiceImplTest {

    private static final String ALICE = "+917000000001";
    private static final String BOB = "+917000000002";

    private UserConnectionRepository connectionRepository;
    private PushNotificationService push;
    private ConnectionHelper helper;
    private ConnectionServiceImpl service;

    @BeforeEach
    void setUp() {
        connectionRepository = mock(UserConnectionRepository.class);
        push = mock(PushNotificationService.class);
        helper = mock(ConnectionHelper.class);
        service = new ConnectionServiceImpl(connectionRepository, mock(UserRepository.class),
                mock(UserMapper.class), push, helper);

        User alice = User.builder().number(ALICE).name("Alice").build();
        User bob = User.builder().number(BOB).name("Bob").build();
        when(helper.findUserOrThrow(ALICE)).thenReturn(alice);
        when(helper.findUserOrThrow(BOB)).thenReturn(bob);
        when(helper.isSamePhoneNumber(anyString(), anyString())).thenCallRealMethod();
        when(helper.toDto(any(), any(), any())).thenCallRealMethod();
        when(connectionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    private UserConnection row(String sender, String receiver, ConnectionStatus status) {
        UserConnection c = UserConnection.builder().senderId(sender).receiverId(receiver).status(status).build();
        c.setId("c1");
        when(connectionRepository.findById("c1")).thenReturn(Optional.of(c));
        return c;
    }

    @Test
    void blockedUserCannotAcceptTheBlockAway() {
        UserConnection block = row(ALICE, BOB, ConnectionStatus.BLOCKED); // Alice blocked Bob

        assertThrows(IllegalStateException.class, () -> service.acceptConnectionRequest(BOB, "c1"));
        assertEquals(ConnectionStatus.BLOCKED, block.getStatus());
        verify(connectionRepository, never()).save(any());
    }

    @Test
    void blockedUserCannotDeclineTheBlockAway() {
        UserConnection block = row(ALICE, BOB, ConnectionStatus.BLOCKED);

        assertThrows(IllegalStateException.class, () -> service.rejectConnectionRequest(BOB, "c1"));
        assertEquals(ConnectionStatus.BLOCKED, block.getStatus());
    }

    @Test
    void cancelledRequestCannotBeAcceptedLater() {
        row(ALICE, BOB, ConnectionStatus.REJECTED);

        assertThrows(IllegalStateException.class, () -> service.acceptConnectionRequest(BOB, "c1"));
    }

    @Test
    void declineDoesNotEndAnAcceptedFriendship() {
        UserConnection friends = row(ALICE, BOB, ConnectionStatus.ACCEPTED);

        assertThrows(IllegalStateException.class, () -> service.rejectConnectionRequest(BOB, "c1"));
        assertEquals(ConnectionStatus.ACCEPTED, friends.getStatus());
    }

    @Test
    void pendingRequestCanBeAcceptedAndDeclined() {
        UserConnection pending = row(ALICE, BOB, ConnectionStatus.PENDING);
        assertEquals(ConnectionStatus.ACCEPTED, service.acceptConnectionRequest(BOB, "c1").getStatus());

        pending.setStatus(ConnectionStatus.PENDING);
        assertEquals(ConnectionStatus.REJECTED, service.rejectConnectionRequest(ALICE, "c1").getStatus());
    }

    @Test
    void mutualRequestNotifiesTheOriginalRequester() {
        // Alice asked Bob; Bob now taps Connect on Alice: they become friends and Alice is told.
        UserConnection pending = UserConnection.builder()
                .senderId(ALICE).receiverId(BOB).status(ConnectionStatus.PENDING).build();
        when(connectionRepository.findBetweenUsersFlexible(BOB, ALICE)).thenReturn(Optional.of(pending));

        ConnectionDto dto = service.sendConnectionRequest(BOB, ALICE);

        assertEquals(ConnectionStatus.ACCEPTED, dto.getStatus());
        verify(push).sendConnectionNotification(eq(ALICE), eq("Request Accepted"),
                eq("Bob accepted your chat request! Start chatting now."), eq("REQUEST_ACCEPTED"), eq(BOB));
        verify(push, never()).sendConnectionNotification(eq(BOB), anyString(), anyString(), anyString(), anyString());
    }
}

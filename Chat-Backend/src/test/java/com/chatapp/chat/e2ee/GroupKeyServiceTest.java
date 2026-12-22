package com.chatapp.chat.e2ee;

import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GroupKeyServiceTest {

    private static final String GROUP = "g-1";
    private static final String ALICE = "9000000001";
    private static final String BOB = "9000000002";
    private static final String CAROL = "9000000003"; // member without a registered public key yet
    private static final String MALLORY = "9000000009"; // not a member

    private GroupKeyStore store;
    private GroupMemberRepository members;
    private GroupKeyService service;

    private static User user(String number, String key) {
        User u = new User();
        u.setNumber("+91" + number);
        u.setPublicKey(key);
        return u;
    }

    @BeforeEach
    void setUp() {
        store = mock(GroupKeyStore.class);
        members = mock(GroupMemberRepository.class);
        UserRepository users = mock(UserRepository.class);
        service = new GroupKeyService(store, members, users, new ObjectMapper());

        when(members.existsByGroupIdAndUserId(eq(GROUP), anyString())).thenReturn(false);
        for (String m : List.of(ALICE, BOB, CAROL)) {
            when(members.existsByGroupIdAndUserId(GROUP, m)).thenReturn(true);
        }
        when(members.findUserIdsByGroupId(GROUP)).thenReturn(List.of(ALICE, BOB, CAROL));
        when(users.findAllByLast10In(anyCollection())).thenReturn(List.of(
                user(ALICE, "pubA"), user(BOB, "pubB"), user(CAROL, null)));
        when(store.state(GROUP)).thenReturn(new GroupKeyStore.State(3, false));
        when(store.advanceEpoch(GROUP, 3, 4)).thenReturn(true);
        when(store.envelopesFor(anyString(), anyString())).thenReturn(List.of());
    }

    private static GroupKeyService.EnvelopeIn env(String member) {
        return new GroupKeyService.EnvelopeIn(member, "wrapped-" + member, "nonce");
    }

    private static HttpStatus statusOf(Runnable action) {
        ResponseStatusException e = assertThrows(ResponseStatusException.class, action::run);
        return HttpStatus.valueOf(e.getStatusCode().value());
    }

    @Test
    void validRotationSealedToEveryMemberWithAKeyIsStored() {
        service.rotate(GROUP, ALICE, new GroupKeyService.RotateRequest(4, List.of(env(ALICE), env("+91" + BOB))));
        verify(store).saveEnvelopes(eq(GROUP), eq(4), eq(ALICE), any());
    }

    @Test
    void rotationCannotIncludeAnOutsider() {
        assertEquals(HttpStatus.CONFLICT, statusOf(() -> service.rotate(GROUP, ALICE,
                new GroupKeyService.RotateRequest(4, List.of(env(ALICE), env(BOB), env(MALLORY))))));
        verify(store, never()).saveEnvelopes(anyString(), anyInt(), anyString(), any());
    }

    @Test
    void rotationCannotLeaveAMemberOut() {
        assertEquals(HttpStatus.CONFLICT, statusOf(() -> service.rotate(GROUP, ALICE,
                new GroupKeyService.RotateRequest(4, List.of(env(ALICE))))));
    }

    @Test
    void concurrentRotationLosesWithConflict() {
        assertEquals(HttpStatus.CONFLICT, statusOf(() -> service.rotate(GROUP, ALICE,
                new GroupKeyService.RotateRequest(5, List.of(env(ALICE), env(BOB))))));
        when(store.advanceEpoch(GROUP, 3, 4)).thenReturn(false);
        assertEquals(HttpStatus.CONFLICT, statusOf(() -> service.rotate(GROUP, ALICE,
                new GroupKeyService.RotateRequest(4, List.of(env(ALICE), env(BOB))))));
    }

    @Test
    void nonMembersCannotReadKeysRotateOrPost() {
        assertEquals(HttpStatus.FORBIDDEN, statusOf(() -> service.getBundle(GROUP, MALLORY)));
        assertEquals(HttpStatus.FORBIDDEN, statusOf(() -> service.rotate(GROUP, MALLORY,
                new GroupKeyService.RotateRequest(4, List.of(env(MALLORY))))));
        assertEquals(HttpStatus.FORBIDDEN, statusOf(() -> service.validateOutgoing(GROUP, MALLORY,
                "ENC:g2:{\"e\":3,\"n\":\"x\",\"c\":\"y\"}")));
    }

    @Test
    void groupMessagesMustBeEncryptedWithTheCurrentKey() {
        assertDoesNotThrow(() -> service.validateOutgoing(GROUP, BOB, "ENC:g2:{\"e\":3,\"n\":\"x\",\"c\":\"y\"}"));
        assertEquals(HttpStatus.BAD_REQUEST, statusOf(() -> service.validateOutgoing(GROUP, BOB, "hello in plaintext")));
        assertEquals(HttpStatus.BAD_REQUEST, statusOf(() -> service.validateOutgoing(GROUP, BOB, "ENC:grp:{\"n\":\"x\",\"c\":\"y\"}")));
        assertEquals(HttpStatus.CONFLICT, statusOf(() -> service.validateOutgoing(GROUP, BOB, "ENC:g2:{\"e\":2,\"n\":\"x\",\"c\":\"y\"}")));
    }

    @Test
    void afterAMembershipChangeTheOldKeyIsRefused() {
        when(store.state(GROUP)).thenReturn(new GroupKeyStore.State(3, true));
        assertEquals(HttpStatus.CONFLICT, statusOf(() -> service.validateOutgoing(GROUP, BOB,
                "ENC:g2:{\"e\":3,\"n\":\"x\",\"c\":\"y\"}")));
    }
}

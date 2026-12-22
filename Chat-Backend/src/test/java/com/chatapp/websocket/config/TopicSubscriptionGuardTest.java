package com.chatapp.websocket.config;

import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.chat.repository.GroupMemberRepository;
import com.chatapp.meetsafe.entity.MeetSafeSession;
import com.chatapp.meetsafe.repository.MeetSafeSessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class TopicSubscriptionGuardTest {

    private static final String ME = "+919000000001";
    private TopicSubscriptionGuard guard;

    @BeforeEach
    void setUp() {
        GroupMemberRepository members = mock(GroupMemberRepository.class);
        CallRecordRepository calls = mock(CallRecordRepository.class);
        when(members.existsByGroupIdAndUserId(anyString(), anyString())).thenReturn(false);
        when(members.existsByGroupIdAndUserId("my-group", "9000000001")).thenReturn(true);
        CallRecord mine = new CallRecord();
        mine.setCallerId("+919000000002");
        mine.setReceiverId("9000000001");
        CallRecord others = new CallRecord();
        others.setCallerId("9000000002");
        others.setReceiverId("9000000003");
        when(calls.findById(anyString())).thenReturn(Optional.empty());
        when(calls.findById("call-mine")).thenReturn(Optional.of(mine));
        when(calls.findById("call-others")).thenReturn(Optional.of(others));
        MeetSafeSessionRepository meetSafe = mock(MeetSafeSessionRepository.class);
        MeetSafeSession asFriend = new MeetSafeSession();
        asFriend.setUserId("9000000002");
        asFriend.setTrustedFriendId("9000000001");
        MeetSafeSession strangers = new MeetSafeSession();
        strangers.setUserId("9000000002");
        strangers.setTrustedFriendId("9000000003");
        when(meetSafe.findById(anyString())).thenReturn(Optional.empty());
        when(meetSafe.findById("ms-mine")).thenReturn(Optional.of(asFriend));
        when(meetSafe.findById("ms-others")).thenReturn(Optional.of(strangers));
        guard = new TopicSubscriptionGuard(members, calls, meetSafe);
    }

    @Test
    void groupTopicOnlyForMembers() {
        assertTrue(guard.canSubscribe(ME, "/topic/group.my-group"));
        assertFalse(guard.canSubscribe(ME, "/topic/group.someone-elses-group"));
    }

    @Test
    void chatRoomOnlyForItsTwoParticipants() {
        assertTrue(guard.canSubscribe(ME, "/topic/chat.9000000001_9000000002"));
        assertTrue(guard.canSubscribe(ME, "/topic/chat.919000000001_919000000002"));
        assertFalse(guard.canSubscribe(ME, "/topic/chat.9000000002_9000000003"));
        assertFalse(guard.canSubscribe(ME, "/topic/chat.9000000001"));
    }

    @Test
    void callTopicsOnlyForOwnNumberOrOwnCalls() {
        assertTrue(guard.canSubscribe(ME, "/topic/call.+919000000001"));
        assertTrue(guard.canSubscribe(ME, "/topic/call.9000000001"));
        assertFalse(guard.canSubscribe(ME, "/topic/call.9000000002"));
        assertTrue(guard.canSubscribe(ME, "/topic/call.call-mine"));
        assertFalse(guard.canSubscribe(ME, "/topic/call.call-others"));
        assertFalse(guard.canSubscribe(ME, "/topic/call.unknown"));
    }

    @Test
    void meetSafeTopicOnlyForTheTwoParticipants() {
        assertTrue(guard.canSubscribe(ME, "/topic/meetsafe.ms-mine"));
        // Live location of someone else's session: refused even with the right session id.
        assertFalse(guard.canSubscribe(ME, "/topic/meetsafe.ms-others"));
        assertFalse(guard.canSubscribe(ME, "/topic/meetsafe.unknown"));
        assertFalse(guard.canSubscribe(ME, "/topic/meetsafe."));
    }

    @Test
    void personalQueuesAndPublicTopicsAllowedEverythingElseRefused() {
        assertTrue(guard.canSubscribe(ME, "/user/queue/messages"));
        assertTrue(guard.canSubscribe(ME, "/topic/presence"));
        assertFalse(guard.canSubscribe(ME, "/queue/messages-user3x9a"));
        assertFalse(guard.canSubscribe(ME, "/topic/anything"));
        assertFalse(guard.canSubscribe(null, "/topic/presence"));
    }
}

package com.chatapp.call.service;

import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.entity.CallStatus;
import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.websocket.entity.ChatMessage;
import com.chatapp.websocket.repository.ChatMessageRepository;
import com.chatapp.websocket.service.MessageService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CallLogServiceTest {

    private static final String CALLER = "9000000001";
    private static final String CALLEE = "9000000002";
    private static final ObjectMapper JSON = new ObjectMapper();

    private CallRecordRepository callRepo;
    private ChatMessageRepository messageRepo;
    private UserConnectionRepository connectionRepo;
    private MessageService messageService;
    private CallLogService service;

    @BeforeEach
    void setUp() {
        callRepo = mock(CallRecordRepository.class);
        messageRepo = mock(ChatMessageRepository.class);
        connectionRepo = mock(UserConnectionRepository.class);
        messageService = mock(MessageService.class);
        service = new CallLogService(callRepo, messageRepo, connectionRepo, messageService);
        when(messageRepo.save(any(ChatMessage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepo.findBySenderIdAndClientMessageId(anyString(), anyString())).thenReturn(Optional.empty());
        when(connectionRepo.isBlockedBetween(anyString(), anyString())).thenReturn(false);
    }

    private CallRecord call(CallStatus status, String type, LocalDateTime answeredAt, LocalDateTime endedAt) {
        CallRecord c = CallRecord.builder()
                .id("call-1")
                .callerId("+91" + CALLER)
                .receiverId(CALLEE)
                .callType(type)
                .status(status)
                .startedAt(LocalDateTime.of(2026, 12, 24, 10, 0, 0))
                .answeredAt(answeredAt)
                .endedAt(endedAt)
                .build();
        when(callRepo.findByIdForUpdate("call-1")).thenReturn(Optional.of(c));
        return c;
    }

    private ChatMessage savedEntry() {
        ArgumentCaptor<ChatMessage> captor = ArgumentCaptor.forClass(ChatMessage.class);
        verify(messageRepo).save(captor.capture());
        return captor.getValue();
    }

    @Test
    void answeredCallIsLoggedWithDurationAndIsNotUnread() throws Exception {
        LocalDateTime answered = LocalDateTime.of(2026, 12, 24, 10, 0, 5);
        call(CallStatus.ENDED, "VIDEO", answered, answered.plusSeconds(272));

        service.recordFinishedCall("call-1");

        ChatMessage entry = savedEntry();
        assertEquals(CALLER, entry.getSenderId(), "sender is the caller, normalised");
        assertEquals(CALLEE, entry.getReceiverId());
        assertEquals("call", entry.getMessageType());
        assertEquals("call:call-1", entry.getClientMessageId());
        assertEquals("READ", entry.getStatus());
        JsonNode payload = JSON.readTree(entry.getContent());
        assertEquals("VIDEO", payload.get("callType").asText());
        assertEquals("ENDED", payload.get("status").asText());
        assertTrue(payload.get("answered").asBoolean());
        assertEquals(272, payload.get("durationSec").asLong());
        verify(messageService).deliverServerMessage(entry);
    }

    @Test
    void missedCallIsUnreadForTheCallee() throws Exception {
        call(CallStatus.MISSED, "VOICE", null, LocalDateTime.now());

        service.recordFinishedCall("call-1");

        ChatMessage entry = savedEntry();
        assertEquals("sent", entry.getStatus());
        JsonNode payload = JSON.readTree(entry.getContent());
        assertEquals("VOICE", payload.get("callType").asText());
        assertFalse(payload.get("answered").asBoolean());
        assertFalse(payload.has("durationSec"));
    }

    @Test
    void declinedCallIsNotUnread() {
        call(CallStatus.DECLINED, "VOICE", null, LocalDateTime.now());
        service.recordFinishedCall("call-1");
        assertEquals("READ", savedEntry().getStatus());
    }

    @Test
    void staleSweptCallHasNoDuration() throws Exception {
        LocalDateTime answered = LocalDateTime.of(2026, 12, 24, 10, 0, 5);
        call(CallStatus.ENDED, "VOICE", answered, answered.plusHours(3));
        service.recordFinishedCall("call-1");
        assertFalse(JSON.readTree(savedEntry().getContent()).has("durationSec"));
    }

    @Test
    void callThatIsStillActiveIsNotLogged() {
        call(CallStatus.ACCEPTED, "VOICE", LocalDateTime.now(), null);
        service.recordFinishedCall("call-1");
        verify(messageRepo, never()).save(any());
    }

    @Test
    void secondEndingPathDoesNotLogTwice() {
        call(CallStatus.ENDED, "VOICE", LocalDateTime.now().minusSeconds(10), LocalDateTime.now());
        when(messageRepo.findBySenderIdAndClientMessageId(CALLER, "call:call-1"))
                .thenReturn(Optional.of(new ChatMessage()));
        service.recordFinishedCall("call-1");
        verify(messageRepo, never()).save(any());
        verify(messageService, never()).deliverServerMessage(any());
    }

    @Test
    void blockedPairIsNotLogged() {
        call(CallStatus.MISSED, "VOICE", null, LocalDateTime.now());
        when(connectionRepo.isBlockedBetween(eq(CALLER), eq(CALLEE))).thenReturn(true);
        service.recordFinishedCall("call-1");
        verify(messageRepo, never()).save(any());
    }

    @Test
    void failuresNeverPropagate() {
        when(callRepo.findByIdForUpdate("call-1")).thenThrow(new RuntimeException("db down"));
        service.recordFinishedCall("call-1"); // must not throw
        verify(messageRepo, never()).save(any());
    }

    @Test
    void busyCallGetsItsOwnEntry() throws Exception {
        service.recordBusyCall("+91" + CALLER, CALLEE, "video");
        ChatMessage entry = savedEntry();
        assertTrue(entry.getClientMessageId().startsWith("call:"));
        assertEquals("sent", entry.getStatus());
        JsonNode payload = JSON.readTree(entry.getContent());
        assertEquals("BUSY", payload.get("status").asText());
        assertEquals("VIDEO", payload.get("callType").asText());
    }
}

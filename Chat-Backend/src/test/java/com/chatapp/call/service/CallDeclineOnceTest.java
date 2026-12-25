package com.chatapp.call.service;

import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.entity.CallStatus;
import com.chatapp.call.helper.CallSignalDispatcher;
import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.user.service.ConnectionService;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** One decline tap reached the server up to three times and the caller saw "Call declined" each time. */
class CallDeclineOnceTest {

    private final CallRecordRepository repository = mock(CallRecordRepository.class);
    private final CallSignalDispatcher dispatcher = mock(CallSignalDispatcher.class);
    private final PushNotificationService push = mock(PushNotificationService.class);
    private final CallLogService callLog = mock(CallLogService.class);
    private final CallServiceImpl service = new CallServiceImpl(repository, mock(AgoraTokenService.class),
            dispatcher, mock(UserRepository.class), push, mock(ConnectionService.class), callLog);

    private CallRecord call(CallStatus status) {
        CallRecord call = CallRecord.builder().id("c1").callerId("+919000000001").receiverId("+919000000002")
                .channelName("ch").status(status).startedAt(LocalDateTime.now()).build();
        when(repository.findByIdForUpdate("c1")).thenReturn(Optional.of(call));
        return call;
    }

    @Test
    void repeatedDeclinesTellTheCallerOnce() {
        CallRecord call = call(CallStatus.RINGING);

        service.declineCall("c1", "+919000000002", "DECLINED");
        service.declineCall("c1", "+919000000002", "DECLINED");
        service.declineCall("c1", "+919000000002", null);

        assertEquals(CallStatus.DECLINED, call.getStatus());
        verify(dispatcher, times(1)).relaySignalToUser(eq("+919000000001"), any());
        verify(callLog, times(1)).recordFinishedCall("c1");
        verify(push, times(1)).sendCallCancelledPush(anyString(), eq("c1"), any());
        verify(repository, times(1)).save(call);
    }

    @Test
    void declineAfterTheCallWasAnsweredChangesNothing() {
        CallRecord call = call(CallStatus.ACCEPTED);

        service.declineCall("c1", "+919000000002", "DECLINED");

        assertEquals(CallStatus.ACCEPTED, call.getStatus());
        verify(dispatcher, never()).relaySignalToUser(anyString(), any());
        verify(callLog, never()).recordFinishedCall(anyString());
        verify(repository, never()).save(any());
    }

    @Test
    void busyIsRecordedAsBusy() {
        CallRecord call = call(CallStatus.RINGING);

        service.declineCall("c1", "+919000000002", "BUSY");

        assertEquals(CallStatus.BUSY, call.getStatus());
        verify(dispatcher, times(1)).relaySignalToUser(eq("+919000000001"), any());
    }
}

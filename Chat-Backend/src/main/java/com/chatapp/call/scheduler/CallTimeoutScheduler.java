package com.chatapp.call.scheduler;

import com.chatapp.common.AfterCommit;
import com.chatapp.call.dto.CallSignalDto;
import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.entity.CallStatus;
import com.chatapp.call.helper.CallSignalDispatcher;
import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.call.service.CallLogService;
import com.chatapp.notification.service.PushNotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class CallTimeoutScheduler {

    private final CallRecordRepository callRecordRepository;
    private final CallSignalDispatcher callSignalDispatcher;
    private final PushNotificationService pushNotificationService;
    private final CallLogService callLogService;

    private static final int CALL_TIMEOUT_SECONDS = 32;

    /**
     * Periodic scheduled check for calls that remain unanswered past the timeout window.
     * Transitions status to MISSED and dispatches notifications.
     */
    @Scheduled(fixedDelay = 5000)
    @Transactional
    public void sweepUnansweredCalls() {
        LocalDateTime threshold = LocalDateTime.now().minusSeconds(CALL_TIMEOUT_SECONDS);
        List<CallRecord> timedOutCalls = callRecordRepository.findByStatusAndStartedAtBefore(CallStatus.RINGING, threshold);

        LocalDateTime now = LocalDateTime.now();

        // Also clean up any abandoned accepted calls older than 2 hours
        LocalDateTime acceptedThreshold = LocalDateTime.now().minusHours(2);
        List<CallRecord> staleAccepted = callRecordRepository.findByStatusAndStartedAtBefore(CallStatus.ACCEPTED, acceptedThreshold);
        for (CallRecord c : staleAccepted) {
            c.setStatus(CallStatus.ENDED);
            c.setEndedAt(now);
            callRecordRepository.save(c);
            String staleId = c.getId();
            AfterCommit.run(() -> callLogService.recordFinishedCall(staleId));
        }

        if (timedOutCalls.isEmpty()) {
            return;
        }
        for (CallRecord call : timedOutCalls) {
            log.info("Call [{}] timed out after {}s: marking as MISSED", call.getId(), CALL_TIMEOUT_SECONDS);
            call.setStatus(CallStatus.MISSED);
            call.setEndedAt(now);
            callRecordRepository.save(call);

            CallSignalDto timeoutSignal = CallSignalDto.builder()
                    .type("CALL_END")
                    .callId(call.getId())
                    .callerId(call.getCallerId())
                    .receiverId(call.getReceiverId())
                    .channelName(call.getChannelName())
                    .reason("TIMEOUT")
                    .build();

            AfterCommit.run(() -> {
                // Notify caller that call timed out
                callSignalDispatcher.relaySignalToUser(call.getCallerId(), timeoutSignal);
                // Stop the callee's in-app ringing screen (the push below only covers the notification)
                callSignalDispatcher.relaySignalToUser(call.getReceiverId(), timeoutSignal);

                // Dismiss callee ringing notification and show the missed call notification
                pushNotificationService.sendCallCancelledPush(call.getReceiverId(), call.getId(), "TIMEOUT");
                pushNotificationService.sendMissedCallNotification(
                        call.getReceiverId(),
                        call.getCallerName(),
                        call.getCallType(),
                        call.getId()
                );
                callLogService.recordFinishedCall(call.getId());
            });
        }
    }
}

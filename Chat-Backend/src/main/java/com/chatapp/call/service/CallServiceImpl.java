package com.chatapp.call.service;

import com.chatapp.call.dto.CallRequestDto;
import com.chatapp.call.dto.CallSignalDto;
import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.entity.CallStatus;
import com.chatapp.call.helper.CallSignalDispatcher;
import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.common.AfterCommit;
import com.chatapp.notification.service.PushNotificationService;
import com.chatapp.user.entity.User;
import com.chatapp.user.repository.UserRepository;
import com.chatapp.user.service.ConnectionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class CallServiceImpl implements CallService {

    private final CallRecordRepository callRecordRepository;
    private final AgoraTokenService agoraTokenService;
    private final CallSignalDispatcher callSignalDispatcher;
    private final UserRepository userRepository;
    private final PushNotificationService pushNotificationService;
    private final ConnectionService connectionService;
    private final CallLogService callLogService;

    @Override
    @Transactional
    public CallSignalDto initiateCall(CallRequestDto request, String callerPhone) {
        if (callerPhone == null || callerPhone.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Caller identification is missing");
        }
        if (request.getReceiverId() == null || request.getReceiverId().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Receiver identification is missing");
        }

        String normCaller = UserIdNormaliser.normalise(callerPhone);
        String normReceiver = UserIdNormaliser.normalise(request.getReceiverId());

        if (connectionService.isBlocked(normCaller, normReceiver)) {
            log.warn("Blocked call attempt from {} to {}", normCaller, normReceiver);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Users are blocked");
        }

        // Cancel any stale ringing calls between these two users so the new call can proceed immediately
        try {
            callRecordRepository.cancelPreviousRingingCallsBetweenUsers(normCaller, normReceiver, LocalDateTime.now());
        } catch (Exception e) {
            log.warn("Could not cancel previous calls between {} and {}: {}", normCaller, normReceiver, e.getMessage());
        }

        LocalDateTime ringingThreshold = LocalDateTime.now().minusSeconds(35);
        LocalDateTime acceptedThreshold = LocalDateTime.now().minusHours(2);
        if (callRecordRepository.isUserCurrentlyInCall(normReceiver, ringingThreshold, acceptedThreshold)) {
            log.info("Call rejected: receiver {} is currently busy", normReceiver);
            String busyType = request.getCallType();
            AfterCommit.run(() -> callLogService.recordBusyCall(normCaller, normReceiver, busyType));
            return CallSignalDto.builder()
                    .type("CALL_BUSY")
                    .callerId(callerPhone)
                    .receiverId(request.getReceiverId())
                    .reason("BUSY")
                    .build();
        }

        String callId = UUID.randomUUID().toString();
        String channelName = "call_" + callId.substring(0, 8);
        String callType = (request.getCallType() != null && !request.getCallType().isBlank())
                ? request.getCallType().toUpperCase()
                : "VOICE";

        String callerToken = agoraTokenService.generateToken(channelName, callerPhone);
        String receiverToken = agoraTokenService.generateToken(channelName, request.getReceiverId());

        User callerUser = userRepository.findByPhoneNormalized(normCaller).orElse(null);
        String callerName = (callerUser != null && callerUser.getName() != null) ? callerUser.getName() : callerPhone;
        String resolvedCallerNumber = (callerUser != null && callerUser.getNumber() != null) ? callerUser.getNumber() : callerPhone;

        User receiverUser = userRepository.findByPhoneNormalized(normReceiver).orElse(null);
        String receiverName = (receiverUser != null && receiverUser.getName() != null) ? receiverUser.getName() : request.getReceiverId();
        String resolvedReceiverNumber = (receiverUser != null && receiverUser.getNumber() != null) ? receiverUser.getNumber() : request.getReceiverId();

        LocalDateTime now = LocalDateTime.now();

        CallRecord record = CallRecord.builder()
                .id(callId)
                .callerId(normCaller)
                .callerName(callerName)
                .receiverId(normReceiver)
                .receiverName(receiverName)
                .callType(callType)
                .channelName(channelName)
                .agoraAppId(agoraTokenService.getAppId())
                .callerToken(callerToken)
                .receiverToken(receiverToken)
                .status(CallStatus.RINGING)
                .startedAt(now)
                .createdAt(now)
                .build();

        callRecordRepository.save(record);
        log.info("Call initiated [{}] from {} to {} ({})", callId, normCaller, normReceiver, callType);

        String isoTimestamp = java.time.Instant.now().toString();

        CallSignalDto incomingCallSignal = CallSignalDto.builder()
                .type("CALL_OFFER")
                .callId(callId)
                .callerId(resolvedCallerNumber)
                .callerName(callerName)
                .receiverId(resolvedReceiverNumber)
                .receiverName(receiverName)
                .channelName(channelName)
                .agoraAppId(agoraTokenService.getAppId())
                .agoraToken(receiverToken)
                .callType(callType)
                .startedAt(isoTimestamp)
                .build();

        // Ring the callee only once the call record is committed: otherwise a fast "Accept" (or the
        // caller's status polling) can reach the server before the call exists and fail with 404.
        String agoraAppId = agoraTokenService.getAppId();
        AfterCommit.run(() -> {
            // 1. WebSocket signal across all phone variations (+91, without +, 10-digit): in-app ringing
            callSignalDispatcher.relaySignalToUser(resolvedReceiverNumber, incomingCallSignal);

            // 2. FCM data-only high-priority push (45 s TTL): rings when the app is in background or killed
            pushNotificationService.sendIncomingCallPush(
                    callId,
                    resolvedCallerNumber,
                    callerName,
                    resolvedReceiverNumber,
                    callType,
                    channelName,
                    agoraAppId,
                    receiverToken,
                    isoTimestamp
            );
        });

        return CallSignalDto.builder()
                .type("CALL_INITIATED")
                .callId(callId)
                .callerId(callerPhone)
                .callerName(callerName)
                .receiverId(request.getReceiverId())
                .receiverName(receiverName)
                .channelName(channelName)
                .agoraAppId(agoraTokenService.getAppId())
                .agoraToken(callerToken)
                .callType(callType)
                .startedAt(isoTimestamp)
                .build();
    }

    @Override
    @Transactional
    public CallSignalDto acceptCall(String callId, String calleePhone) {
        CallRecord call = callRecordRepository.findById(callId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Call not found: " + callId));

        if (call.getStatus() == CallStatus.ACCEPTED) {
            log.info("Call [{}] is already ACCEPTED, relaying signal and returning active session", callId);
            CallSignalDto answerSignal = CallSignalDto.builder()
                    .type("CALL_ANSWER")
                    .callId(callId)
                    .callerId(call.getCallerId())
                    .callerName(call.getCallerName())
                    .receiverId(call.getReceiverId())
                    .receiverName(call.getReceiverName())
                    .channelName(call.getChannelName())
                    .agoraAppId(call.getAgoraAppId())
                    .agoraToken(call.getReceiverToken())
                    .callType(call.getCallType())
                    .startedAt(call.getStartedAt() != null ? call.getStartedAt().format(DateTimeFormatter.ISO_DATE_TIME) : null)
                    .build();

            AfterCommit.run(() -> callSignalDispatcher.relaySignalToUser(call.getCallerId(), answerSignal));
            return answerSignal;
        }

        if (call.getStatus() != CallStatus.RINGING) {
            log.info("Cannot accept call [{}]: state is {}", callId, call.getStatus());
            return CallSignalDto.builder()
                    .type("CALL_END")
                    .callId(callId)
                    .reason(call.getStatus().name())
                    .build();
        }

        call.setStatus(CallStatus.ACCEPTED);
        call.setAnsweredAt(LocalDateTime.now());
        callRecordRepository.save(call);

        CallSignalDto answerSignal = CallSignalDto.builder()
                .type("CALL_ANSWER")
                .callId(callId)
                .callerId(call.getCallerId())
                .callerName(call.getCallerName())
                .receiverId(call.getReceiverId())
                .receiverName(call.getReceiverName())
                .channelName(call.getChannelName())
                .agoraAppId(call.getAgoraAppId())
                .agoraToken(call.getReceiverToken())
                .callType(call.getCallType())
                .startedAt(call.getStartedAt() != null ? call.getStartedAt().format(DateTimeFormatter.ISO_DATE_TIME) : null)
                .build();

        AfterCommit.run(() -> callSignalDispatcher.relaySignalToUser(call.getCallerId(), answerSignal));
        return answerSignal;
    }

    @Override
    @Transactional
    public CallSignalDto declineCall(String callId, String calleePhone, String reason) {
        // Locked, so declines arriving together (REST and WebSocket, or a retry) are handled one by one.
        CallRecord call = callRecordRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Call not found: " + callId));

        boolean firstDecline = call.getStatus() == CallStatus.RINGING;
        if (firstDecline) {
            call.setStatus("BUSY".equalsIgnoreCase(reason) ? CallStatus.BUSY : CallStatus.DECLINED);
            call.setEndedAt(LocalDateTime.now());
            callRecordRepository.save(call);
        }

        CallSignalDto rejectSignal = CallSignalDto.builder()
                .type("CALL_REJECT")
                .callId(callId)
                .callerId(call.getCallerId())
                .receiverId(call.getReceiverId())
                .channelName(call.getChannelName())
                .reason(reason != null ? reason : "DECLINED")
                .build();

        if (!firstDecline) {
            // Already declined, answered, cancelled or ended: the caller was told once already, and
            // repeating it showed them "Call declined" several times.
            return rejectSignal;
        }

        AfterCommit.run(() -> {
            callSignalDispatcher.relaySignalToUser(call.getCallerId(), rejectSignal);
            callLogService.recordFinishedCall(callId);
            // Stops the ringing notification on the callee's other devices
            pushNotificationService.sendCallCancelledPush(call.getReceiverId(), callId, reason);
        });

        return rejectSignal;
    }

    @Override
    @Transactional
    public CallSignalDto cancelCall(String callId, String callerPhone) {
        CallRecord call = callRecordRepository.findById(callId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Call not found: " + callId));

        if (call.getStatus() == CallStatus.RINGING) {
            call.setStatus(CallStatus.CANCELLED);
            call.setEndedAt(LocalDateTime.now());
            callRecordRepository.save(call);
        }

        CallSignalDto cancelSignal = CallSignalDto.builder()
                .type("CALL_END")
                .callId(callId)
                .callerId(call.getCallerId())
                .receiverId(call.getReceiverId())
                .channelName(call.getChannelName())
                .reason("CANCELLED")
                .build();

        AfterCommit.run(() -> {
            callSignalDispatcher.relaySignalToUser(call.getReceiverId(), cancelSignal);
            pushNotificationService.sendCallCancelledPush(call.getReceiverId(), callId, "CANCELLED");
            callLogService.recordFinishedCall(callId);
        });

        return cancelSignal;
    }

    @Override
    @Transactional
    public CallSignalDto endCall(String callId, String userPhone) {
        CallRecord call = callRecordRepository.findById(callId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Call not found: " + callId));

        // Hanging up before the callee answered is a cancel: the callee's phone may be ringing through
        // the push notification, which only the call_cancelled push stops (otherwise it keeps
        // ringing until its own timeout).
        boolean wasRinging = call.getStatus() == CallStatus.RINGING;
        boolean alreadyOver = call.getStatus() != CallStatus.RINGING && call.getStatus() != CallStatus.ACCEPTED;
        if (!alreadyOver) {
            call.setStatus(wasRinging ? CallStatus.CANCELLED : CallStatus.ENDED);
            call.setEndedAt(LocalDateTime.now());
            callRecordRepository.save(call);
        }

        CallSignalDto endSignal = CallSignalDto.builder()
                .type("CALL_END")
                .callId(callId)
                .callerId(call.getCallerId())
                .receiverId(call.getReceiverId())
                .channelName(call.getChannelName())
                .reason(wasRinging ? "CANCELLED" : "ENDED")
                .build();

        AfterCommit.run(() -> {
            callSignalDispatcher.relaySignalToUser(call.getCallerId(), endSignal);
            callSignalDispatcher.relaySignalToUser(call.getReceiverId(), endSignal);
            if (wasRinging) {
                pushNotificationService.sendCallCancelledPush(call.getReceiverId(), callId, "CANCELLED");
            }
            // No-op when another path already wrote the entry.
            callLogService.recordFinishedCall(callId);
        });

        return endSignal;
    }

    @Override
    public CallSignalDto getCallDetails(String callId) {
        CallRecord call = callRecordRepository.findById(callId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Call not found: " + callId));

        return CallSignalDto.builder()
                .type(call.getStatus().name())
                .callId(call.getId())
                .callerId(call.getCallerId())
                .callerName(call.getCallerName())
                .receiverId(call.getReceiverId())
                .receiverName(call.getReceiverName())
                .channelName(call.getChannelName())
                .agoraAppId(call.getAgoraAppId())
                .agoraToken(call.getReceiverToken())
                .callType(call.getCallType())
                .startedAt(call.getStartedAt() != null ? call.getStartedAt().format(DateTimeFormatter.ISO_DATE_TIME) : null)
                .build();
    }
}

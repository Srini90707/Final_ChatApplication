package com.chatapp.call.service;

import com.chatapp.call.entity.CallRecord;
import com.chatapp.call.entity.CallStatus;
import com.chatapp.call.repository.CallRecordRepository;
import com.chatapp.chat.util.UserIdNormaliser;
import com.chatapp.user.repository.UserConnectionRepository;
import com.chatapp.websocket.entity.ChatMessage;
import com.chatapp.websocket.repository.ChatMessageRepository;
import com.chatapp.websocket.service.MessageService;
import com.chatapp.websocket.service.MessageServiceImpl;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Writes the "call entry" that shows a finished call inside the 1-to-1 chat ("Missed voice call",
 * "Video call · 4:32").
 *
 * <p>The entry is a chat message of type {@code call}: sender = caller, receiver = callee, and the
 * content is a small JSON object (not end-to-end encrypted: the server already knows these facts
 * from the call record). Exactly one entry is written per call, however many paths end it.
 *
 * <p>Callers invoke this after the call's status change has committed (via AfterCommit), so it
 * runs in its own transaction and never undoes or delays the call signalling.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CallLogService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String CLIENT_ID_PREFIX = "call:";

    private final CallRecordRepository callRecordRepository;
    private final ChatMessageRepository messageRepository;
    private final UserConnectionRepository connectionRepository;
    private final MessageService messageService;

    /** Writes the entry for a call that has reached a final status. Safe to call repeatedly. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFinishedCall(String callId) {
        try {
            CallRecord call = callRecordRepository.findByIdForUpdate(callId).orElse(null);
            if (call == null || call.getStatus() == null) return;
            CallStatus status = call.getStatus();
            if (status == CallStatus.RINGING || status == CallStatus.ACCEPTED) return; // not over yet

            String caller = UserIdNormaliser.normalise(call.getCallerId());
            String callee = UserIdNormaliser.normalise(call.getReceiverId());
            if (isBlank(caller) || isBlank(callee)) return;

            String clientMessageId = CLIENT_ID_PREFIX + call.getId();
            // The row lock above makes this check-then-insert safe against concurrent enders.
            if (messageRepository.findBySenderIdAndClientMessageId(caller, clientMessageId).isPresent()) return;
            if (connectionRepository.isBlockedBetween(caller, callee)) return;

            Long durationSec = null;
            if (status == CallStatus.ENDED && call.getAnsweredAt() != null && call.getEndedAt() != null) {
                long seconds = Duration.between(call.getAnsweredAt(), call.getEndedAt()).getSeconds();
                // Calls closed by the 2-hour stale sweep have no reliable length: shown without one.
                durationSec = seconds >= 0 && seconds < Duration.ofHours(2).getSeconds() ? seconds : null;
            }

            save(caller, callee, clientMessageId, call.getCallType(), status, call.getAnsweredAt() != null,
                    durationSec, call.getStartedAt());
        } catch (Exception e) {
            // A missing chat entry must never break calling.
            log.warn("Could not write chat entry for call [{}]: {}", callId, e.getMessage());
        }
    }

    /**
     * Entry for a call refused at once because the callee was already in another call. No call
     * record exists for it, so it gets its own id.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordBusyCall(String callerId, String receiverId, String callType) {
        try {
            String caller = UserIdNormaliser.normalise(callerId);
            String callee = UserIdNormaliser.normalise(receiverId);
            if (isBlank(caller) || isBlank(callee) || connectionRepository.isBlockedBetween(caller, callee)) return;
            save(caller, callee, CLIENT_ID_PREFIX + UUID.randomUUID(), callType, CallStatus.BUSY, false, null,
                    LocalDateTime.now());
        } catch (Exception e) {
            log.warn("Could not write chat entry for busy call {} -> {}: {}", callerId, receiverId, e.getMessage());
        }
    }

    private void save(String caller, String callee, String clientMessageId, String callType, CallStatus status,
                      boolean answered, Long durationSec, LocalDateTime startedAt) throws Exception {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("v", 1);
        payload.put("callType", "VIDEO".equalsIgnoreCase(callType) ? "VIDEO" : "VOICE");
        payload.put("status", status.name());
        payload.put("answered", answered);
        if (durationSec != null) payload.put("durationSec", durationSec);
        if (startedAt != null) payload.put("startedAt", startedAt.format(DateTimeFormatter.ISO_DATE_TIME));

        // Only calls the callee never picked up count as unread for them (missed calls).
        boolean unreadForCallee = !answered && status != CallStatus.DECLINED;

        ChatMessage entry = ChatMessage.builder()
                .clientMessageId(clientMessageId)
                .senderId(caller)
                .receiverId(callee)
                .content(JSON.writeValueAsString(payload))
                .status(unreadForCallee ? "sent" : "READ")
                .messageType(MessageServiceImpl.CALL_MESSAGE_TYPE)
                .createdAt(LocalDateTime.now())
                .build();

        ChatMessage saved = messageRepository.save(entry);
        messageService.deliverServerMessage(saved);
        log.info("Call entry [{}] written: {} -> {} ({}, {})", saved.getId(), caller, callee, callType, status);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}

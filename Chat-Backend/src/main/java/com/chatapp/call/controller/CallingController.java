package com.chatapp.call.controller;

import com.chatapp.call.dto.CallRequestDto;
import com.chatapp.call.dto.CallSignalDto;
import com.chatapp.call.service.CallService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

@Slf4j
@RestController
@RequiredArgsConstructor
public class CallingController {

    private final CallService callService;

    /**
     * REST: Caller calls this to start a call.
     * POST /call/initiate or /api/v1/call/initiate
     */
    @PostMapping(value = {"/call/initiate", "/api/v1/call/initiate"})
    public ResponseEntity<CallSignalDto> initiateCall(@RequestBody CallRequestDto request, Principal principal) {
        String callerPhone = (principal != null && principal.getName() != null)
                ? principal.getName()
                : request.getCallerId();

        CallSignalDto response = callService.initiateCall(request, callerPhone);
        return ResponseEntity.ok(response);
    }

    /**
     * REST: Accept a call without an open WebSocket.
     * POST /api/calls/{callId}/accept
     */
    @PostMapping("/api/calls/{callId}/accept")
    public ResponseEntity<CallSignalDto> acceptCall(
            @PathVariable("callId") String callId,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String calleePhone = (principal != null) ? principal.getName() : userId;
        CallSignalDto response = callService.acceptCall(callId, calleePhone);
        return ResponseEntity.ok(response);
    }

    /**
     * REST: Decline a call without an open WebSocket.
     * POST /api/calls/{callId}/decline
     */
    @PostMapping("/api/calls/{callId}/decline")
    public ResponseEntity<CallSignalDto> declineCall(
            @PathVariable("callId") String callId,
            @RequestBody(required = false) Map<String, String> body,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String calleePhone = (principal != null) ? principal.getName() : userId;
        String reason = (body != null && body.containsKey("reason")) ? body.get("reason") : "DECLINED";
        CallSignalDto response = callService.declineCall(callId, calleePhone, reason);
        return ResponseEntity.ok(response);
    }

    /**
     * REST: Cancel an outgoing call before answer.
     * POST /api/calls/{callId}/cancel
     */
    @PostMapping("/api/calls/{callId}/cancel")
    public ResponseEntity<CallSignalDto> cancelCall(
            @PathVariable("callId") String callId,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String callerPhone = (principal != null) ? principal.getName() : userId;
        CallSignalDto response = callService.cancelCall(callId, callerPhone);
        return ResponseEntity.ok(response);
    }

    /**
     * REST: End an active or ongoing call.
     * POST /api/calls/{callId}/end
     */
    @PostMapping("/api/calls/{callId}/end")
    public ResponseEntity<CallSignalDto> endCall(
            @PathVariable("callId") String callId,
            Principal principal,
            @RequestParam(value = "userId", required = false) String userId
    ) {
        String userPhone = (principal != null) ? principal.getName() : userId;
        CallSignalDto response = callService.endCall(callId, userPhone);
        return ResponseEntity.ok(response);
    }

    /**
     * REST: Fetch call details (state, tokens).
     * GET /api/calls/{callId}
     */
    @GetMapping("/api/calls/{callId}")
    public ResponseEntity<CallSignalDto> getCallDetails(@PathVariable("callId") String callId) {
        CallSignalDto response = callService.getCallDetails(callId);
        return ResponseEntity.ok(response);
    }

    /**
     * WEBSOCKET: Relays live call status updates (ANSWER, REJECT, END)
     * Sent from client to /app/call.signal
     */
    @MessageMapping("/call.signal")
    public void handleCallSignal(@Payload CallSignalDto signal, Principal principal) {
        String type = signal.getType() != null ? signal.getType().trim().toUpperCase() : "";
        String user = (principal != null && principal.getName() != null) ? principal.getName() : signal.getCallerId();

        log.info("Relaying call signal [{}] for callId [{}]", type, signal.getCallId());

        if ("CALL_ANSWER".equals(type)) {
            if (signal.getCallId() != null && !signal.getCallId().isBlank()) {
                callService.acceptCall(signal.getCallId(), user);
            }
        } else if ("CALL_REJECT".equals(type) || "CALL_BUSY".equals(type)) {
            if (signal.getCallId() != null && !signal.getCallId().isBlank()) {
                callService.declineCall(signal.getCallId(), user, signal.getReason());
            }
        } else if ("CALL_END".equals(type)) {
            if (signal.getCallId() != null && !signal.getCallId().isBlank()) {
                callService.endCall(signal.getCallId(), user);
            }
        }
    }
}

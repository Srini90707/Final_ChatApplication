package com.chatapp.call.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CallSignalDto {
    private String type; // CALL_OFFER, CALL_ANSWER, CALL_REJECT, CALL_END, CALL_INITIATED, CALL_BUSY, CALL_CANCELLED, CALL_MISSED

    private String callId;

    private String callerId;
    private String callerName;

    private String receiverId;
    private String receiverName;

    private String channelName;
    private String agoraAppId;
    private String agoraToken;

    @Builder.Default
    private String callType = "VOICE";

    private String startedAt;
    private String reason;
}

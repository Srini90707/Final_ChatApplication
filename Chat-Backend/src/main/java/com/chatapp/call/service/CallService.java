package com.chatapp.call.service;

import com.chatapp.call.dto.CallRequestDto;
import com.chatapp.call.dto.CallSignalDto;

public interface CallService {

    CallSignalDto initiateCall(CallRequestDto request, String callerPhone);

    CallSignalDto acceptCall(String callId, String calleePhone);

    CallSignalDto declineCall(String callId, String calleePhone, String reason);

    CallSignalDto cancelCall(String callId, String callerPhone);

    CallSignalDto endCall(String callId, String userPhone);

    CallSignalDto getCallDetails(String callId);
}

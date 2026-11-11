import { apiClient } from '@/services/api/apiClient';
import { websocketService } from '@/services/websocket/websocketService';

export interface CallSignalPayload {
  type:
    | 'CALL_OFFER'
    | 'CALL_ANSWER'
    | 'CALL_REJECT'
    | 'CALL_END'
    | 'CALL_INITIATED'
    | 'CALL_BUSY'
    | 'ACCEPTED'
    | 'RINGING'
    | 'DECLINED'
    | 'ENDED'
    | 'CANCELLED'
    | (string & {});
  callId?: string;
  callerId: string;
  callerName?: string;
  receiverId: string;
  receiverName?: string;
  channelName: string;
  agoraAppId: string;
  agoraToken: string;
  callType?: 'VOICE' | 'VIDEO';
  startedAt?: string;
  reason?: string;
}

class CallService {
  /**
   * 1. Start a call by asking Spring Boot to create room & tokens
   */
  async initiateCall(
    receiverId: string,
    callType: 'VOICE' | 'VIDEO' = 'VOICE',
    callerId?: string
  ): Promise<CallSignalPayload> {
    return apiClient.post<CallSignalPayload>('/call/initiate', {
      callerId,
      receiverId,
      callType,
    });
  }

  /**
   * 2. Accept call via REST (works without an open WebSocket)
   */
  async acceptCall(callId: string): Promise<CallSignalPayload> {
    return apiClient.post<CallSignalPayload>(`/api/calls/${encodeURIComponent(callId)}/accept`);
  }

  /**
   * 3. Decline call via REST
   */
  async declineCall(callId: string, reason: string = 'DECLINED'): Promise<CallSignalPayload> {
    return apiClient.post<CallSignalPayload>(`/api/calls/${encodeURIComponent(callId)}/decline`, {
      reason,
    });
  }

  /**
   * 4. Cancel outgoing call before answer via REST
   */
  async cancelCall(callId: string): Promise<CallSignalPayload> {
    return apiClient.post<CallSignalPayload>(`/api/calls/${encodeURIComponent(callId)}/cancel`);
  }

  /**
   * 5. End active or ongoing call via REST
   */
  async endCall(callId: string): Promise<CallSignalPayload> {
    return apiClient.post<CallSignalPayload>(`/api/calls/${encodeURIComponent(callId)}/end`);
  }

  /**
   * 6. Fetch call details via REST
   */
  async getCallDetails(callId: string): Promise<CallSignalPayload> {
    return apiClient.get<CallSignalPayload>(`/api/calls/${encodeURIComponent(callId)}`);
  }

  /**
   * 6. Send live call signals (Answer, Reject, End) via WebSocket
   */
  sendCallSignal(signal: CallSignalPayload): void {
    websocketService.sendCallSignal(signal);
  }

  /**
   * 7. Listen for incoming calls & call events on /user/queue/call
   */
  /**
   * Subscribe directly to this call room's topic for guaranteed signaling
   */
  subscribeToCallRoom(callId: string): () => void {
    return websocketService.subscribeToCallRoom(callId);
  }

  subscribeToCallSignals(callback: (signal: CallSignalPayload) => void): () => void {
    return websocketService.subscribeToCall(callback);
  }
}

export const callService = new CallService();

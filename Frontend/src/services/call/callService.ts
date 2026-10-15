import { apiClient } from '@/services/api/apiClient';
import { websocketService } from '@/services/websocket/websocketService';

export interface CallSignalPayload {
  type: 'CALL_OFFER' | 'CALL_ANSWER' | 'CALL_REJECT' | 'CALL_END' | 'CALL_INITIATED';
  callerId: string;
  callerName?: string;
  receiverId: string;
  receiverName?: string;
  channelName: string;
  agoraAppId: string;
  agoraToken: string;
  callType?: 'VOICE' | 'VIDEO';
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
   * 2. Send live call signals (Answer, Reject, End) via WebSocket
   */
  sendCallSignal(signal: CallSignalPayload): void {
    websocketService.sendCallSignal(signal);
  }

  /**
   * 3. Listen for incoming calls & call events on /user/queue/call
   */
  subscribeToCallSignals(callback: (signal: CallSignalPayload) => void): () => void {
    return websocketService.subscribeToCall(callback);
  }
}

export const callService = new CallService();


import React, { createContext, useContext } from 'react';
import { CallModal } from '@/components/call/CallModal';
import { CallState, useVoiceCall } from '@/hooks/useVoiceCall';
import { CallSignalPayload } from '@/services/call/callService';

interface CallContextType {
  callState: CallState;
  activeCall: CallSignalPayload | null;
  callDuration: number;
  isMuted: boolean;
  isSpeakerOn: boolean;
  isVideoMuted: boolean;
  isFrontCamera: boolean;
  remoteUid: number | null;
  setIncomingCall: (signal: CallSignalPayload) => void;
  startCall: (receiverId: string, receiverName?: string, callType?: 'VOICE' | 'VIDEO') => Promise<void>;
  /** Resolves true once joined, false when the call could not be answered (e.g. it already ended). */
  acceptCall: (incoming?: CallSignalPayload) => Promise<boolean>;
  rejectCall: (incoming?: CallSignalPayload) => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleSpeaker: () => void;
  switchCamera: () => void;
  toggleVideoMute: () => void;
}

const CallContext = createContext<CallContextType | undefined>(undefined);

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const call = useVoiceCall();

  return (
    <CallContext.Provider value={call}>
      {children}
      {/* Global Call UI Overlay (Accessible across all screens) */}
      <CallModal
        visible={call.callState !== 'IDLE'}
        callState={call.callState}
        activeCall={call.activeCall}
        callDuration={call.callDuration}
        isMuted={call.isMuted}
        isSpeakerOn={call.isSpeakerOn}
        isVideoMuted={call.isVideoMuted}
        isFrontCamera={call.isFrontCamera}
        remoteUid={call.remoteUid}
        onAccept={() => { call.acceptCall(); }}
        onReject={() => { call.rejectCall(); }}
        onEndCall={() => { call.endCall(); }}
        onToggleMute={call.toggleMute}
        onToggleSpeaker={call.toggleSpeaker}
        onSwitchCamera={call.switchCamera}
        onToggleVideoMute={call.toggleVideoMute}
      />
    </CallContext.Provider>
  );
};

export const useCall = (): CallContextType => {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
};

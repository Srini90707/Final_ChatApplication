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
  startCall: (receiverId: string, receiverName?: string) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleSpeaker: () => void;
}

const CallContext = createContext<CallContextType | undefined>(undefined);

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const voiceCall = useVoiceCall();

  return (
    <CallContext.Provider value={voiceCall}>
      {children}
      {/* Global Call UI Overlay (Accessible across all screens) */}
      <CallModal
        visible={voiceCall.callState !== 'IDLE'}
        callState={voiceCall.callState}
        activeCall={voiceCall.activeCall}
        callDuration={voiceCall.callDuration}
        isMuted={voiceCall.isMuted}
        isSpeakerOn={voiceCall.isSpeakerOn}
        onAccept={voiceCall.acceptCall}
        onReject={voiceCall.rejectCall}
        onEndCall={voiceCall.endCall}
        onToggleMute={voiceCall.toggleMute}
        onToggleSpeaker={voiceCall.toggleSpeaker}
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

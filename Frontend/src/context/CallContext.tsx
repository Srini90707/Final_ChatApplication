import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CallModal } from '@/components/call/CallModal';
import { MinimizedCallBar } from '@/components/call/MinimizedCallBar';
import { CallState, useVoiceCall } from '@/hooks/useVoiceCall';
import { CallSignalPayload } from '@/services/call/callService';

/** What screens can do with calls. Never changes, so using it never re-renders a screen. */
export interface CallActions {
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

/**
 * The current call. The call timer (callDuration) is deliberately not here: it changes every
 * second and only the call screen (CallModal) shows it. Before, every screen using this context,
 * including the whole chat screen, re-rendered once a second during a call.
 */
export interface CallStateValue {
  callState: CallState;
  activeCall: CallSignalPayload | null;
  isMuted: boolean;
  isSpeakerOn: boolean;
  isVideoMuted: boolean;
  isFrontCamera: boolean;
  remoteUid: number | null;
}

type CallContextType = CallStateValue & CallActions;

const CallStateContext = createContext<CallStateValue | undefined>(undefined);
const CallActionsContext = createContext<CallActions | undefined>(undefined);

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const call = useVoiceCall();

  // The call screen can be shrunk to a floating bubble so the app can be used during a call.
  const [isMinimized, setIsMinimized] = useState(false);
  const canMinimize = call.callState === 'CALLING' || call.callState === 'CONNECTED';
  // A call that ends, or a new one ringing, always starts on the full call screen.
  if (isMinimized && !canMinimize) setIsMinimized(false);

  // Stable wrappers that always call the latest functions from useVoiceCall.
  const latest = useRef(call);
  useEffect(() => {
    latest.current = call;
  });
  const actions = useMemo<CallActions>(
    () => ({
      setIncomingCall: (signal) => latest.current.setIncomingCall(signal),
      startCall: (receiverId, receiverName, callType) =>
        latest.current.startCall(receiverId, receiverName, callType),
      acceptCall: (incoming) => latest.current.acceptCall(incoming),
      rejectCall: (incoming) => latest.current.rejectCall(incoming),
      endCall: () => latest.current.endCall(),
      toggleMute: () => latest.current.toggleMute(),
      toggleSpeaker: () => latest.current.toggleSpeaker(),
      switchCamera: () => latest.current.switchCamera(),
      toggleVideoMute: () => latest.current.toggleVideoMute(),
    }),
    []
  );

  const { callState, activeCall, isMuted, isSpeakerOn, isVideoMuted, isFrontCamera, remoteUid } = call;
  const state = useMemo<CallStateValue>(
    () => ({ callState, activeCall, isMuted, isSpeakerOn, isVideoMuted, isFrontCamera, remoteUid }),
    [callState, activeCall, isMuted, isSpeakerOn, isVideoMuted, isFrontCamera, remoteUid]
  );

  return (
    <CallActionsContext.Provider value={actions}>
      <CallStateContext.Provider value={state}>
        {children}
        {/* Global Call UI Overlay (Accessible across all screens) */}
        <CallModal
          visible={call.callState !== 'IDLE' && !(isMinimized && canMinimize)}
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
          onMinimize={() => setIsMinimized(true)}
        />
        {isMinimized && canMinimize && (
          <MinimizedCallBar
            callState={call.callState as 'CALLING' | 'CONNECTED'}
            activeCall={call.activeCall}
            callDuration={call.callDuration}
            isMuted={call.isMuted}
            isVideoMuted={call.isVideoMuted}
            remoteUid={call.remoteUid}
            onExpand={() => setIsMinimized(false)}
            onEndCall={() => { call.endCall(); }}
            onToggleMute={call.toggleMute}
          />
        )}
      </CallStateContext.Provider>
    </CallActionsContext.Provider>
  );
};

/** Call actions only (start a call, hang up...). Screens using only this never re-render for calls. */
export const useCallActions = (): CallActions => {
  const actions = useContext(CallActionsContext);
  if (!actions) {
    throw new Error('useCallActions must be used within a CallProvider');
  }
  return actions;
};

/** Call state and actions. Re-renders when the call changes state (not every second). */
export const useCall = (): CallContextType => {
  const state = useContext(CallStateContext);
  const actions = useContext(CallActionsContext);
  if (!state || !actions) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return useMemo(() => ({ ...state, ...actions }), [state, actions]);
};

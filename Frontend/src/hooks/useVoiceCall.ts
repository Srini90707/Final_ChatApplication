import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import notifee from '@notifee/react-native';
import type { IRtcEngine } from 'react-native-agora';
import { useAuth } from '@/hooks/useAuth';
import { callService, CallSignalPayload } from '@/services/call/callService';
import { notificationService } from '@/services/notification/notificationService';
import { requestCallPermissions } from '@/utils/callPermissions';

// Gracefully attempt to load Agora RTC native module (available only in native builds / APK)
let createAgoraRtcEngineFn: (() => IRtcEngine) | null = null;
let ChannelProfileTypeEnum = { ChannelProfileCommunication: 0 };
let ClientRoleTypeEnum = { ClientRoleBroadcaster: 1 };
let isAgoraSupported = false;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const agoraModule = require('react-native-agora');
  if (agoraModule && typeof agoraModule.createAgoraRtcEngine === 'function') {
    createAgoraRtcEngineFn = agoraModule.createAgoraRtcEngine;
    ChannelProfileTypeEnum = agoraModule.ChannelProfileType || ChannelProfileTypeEnum;
    ClientRoleTypeEnum = agoraModule.ClientRoleType || ClientRoleTypeEnum;
    isAgoraSupported = true;
  }
} catch {
  // In Expo Go, native Agora C++ modules are not linked.
  isAgoraSupported = false;
}

export type CallState = 'IDLE' | 'CALLING' | 'INCOMING' | 'CONNECTED';

export function useVoiceCall() {
  const { user: currentUser } = useAuth();
  const [callState, setCallState] = useState<CallState>('IDLE');
  const [activeCall, setActiveCall] = useState<CallSignalPayload | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [remoteUid, setRemoteUid] = useState<number | null>(null);

  const callStateRef = useRef<CallState>('IDLE');
  const activeCallRef = useRef<CallSignalPayload | null>(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  const agoraEngineRef = useRef<IRtcEngine | null>(null);

  const isVideoRef = useRef(false);
  useEffect(() => {
    isVideoRef.current = activeCall?.callType === 'VIDEO';
  }, [activeCall?.callType]);

  // 1. Leave and Clean Up Channel
  const leaveAgoraChannel = useCallback(() => {
    if (agoraEngineRef.current) {
      try {
        agoraEngineRef.current.stopPreview();
        agoraEngineRef.current.disableVideo();
      } catch {
        // Safe ignore
      }
      agoraEngineRef.current.leaveChannel();
    }
  }, []);

  // 2. Clean up call state
  const cleanupCall = useCallback(() => {
    leaveAgoraChannel();
    setCallState('IDLE');
    setActiveCall(null);
    setCallDuration(0);
    setIsMuted(false);
    setIsSpeakerOn(true);
    setIsVideoMuted(false);
    setIsFrontCamera(true);
    setRemoteUid(null);
  }, [leaveAgoraChannel]);

  // Ref to invoke cleanup inside Agora event callbacks
  const cleanupCallRef = useRef(cleanupCall);
  useEffect(() => {
    cleanupCallRef.current = cleanupCall;
  }, [cleanupCall]);

  // 3. Initialize Agora RTC Engine
  const setupAgora = useCallback(async (appId: string, isVideo: boolean = false) => {
    isVideoRef.current = isVideo;

    if (!isAgoraSupported || !createAgoraRtcEngineFn) {
      console.warn('[Agora] Native module not available. Calling requires native build/APK.');
      return;
    }

    try {
      let engine = agoraEngineRef.current;
      if (!engine) {
        engine = createAgoraRtcEngineFn();
        engine.initialize({ appId });
        agoraEngineRef.current = engine;
      }

      engine.enableAudio();
      engine.setChannelProfile(ChannelProfileTypeEnum.ChannelProfileCommunication);
      engine.enableLocalAudio(true);
      engine.setEnableSpeakerphone(true);
      engine.muteLocalAudioStream(false);
      engine.muteAllRemoteAudioStreams(false);
      engine.adjustRecordingSignalVolume(100);
      engine.adjustPlaybackSignalVolume(100);

      if (isVideo) {
        engine.enableVideo();
        engine.startPreview();
        engine.enableLocalVideo(true);
        engine.muteLocalVideoStream(false);
        engine.muteAllRemoteVideoStreams(false);
      } else {
        try {
          engine.stopPreview();
          engine.disableVideo();
        } catch {
          // Non-fatal
        }
      }

      // Event handlers
      engine.registerEventHandler({
        onJoinChannelSuccess: (connection, elapsed) => {
          console.log('[Agora] Successfully joined channel:', connection.channelId, 'localUid:', connection.localUid, 'elapsed:', elapsed);
          engine?.muteLocalAudioStream(false);
          engine?.muteAllRemoteAudioStreams(false);
          if (isVideoRef.current) {
            engine?.enableLocalVideo(true);
            engine?.muteLocalVideoStream(false);
            engine?.muteAllRemoteVideoStreams(false);
          }
        },
        onUserJoined: (_connection, uid) => {
          console.log('[Agora] Remote user joined channel:', uid);
          setRemoteUid(uid);
          setCallState('CONNECTED');
          engine?.muteLocalAudioStream(false);
          engine?.muteAllRemoteAudioStreams(false);
          if (isVideoRef.current) {
            engine?.muteAllRemoteVideoStreams(false);
          }
        },
        onUserOffline: (_connection, uid, reason) => {
          console.log('[Agora] Remote user offline:', uid, 'reason:', reason);
          setRemoteUid(null);
          cleanupCallRef.current();
        },
        onError: (err, msg) => {
          console.warn('[Agora Error]:', err, msg);
        },
      });
    } catch (e) {
      console.warn('Failed to initialize Agora RTC engine', e);
    }
  }, []);

  // 4. Join the Agora Audio/Video Channel
  const joinAgoraChannel = useCallback(
    async (token: string, channelName: string, isVideo: boolean = false) => {
      try {
        if (!agoraEngineRef.current) return;

        console.log('[Agora] Joining channel:', channelName, 'isVideo:', isVideo, 'with token length:', token?.length);
        const engine = agoraEngineRef.current;
        engine.enableAudio();
        engine.enableLocalAudio(true);
        engine.muteLocalAudioStream(false);
        engine.muteAllRemoteAudioStreams(false);

        if (isVideo) {
          engine.enableVideo();
          engine.startPreview();
          engine.enableLocalVideo(true);
          engine.muteLocalVideoStream(false);
          engine.muteAllRemoteVideoStreams(false);
        }

        const joinCode = engine.joinChannel(token, channelName, 0, {
          clientRoleType: ClientRoleTypeEnum.ClientRoleBroadcaster,
          publishMicrophoneTrack: true,
          autoSubscribeAudio: true,
          enableAudioRecordingOrPlayout: true,
          publishCameraTrack: isVideo,
          autoSubscribeVideo: isVideo,
        });
        console.log('[Agora] joinChannel returned code:', joinCode);
      } catch (err) {
        console.warn('Error joining Agora channel:', err);
      }
    },
    []
  );

  // 5. Listen for Call Signals (Both via live WebSocket and Push Notifications)
  useEffect(() => {
    // 5a. WebSocket incoming signal
    const unsubscribeWs = callService.subscribeToCallSignals((signal) => {
      switch (signal.type) {
        case 'CALL_OFFER':
          // 1. Busy check: if user is already on a call, auto-reject as BUSY
          if (callStateRef.current !== 'IDLE') {
            if (signal.callId) {
              callService.declineCall(signal.callId, 'BUSY').catch(() => {});
            }
            return;
          }
          // 2. Deduplication check: ignore if already handling this callId
          if (signal.callId && activeCallRef.current?.callId === signal.callId) {
            return;
          }
          setActiveCall(signal);
          setCallState('INCOMING');
          break;

        case 'CALL_ANSWER':
          setCallState('CONNECTED');
          break;

        case 'CALL_REJECT':
        case 'CALL_END':
          if (signal.callId) {
            notifee.cancelNotification(signal.callId).catch(() => {});
          }
          cleanupCall();
          break;

        default:
          break;
      }
    });

    // 5b. Push notification incoming call (received in foreground or tapped by user)
    const unsubscribePush = notificationService.addCallNotificationListener((pushCall: any) => {
      // 1. Busy check
      if (callStateRef.current !== 'IDLE') {
        return;
      }
      // 2. Deduplication check
      const pushCallId = pushCall?.callId;
      if (pushCallId && activeCallRef.current?.callId === pushCallId) {
        return;
      }
      setActiveCall({
        type: 'CALL_OFFER',
        callId: pushCallId,
        callerId: pushCall.callerId,
        callerName: pushCall.callerName,
        receiverId: pushCall.receiverId,
        channelName: pushCall.channelName,
        agoraAppId: pushCall.agoraAppId,
        agoraToken: pushCall.agoraToken,
        callType: pushCall.callType || 'VOICE',
      });
      setCallState('INCOMING');
    });

    return () => {
      unsubscribeWs();
      unsubscribePush?.();
    };
  }, [cleanupCall]);

  // 6. Timer for Call Duration
  useEffect(() => {
    if (callState !== 'CONNECTED') return;

    const interval = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [callState]);

  // Action: Start Outgoing Call
  const startCall = useCallback(
    async (receiverId: string, receiverName?: string, callType: 'VOICE' | 'VIDEO' = 'VOICE') => {
      if (!isAgoraSupported) {
        Alert.alert(
          'Calling in Native Build Only',
          'Voice and video calling require native Agora modules which are not supported in Expo Go. Please run the native build (APK) or install the generated APK.'
        );
        return;
      }

      if (!receiverId) {
        Alert.alert('Call Error', 'Receiver ID is missing.');
        return;
      }

      const isVideo = callType === 'VIDEO';

      // Check & request runtime permissions (Mic always, Camera for video calls)
      const hasPermission = await requestCallPermissions(true, isVideo);
      if (!hasPermission) {
        return;
      }

      const callerId = currentUser?.id || currentUser?.mobileNumber;

      try {
        setCallState('CALLING');
        setIsSpeakerOn(true);
        setIsMuted(false);
        setIsVideoMuted(false);
        setRemoteUid(null);

        const callData = await callService.initiateCall(receiverId, callType, callerId);
        setActiveCall({ ...callData, receiverName, callType });

        // Initialize Agora and join room
        await setupAgora(callData.agoraAppId, isVideo);
        await joinAgoraChannel(callData.agoraToken, callData.channelName, isVideo);
      } catch (err: unknown) {
        console.warn('Failed to initiate call:', err);
        cleanupCall();
        const errorMessage = (err as Error)?.message || 'Could not initiate call. Please check server connection.';
        Alert.alert('Call Failed', errorMessage);
      }
    },
    [currentUser, setupAgora, joinAgoraChannel, cleanupCall]
  );

  // Action: Accept Incoming Call
  const acceptCall = useCallback(async () => {
    if (!activeCall) return;

    if (activeCall.callId) {
      notifee.cancelNotification(activeCall.callId).catch(() => {});
    }

    if (!isAgoraSupported) {
      Alert.alert(
        'Calling in Native Build Only',
        'Voice and video calling require native Agora modules which are not supported in Expo Go. Please run the native build (APK).'
      );
      cleanupCall();
      return;
    }

    const isVideo = activeCall.callType === 'VIDEO';

    // Check & request runtime permissions
    const hasPermission = await requestCallPermissions(true, isVideo);
    if (!hasPermission) {
      return;
    }

    try {
      setIsSpeakerOn(true);
      setIsMuted(false);
      setIsVideoMuted(false);

      // 1. Tell caller we accepted
      callService.sendCallSignal({
        ...activeCall,
        type: 'CALL_ANSWER',
      });

      // 2. Join the Agora room
      await setupAgora(activeCall.agoraAppId, isVideo);
      await joinAgoraChannel(activeCall.agoraToken, activeCall.channelName, isVideo);
      setCallState('CONNECTED');
    } catch (err) {
      console.warn('Failed to accept call:', err);
      cleanupCall();
    }
  }, [activeCall, setupAgora, joinAgoraChannel, cleanupCall]);

  // Action: Reject Incoming Call
  const rejectCall = useCallback(() => {
    if (activeCall) {
      if (activeCall.callId) {
        notifee.cancelNotification(activeCall.callId).catch(() => {});
        callService.declineCall(activeCall.callId, 'DECLINED').catch(() => {});
      }
      callService.sendCallSignal({
        ...activeCall,
        type: 'CALL_REJECT',
      });
    }
    cleanupCall();
  }, [activeCall, cleanupCall]);

  // Action: Hang Up / End Call
  const endCall = useCallback(() => {
    if (activeCall) {
      if (activeCall.callId) {
        notifee.cancelNotification(activeCall.callId).catch(() => {});
        callService.cancelCall(activeCall.callId).catch(() => {});
      }
      callService.sendCallSignal({
        ...activeCall,
        type: 'CALL_END',
      });
    }
    cleanupCall();
  }, [activeCall, cleanupCall]);

  // Action: Toggle Microphone Mute
  const toggleMute = useCallback(() => {
    if (agoraEngineRef.current) {
      const nextMuted = !isMuted;
      agoraEngineRef.current.muteLocalAudioStream(nextMuted);
      setIsMuted(nextMuted);
    }
  }, [isMuted]);

  // Action: Toggle Speakerphone
  const toggleSpeaker = useCallback(() => {
    if (agoraEngineRef.current) {
      const nextSpeaker = !isSpeakerOn;
      agoraEngineRef.current.setEnableSpeakerphone(nextSpeaker);
      setIsSpeakerOn(nextSpeaker);
    }
  }, [isSpeakerOn]);

  // Action: Switch Camera (Front <-> Back)
  const switchCamera = useCallback(() => {
    if (agoraEngineRef.current) {
      agoraEngineRef.current.switchCamera();
      setIsFrontCamera((prev) => !prev);
    }
  }, []);

  // Action: Toggle Local Video Stream Mute (Camera ON / OFF)
  const toggleVideoMute = useCallback(() => {
    if (agoraEngineRef.current) {
      const nextMuted = !isVideoMuted;
      agoraEngineRef.current.muteLocalVideoStream(nextMuted);
      setIsVideoMuted(nextMuted);
    }
  }, [isVideoMuted]);

  return {
    callState,
    activeCall,
    callDuration,
    isMuted,
    isSpeakerOn,
    isVideoMuted,
    isFrontCamera,
    remoteUid,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleSpeaker,
    switchCamera,
    toggleVideoMute,
  };
}

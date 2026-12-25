import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import notifee from '@/services/notification/notifeeWrapper';
import type { IRtcEngine } from 'react-native-agora';
import { useAuth } from '@/hooks/useAuth';
import { callService, CallSignalPayload } from '@/services/call/callService';
import { callSounds } from '@/services/call/callSounds';
import { websocketService } from '@/services/websocket/websocketService';
import {
  cancelIncomingCallNotification,
  displayIncomingCallNotification,
  onCallPush,
} from '@/services/notification/callNotifications';
import { requestCallPermissions } from '@/utils/callPermissions';

// Gracefully attempt to load Agora RTC native module (available in native builds / APK)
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

/**
 * Local safety net: stop ringing if no answer/cancel/timeout signal arrives (e.g. the socket dropped).
 * Slightly longer than the server's ring window (~32-37 s), whose CALL_END normally arrives first.
 */
const LOCAL_RING_TIMEOUT_MS = 45_000;

/** A connected call whose network cannot recover within this time is ended. */
const RECONNECT_GIVE_UP_MS = 30_000;

/**
 * The Agora App ID is the same for every call. Remembering it lets the next outgoing call start
 * the engine while the /call/initiate request is still in flight, instead of after it.
 */
let lastAgoraAppId: string | null = null;

export function useVoiceCall() {
  const { user: currentUser } = useAuth();
  const [callState, setCallState] = useState<CallState>('IDLE');
  const [activeCall, setActiveCall] = useState<CallSignalPayload | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  // Voice calls start on the earpiece (like a phone call), video calls on the loudspeaker.
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [remoteUid, setRemoteUid] = useState<number | null>(null);

  const callStateRef = useRef<CallState>('IDLE');
  /** Calls already ended on this device, so repeated end/decline signals are ignored. */
  const endedCallIdsRef = useRef<Set<string>>(new Set());
  const activeCallRef = useRef<CallSignalPayload | null>(null);
  const agoraEngineRef = useRef<IRtcEngine | null>(null);
  const eventHandlerRef = useRef<any>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Audio route the call should use (true = loudspeaker). Agora resets routing at several points
   * (joining, the other person joining, answering), so it is re-applied there from this ref instead
   * of being forced to the loudspeaker as before.
   */
  const speakerOnRef = useRef(false);
  const setSpeakerRoute = useCallback((on: boolean) => {
    speakerOnRef.current = on;
    setIsSpeakerOn(on);
  }, []);
  /** Latest endCall, for Agora callbacks registered before it was (re)created. */
  const endCallRef = useRef<() => void>(() => {});

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  const isVideoRef = useRef(false);
  useEffect(() => {
    isVideoRef.current = activeCall?.callType === 'VIDEO';
  }, [activeCall?.callType]);

  // 1. Leave and Clean Up Channel
  const leaveAgoraChannel = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (agoraEngineRef.current) {
      try {
        if (eventHandlerRef.current) {
          agoraEngineRef.current.unregisterEventHandler(eventHandlerRef.current);
          eventHandlerRef.current = null;
        }
        agoraEngineRef.current.stopPreview();
        agoraEngineRef.current.disableVideo();
      } catch {
        // Safe ignore
      }
      try {
        agoraEngineRef.current.leaveChannel();
      } catch {
        // Safe ignore
      }
    }
  }, []);

  // 2. Clean up call state
  const cleanupCall = useCallback(() => {
    leaveAgoraChannel();
    setCallState('IDLE');
    setActiveCall(null);
    setCallDuration(0);
    setIsMuted(false);
    setSpeakerRoute(false);
    setIsVideoMuted(false);
    setIsFrontCamera(true);
    setRemoteUid(null);
  }, [leaveAgoraChannel, setSpeakerRoute]);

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
      lastAgoraAppId = appId;

      // Unregister any previous handler to prevent duplicate event listener leaks
      if (eventHandlerRef.current) {
        try {
          engine.unregisterEventHandler(eventHandlerRef.current);
        } catch {}
      }

      // Event handlers with speakerphone and volume guarantees
      const handler = {
        onJoinChannelSuccess: (connection: any, elapsed: number) => {
          console.log('[Agora] Successfully joined channel:', connection.channelId, 'localUid:', connection.localUid, 'elapsed:', elapsed);
          try {
            engine?.setDefaultAudioRouteToSpeakerphone(speakerOnRef.current);
            engine?.setEnableSpeakerphone(speakerOnRef.current);
            engine?.muteLocalAudioStream(false);
            engine?.muteAllRemoteAudioStreams(false);
            if (isVideoRef.current) {
              engine?.enableLocalVideo(true);
              engine?.muteLocalVideoStream(false);
              engine?.muteAllRemoteVideoStreams(false);
            }
          } catch (e) {
            console.warn('[Agora] onJoinChannelSuccess config warning:', e);
          }
        },
        onUserJoined: (_connection: any, uid: number) => {
          console.log('[Agora] Remote user joined channel:', uid);
          setRemoteUid(uid);
          setCallState('CONNECTED');
          try {
            engine?.setDefaultAudioRouteToSpeakerphone(speakerOnRef.current);
            engine?.setEnableSpeakerphone(speakerOnRef.current);
            engine?.muteLocalAudioStream(false);
            engine?.muteAllRemoteAudioStreams(false);
            if (isVideoRef.current) {
              engine?.muteAllRemoteVideoStreams(false);
            }
          } catch (e) {
            console.warn('[Agora] onUserJoined config warning:', e);
          }
        },
        onRemoteVideoStateChanged: (_connection: any, uid: number, state: number) => {
          console.log('[Agora] onRemoteVideoStateChanged:', uid, 'state:', state);
          if (uid && state > 0) {
            setRemoteUid(uid);
          }
        },
        onRemoteAudioStateChanged: (_connection: any, uid: number, state: number) => {
          console.log('[Agora] onRemoteAudioStateChanged:', uid, 'state:', state);
          if (uid && state > 0) {
            setRemoteUid(uid);
          }
        },
        onUserOffline: (_connection: any, uid: number, reason: number) => {
          console.log('[Agora] Remote user offline:', uid, 'reason:', reason);
          setRemoteUid(null);
          // The other side left without hanging up (app killed, network lost): end the call on the
          // server too, otherwise both users stay "busy" until the server's 2-hour cleanup.
          const callId = activeCallRef.current?.callId;
          if (callId) callService.endCall(callId).catch(() => {});
          cleanupCallRef.current();
        },
        onConnectionStateChanged: (_connection: any, state: number) => {
          // 4 = reconnecting, 3 = connected, 5 = failed (see ConnectionStateType). Agora keeps
          // retrying for up to 20 minutes; a call that cannot recover within RECONNECT_GIVE_UP_MS
          // is ended, instead of leaving both people on a silent call.
          if (state === 4) {
            if (!reconnectTimerRef.current) {
              reconnectTimerRef.current = setTimeout(() => {
                reconnectTimerRef.current = null;
                endCallRef.current();
              }, RECONNECT_GIVE_UP_MS);
            }
          } else {
            if (reconnectTimerRef.current) {
              clearTimeout(reconnectTimerRef.current);
              reconnectTimerRef.current = null;
            }
            if (state === 5) endCallRef.current();
          }
        },
        onError: (err: number, msg: string) => {
          console.warn('[Agora Error]:', err, msg);
        },
      };

      engine.registerEventHandler(handler);
      eventHandlerRef.current = handler;

      // Ensure audio and loudspeaker routing
      engine.enableAudio();
      engine.setChannelProfile(ChannelProfileTypeEnum.ChannelProfileCommunication);
      engine.enableLocalAudio(true);
      engine.setDefaultAudioRouteToSpeakerphone(speakerOnRef.current);
      engine.setEnableSpeakerphone(speakerOnRef.current);
      engine.muteLocalAudioStream(false);
      engine.muteAllRemoteAudioStreams(false);
      engine.adjustRecordingSignalVolume(100);
      engine.adjustPlaybackSignalVolume(100);

      if (isVideo) {
        // 640x360 @ 15 fps: sharp on a phone screen, and far lighter on CPU, battery and data
        // than the SDK default, so video stays smooth on weaker networks and devices.
        try {
          engine.setVideoEncoderConfiguration({
            dimensions: { width: 640, height: 360 },
            frameRate: 15,
            bitrate: 0, // standard bitrate for the resolution, adapted to the network
          });
        } catch {
          // Non-fatal: the SDK default is used
        }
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
    } catch (e) {
      console.warn('Failed to initialize Agora RTC engine', e);
    }
  }, []);

  // 4. Join the Agora Audio/Video Channel
  const joinAgoraChannel = useCallback(
    async (token: string, channelName: string, isVideo: boolean = false) => {
      try {
        if (!agoraEngineRef.current) return;

        if (!channelName || !token) {
          console.warn('[Agora] Cannot join channel: missing channelName or token', {
            channelName,
            hasToken: Boolean(token),
          });
          return;
        }

        console.log('[Agora] Joining channel:', channelName, 'isVideo:', isVideo, 'with token length:', token?.length);
        const engine = agoraEngineRef.current;

        engine.enableAudio();
        engine.enableLocalAudio(true);
        engine.setDefaultAudioRouteToSpeakerphone(speakerOnRef.current);
        engine.setEnableSpeakerphone(speakerOnRef.current);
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
        if (joinCode < 0) {
          console.warn('[Agora] joinChannel error code:', joinCode);
          if (joinCode === -17) {
            setTimeout(() => {
              try {
                const retryCode = engine.joinChannel(token, channelName, 0, {
                  clientRoleType: ClientRoleTypeEnum.ClientRoleBroadcaster,
                  publishMicrophoneTrack: true,
                  autoSubscribeAudio: true,
                  enableAudioRecordingOrPlayout: true,
                  publishCameraTrack: isVideo,
                  autoSubscribeVideo: isVideo,
                });
                console.log('[Agora] joinChannel retry code:', retryCode);
              } catch (e) {
                console.warn('[Agora] joinChannel retry exception:', e);
              }
            }, 300);
          }
        }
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
          // 1. Deduplication check: ignore duplicate signals if already handling this exact callId
          if (signal.callId && activeCallRef.current?.callId === signal.callId) {
            return;
          }
          // 2. Busy check: only if user is already on a DIFFERENT call, auto-reject as BUSY
          if (callStateRef.current !== 'IDLE') {
            if (signal.callId) {
              callService.declineCall(signal.callId, 'BUSY').catch(() => {});
            }
            return;
          }
          setActiveCall(signal);
          setCallState('INCOMING');
          break;

        case 'CALL_ANSWER':
          console.log('[useVoiceCall] CALL_ANSWER received via WebSocket');
          setCallState('CONNECTED');
          if (agoraEngineRef.current) {
            try {
              agoraEngineRef.current.setEnableSpeakerphone(speakerOnRef.current);
              agoraEngineRef.current.muteLocalAudioStream(false);
              agoraEngineRef.current.muteAllRemoteAudioStreams(false);
              if (isVideoRef.current) {
                agoraEngineRef.current.enableLocalVideo(true);
                agoraEngineRef.current.muteLocalVideoStream(false);
                agoraEngineRef.current.muteAllRemoteVideoStreams(false);
              }
            } catch (e) {
              console.warn('[useVoiceCall] CALL_ANSWER stream unmuting warning:', e);
            }
          }
          break;

        case 'CALL_REJECT':
        case 'CALL_END': {
          if (signal.callId) {
            notifee.cancelNotification(signal.callId).catch(() => {});
            // A call ends once: repeats of the same signal (older apps send the decline twice,
            // the server may relay it to several sessions) must not end or alert again.
            if (endedCallIdsRef.current.has(signal.callId)) break;
            // A late signal for an earlier call must not hang up the current one.
            const currentId = activeCallRef.current?.callId;
            if (currentId && currentId !== signal.callId) break;
            endedCallIdsRef.current.add(signal.callId);
            if (endedCallIdsRef.current.size > 20) {
              const oldest = endedCallIdsRef.current.values().next().value;
              if (oldest) endedCallIdsRef.current.delete(oldest);
            }
          }
          const wasCalling = callStateRef.current === 'CALLING';
          cleanupCall();
          // cleanupCall's state change reaches callStateRef only after the next render; set it now
          // so another signal handled before then is not treated as still calling.
          callStateRef.current = 'IDLE';
          if (signal.type === 'CALL_REJECT' && wasCalling) {
            const reason = (signal as any)?.reason;
            Alert.alert(
              reason === 'BUSY' ? 'User Busy' : 'Call Declined',
              reason === 'BUSY'
                ? 'The person you are calling is on another call.'
                : 'Your call was declined.'
            );
          }
          break;
        }

        default:
          break;
      }
    });

    // 5b. FCM call pushes received while the app is open. They are the fallback when the
    //     WebSocket is not connected; the same call arriving on both channels is de-duplicated.
    const unsubscribePush = onCallPush((event) => {
      if (event.kind === 'cancelled') {
        if (activeCallRef.current?.callId === event.callId && callStateRef.current === 'INCOMING') {
          cleanupCall();
        }
        return;
      }
      const { call } = event;
      if (activeCallRef.current?.callId === call.callId) return; // already ringing for this call
      if (callStateRef.current !== 'IDLE') return; // busy: the WebSocket CALL_OFFER answers BUSY
      setActiveCall({
        type: 'CALL_OFFER',
        callId: call.callId,
        callerId: call.callerId,
        callerName: call.callerName,
        receiverId: call.receiverId,
        channelName: call.channelName,
        agoraAppId: call.agoraAppId,
        agoraToken: call.agoraToken,
        callType: call.callType,
      });
      setCallState('INCOMING');
    });

    return () => {
      unsubscribeWs();
      unsubscribePush();
    };
  }, [cleanupCall]);

  // 5c. Ringing like a phone: ringtone + vibration for the callee, ringback tone for the caller.
  //     While the app is in the background the in-app ringtone cannot play, so ringing is handed to
  //     the full-screen call notification and taken back when the app returns to the foreground.
  const ringingCallId = callState === 'INCOMING' ? activeCall?.callId : undefined;
  useEffect(() => {
    if (callState === 'CALLING') {
      callSounds.startRingback();
      return () => callSounds.stop();
    }
    if (callState !== 'INCOMING') {
      callSounds.stop();
      return;
    }

    const ringInApp = () => {
      cancelIncomingCallNotification(ringingCallId); // avoid ringing twice
      const call = activeCallRef.current;
      callSounds.startRingtone({
        callId: ringingCallId,
        callerName: call?.callerName || call?.callerId || 'Incoming call',
        isVideo: call?.callType === 'VIDEO',
      });
    };
    const ringViaNotification = () => {
      callSounds.stop();
      const call = activeCallRef.current;
      if (!call?.callId) return;
      displayIncomingCallNotification({
        callId: call.callId,
        callerId: call.callerId || '',
        callerName: call.callerName || call.callerId || 'Unknown caller',
        receiverId: call.receiverId || '',
        callType: call.callType === 'VIDEO' ? 'VIDEO' : 'VOICE',
        channelName: call.channelName || '',
        agoraAppId: call.agoraAppId || '',
        agoraToken: call.agoraToken || '',
        startedAt: new Date().toISOString(),
      }).catch((err) => console.warn('[useVoiceCall] Could not show call notification:', err));
    };

    // The offer can arrive over a still-open socket while the app is in the background: ring through
    // the notification right away instead of waiting for the (slower) FCM push to do it.
    if (AppState.currentState === 'active') ringInApp();
    else ringViaNotification();
    const sub = AppState.addEventListener('change', (next) => {
      if (callStateRef.current !== 'INCOMING') return;
      if (next === 'active') ringInApp();
      else if (next === 'background') ringViaNotification();
    });

    const timeout = setTimeout(() => {
      if (callStateRef.current === 'INCOMING' && activeCallRef.current?.callId === ringingCallId) {
        cancelIncomingCallNotification(ringingCallId);
        cleanupCallRef.current();
      }
    }, LOCAL_RING_TIMEOUT_MS);

    return () => {
      sub.remove();
      clearTimeout(timeout);
      callSounds.stop();
    };
  }, [callState, ringingCallId]);

  // Stop any call sound if the provider unmounts (e.g. logout).
  useEffect(() => () => callSounds.stop(), []);

  // 5d. Active polling while in CALLING state (guarantees caller transitions to CONNECTED immediately when receiver accepts)
  useEffect(() => {
    if (callState !== 'CALLING' || !activeCall?.callId) return;

    // Safety net only: the answer normally arrives instantly as a WebSocket signal. Polling every
    // second cost up to 60 requests per ringing call (and overlapping ones on a slow network);
    // now one request in flight at most, every 3 s (every 1.5 s while the socket is down).
    let isPolling = true;
    let inFlight = false;
    let lastPollAt = 0;
    const pollInterval = setInterval(async () => {
      if (!isPolling || callStateRef.current !== 'CALLING' || inFlight) return;
      const every = websocketService.getConnectionStatus() ? 3000 : 1500;
      if (Date.now() - lastPollAt < every) return;
      lastPollAt = Date.now();
      inFlight = true;
      try {
        const details = await callService.getCallDetails(activeCall.callId!);
        if (!isPolling || callStateRef.current !== 'CALLING') return;

        if (details.type === 'ACCEPTED' || details.type === 'CALL_ANSWER') {
          console.log('[useVoiceCall] Call confirmed ACCEPTED via active polling');
          setCallState('CONNECTED');
          if (agoraEngineRef.current) {
            try {
              agoraEngineRef.current.setEnableSpeakerphone(speakerOnRef.current);
              agoraEngineRef.current.muteLocalAudioStream(false);
              agoraEngineRef.current.muteAllRemoteAudioStreams(false);
              if (isVideoRef.current) {
                agoraEngineRef.current.enableLocalVideo(true);
                agoraEngineRef.current.muteLocalVideoStream(false);
                agoraEngineRef.current.muteAllRemoteVideoStreams(false);
              }
            } catch {}
          }
        } else if (
          details.type === 'ENDED' ||
          details.type === 'DECLINED' ||
          details.type === 'CALL_END' ||
          details.type === 'CANCELLED' ||
          details.type === 'CALL_REJECT' ||
          details.type === 'BUSY'
        ) {
          console.log('[useVoiceCall] Call terminated via polling:', details.type);
          cleanupCall();
        }
      } catch {
        // Safe ignore polling error
      } finally {
        inFlight = false;
      }
    }, 500);

    return () => {
      isPolling = false;
      clearInterval(pollInterval);
    };
  }, [callState, activeCall?.callId, cleanupCall]);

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

      // The call screen can be minimized, so the call buttons in chats are reachable mid-call.
      if (callStateRef.current !== 'IDLE') {
        Alert.alert('Already on a call', 'End your current call before starting a new one.');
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
        setSpeakerRoute(isVideo);
        setIsMuted(false);
        setIsVideoMuted(false);
        setRemoteUid(null);

        // Start the request first, then warm up the engine while it is in flight.
        const initiating = callService.initiateCall(receiverId, callType, callerId);
        // A warm-up failure must not abandon the request in flight (the callee would ring for a call
        // the caller already gave up on): it is ignored, and set-up is retried below.
        initiating.catch(() => {});
        if (lastAgoraAppId) await setupAgora(lastAgoraAppId, isVideo).catch(() => {});
        const callData = await initiating;
        if (callData.type === 'CALL_BUSY') {
          cleanupCall();
          Alert.alert('User Busy', 'The person you are calling is currently on another call.');
          return;
        }
        setActiveCall({ ...callData, receiverName, callType });

        if (callData.callId) {
          callService.subscribeToCallRoom(callData.callId);
        }

        // Join the room (the engine is usually ready already; set up now if it is not)
        if (!agoraEngineRef.current || callData.agoraAppId !== lastAgoraAppId) {
          await setupAgora(callData.agoraAppId, isVideo);
        }
        await joinAgoraChannel(callData.agoraToken, callData.channelName, isVideo);
      } catch (err: unknown) {
        console.warn('Failed to initiate call:', err);
        cleanupCall();
        const errorMessage = (err as Error)?.message || 'Could not initiate call. Please check server connection.';
        Alert.alert('Call Failed', errorMessage);
      }
    },
    [currentUser, setupAgora, joinAgoraChannel, cleanupCall, setSpeakerRoute]
  );

  // Expose manual incoming call setter
  const setIncomingCall = useCallback((signal: CallSignalPayload) => {
    setActiveCall(signal);
    setCallState('INCOMING');
  }, []);

  // Action: Accept Incoming Call
  const acceptCall = useCallback(
    async (incoming?: CallSignalPayload | unknown) => {
      // Guard against React Native PressEvent being passed as incoming
      const isValidPayload =
        incoming &&
        typeof incoming === 'object' &&
        !('nativeEvent' in incoming) &&
        !('_dispatchInstances' in incoming) &&
        (('callId' in incoming) || ('channelName' in incoming));

      let callToAccept: CallSignalPayload | null =
        (isValidPayload ? (incoming as CallSignalPayload) : null) ||
        activeCallRef.current ||
        activeCall;

      if (!callToAccept) {
        console.warn('[useVoiceCall] acceptCall called but no activeCall found to accept');
        return false;
      }

      if (callToAccept.callId) {
        notifee.cancelNotification(callToAccept.callId).catch(() => {});
      }

      if (!isAgoraSupported) {
        Alert.alert(
          'Calling in Native Build Only',
          'Voice and video calling require native Agora modules which are not supported in Expo Go. Please run the native build (APK).'
        );
        cleanupCall();
        return false;
      }

      const isVideo = callToAccept.callType === 'VIDEO';

      // Check & request runtime permissions
      const hasPermission = await requestCallPermissions(true, isVideo);
      if (!hasPermission) {
        return false;
      }

      try {
        setSpeakerRoute(isVideo);
        setIsMuted(false);
        setIsVideoMuted(false);

        // 1. Notify server via REST to update DB CallRecord to ACCEPTED and retrieve fresh tokens.
        //    The engine is set up while that request is in flight, so joining starts right after.
        const accepting = callToAccept.callId ? callService.acceptCall(callToAccept.callId) : null;
        const offeredAppId = callToAccept.agoraAppId || lastAgoraAppId;
        accepting?.catch(() => {});
        if (offeredAppId) await setupAgora(offeredAppId, isVideo).catch(() => {});
        if (accepting) {
          try {
            const serverCall = await accepting;
            // The caller hung up (or the call timed out) before the answer reached the server.
            if (serverCall?.type === 'CALL_END') {
              cleanupCall();
              return false;
            }
            if (serverCall) {
              callToAccept = {
                ...callToAccept,
                channelName: serverCall.channelName || callToAccept.channelName,
                agoraToken: serverCall.agoraToken || callToAccept.agoraToken,
                agoraAppId: serverCall.agoraAppId || callToAccept.agoraAppId,
              };
            }
          } catch (e) {
            console.warn('[useVoiceCall] REST acceptCall notice:', e);
          }
        }

        // Fallback: If channelName or agoraToken is still missing, fetch call details
        if ((!callToAccept.channelName || !callToAccept.agoraToken) && callToAccept.callId) {
          try {
            console.log('[useVoiceCall] Fetching call details fallback for tokens...');
            const details = await callService.getCallDetails(callToAccept.callId);
            if (details) {
              callToAccept = {
                ...callToAccept,
                channelName: details.channelName || callToAccept.channelName,
                agoraToken: details.agoraToken || callToAccept.agoraToken,
                agoraAppId: details.agoraAppId || callToAccept.agoraAppId,
              };
            }
          } catch (e) {
            console.warn('[useVoiceCall] getCallDetails fallback error:', e);
          }
        }

        setActiveCall(callToAccept);
        activeCallRef.current = callToAccept;

        if (callToAccept.callId) {
          callService.subscribeToCallRoom(callToAccept.callId);
        }

        // 2. Tell caller directly via WebSocket signal
        callService.sendCallSignal({
          ...callToAccept,
          type: 'CALL_ANSWER',
        });

        // 3. Join the Agora room
        if (callToAccept.channelName && callToAccept.agoraToken) {
          if (!agoraEngineRef.current || callToAccept.agoraAppId !== offeredAppId) {
            await setupAgora(callToAccept.agoraAppId, isVideo);
          }
          await joinAgoraChannel(callToAccept.agoraToken, callToAccept.channelName, isVideo);
          setCallState('CONNECTED');
          return true;
        } else {
          console.warn('[useVoiceCall] Missing channelName or agoraToken, cannot join Agora channel', {
            channelName: callToAccept.channelName,
            hasToken: Boolean(callToAccept.agoraToken),
          });
          Alert.alert('Call Error', 'Could not retrieve call session tokens. Please retry.');
          cleanupCall();
          return false;
        }
      } catch (err) {
        console.warn('Failed to accept call:', err);
        cleanupCall();
        return false;
      }
    },
    [activeCall, setupAgora, joinAgoraChannel, cleanupCall, setSpeakerRoute]
  );

  // Action: Reject Incoming Call
  const rejectCall = useCallback(
    (incoming?: CallSignalPayload | unknown) => {
      const isValidPayload =
        incoming &&
        typeof incoming === 'object' &&
        !('nativeEvent' in incoming) &&
        !('_dispatchInstances' in incoming) &&
        (('callId' in incoming) || ('channelName' in incoming));

      const callToReject =
        (isValidPayload ? (incoming as CallSignalPayload) : null) ||
        activeCallRef.current ||
        activeCall;

      if (callToReject?.callId) {
        notifee.cancelNotification(callToReject.callId).catch(() => {});
        // One decline: the REST call, or the WebSocket signal only if that request fails. Sending
        // both made the caller see "Call declined" twice.
        callService.declineCall(callToReject.callId, 'DECLINED').catch(() => {
          callService.sendCallSignal({ ...callToReject, type: 'CALL_REJECT' });
        });
      }
      cleanupCall();
    },
    [activeCall, cleanupCall]
  );

  // Action: Hang Up / End Call
  const endCall = useCallback(() => {
    if (activeCall) {
      if (activeCall.callId) {
        notifee.cancelNotification(activeCall.callId).catch(() => {});
        callService.endCall(activeCall.callId).catch(() => {
          callService.cancelCall(activeCall.callId!).catch(() => {});
        });
      }
      callService.sendCallSignal({
        ...activeCall,
        type: 'CALL_END',
      });
    }
    cleanupCall();
  }, [activeCall, cleanupCall]);

  useEffect(() => {
    endCallRef.current = endCall;
  }, [endCall]);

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
      const nextSpeaker = !speakerOnRef.current;
      agoraEngineRef.current.setEnableSpeakerphone(nextSpeaker);
      setSpeakerRoute(nextSpeaker);
    }
  }, [setSpeakerRoute]);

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
    setIncomingCall,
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

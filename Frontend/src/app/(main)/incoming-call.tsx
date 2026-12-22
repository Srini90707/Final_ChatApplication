import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import notifee from '@/services/notification/notifeeWrapper';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCall } from '@/context/CallContext';
import { callService } from '@/services/call/callService';
import { callSounds } from '@/services/call/callSounds';

export default function IncomingCallScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    callId: string;
    callerId: string;
    callerName?: string;
    receiverId?: string;
    callType?: string;
    channelName?: string;
    agoraAppId?: string;
    agoraToken?: string;
    startedAt?: string;
    autoAnswer?: string;
  }>();

  const { callId, callerId, callerName, callType, channelName, agoraAppId, agoraToken } = params;
  const isVideo = (callType || '').toUpperCase() === 'VIDEO';
  const isPhone = (str?: string) => !str || /^\+?\d{7,15}$/.test(str.trim());
  const displayName = callerName && !isPhone(callerName) ? callerName : 'Incoming Call';
  const initials = displayName.substring(0, 2).toUpperCase();

  const { acceptCall, rejectCall, setIncomingCall, callState } = useCall();
  const [callStatusText, setCallStatusText] = useState(
    isVideo ? 'Incoming video call...' : 'Incoming voice call...'
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const shouldAutoAnswer = params.autoAnswer === '1';

  // "Accept" was pressed on the notification: never start ringing in-app for this call. Declared
  // before the setIncomingCall effect below, so it runs first.
  useEffect(() => {
    if (shouldAutoAnswer) callSounds.markAnswering(callId);
  }, [shouldAutoAnswer, callId]);

  // Sync call details with CallContext on entry
  useEffect(() => {
    if (callId) {
      setIncomingCall({
        type: 'CALL_OFFER',
        callId,
        callerId: callerId || '',
        callerName: displayName,
        receiverId: params.receiverId || '',
        channelName: channelName || '',
        agoraAppId: agoraAppId || '',
        agoraToken: agoraToken || '',
        callType: isVideo ? 'VIDEO' : 'VOICE',
      });
    }
  }, [callId, callerId, displayName, params.receiverId, channelName, agoraAppId, agoraToken, isVideo, setIncomingCall]);

  // Pulsing animation for avatar
  const pulseAnim1 = useRef(new Animated.Value(1)).current;
  const pulseAnim2 = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulse1 = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim1, {
          toValue: 1.35,
          duration: 1400,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim1, {
          toValue: 1,
          duration: 1400,
          useNativeDriver: true,
        }),
      ])
    );

    const pulse2 = Animated.loop(
      Animated.sequence([
        Animated.delay(400),
        Animated.timing(pulseAnim2, {
          toValue: 1.6,
          duration: 1600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim2, {
          toValue: 1,
          duration: 1600,
          useNativeDriver: true,
        }),
      ])
    );

    pulse1.start();
    pulse2.start();

    return () => {
      pulse1.stop();
      pulse2.stop();
    };
  }, [pulseAnim1, pulseAnim2]);

  // Stop ringtone and close screen when cancelled or ended
  const dismissAndClose = (endMessage?: string) => {
    setIsEnded(true);
    if (callId) {
      notifee.cancelNotification(callId);
    }
    if (endMessage) {
      setCallStatusText(endMessage);
      setTimeout(() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(main)');
        }
      }, 1500);
    } else {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(main)');
      }
    }
  };

  // Auto-dismiss this screen if call connects in global CallModal
  useEffect(() => {
    if (callState === 'CONNECTED') {
      dismissAndClose();
    }
  }, [callState]);

  // 1. 30-Second timeout guard
  useEffect(() => {
    const timer = setTimeout(() => {
      dismissAndClose('Call timed out');
    }, 30000);

    return () => clearTimeout(timer);
  }, []);

  // 2. Listen for live WebSocket call signals (CALL_END, CALL_REJECT, CALL_CANCELLED)
  useEffect(() => {
    const unsubRoom = callId ? callService.subscribeToCallRoom(callId) : () => {};
    const unsubscribe = callService.subscribeToCallSignals((signal) => {
      if (signal.callId && signal.callId === callId) {
        if (signal.type === 'CALL_END' || signal.type === 'CALL_REJECT') {
          dismissAndClose('Call ended');
        }
      }
    });

    return () => {
      unsubRoom();
      unsubscribe();
    };
  }, [callId]);

  // Action: Accept Call
  const handleAccept = async () => {
    if (isProcessing || isEnded) return;
    setIsProcessing(true);
    setCallStatusText('Connecting...');

    if (callId) {
      await notifee.cancelNotification(callId);
    }

    try {
      // Validate with server that call is still ringing
      let result: any = null;
      try {
        result = await callService.acceptCall(callId || '');
      } catch (err) {
        console.warn('[incoming-call] acceptCall server warning:', err);
      }

      if (result && (result.type === 'CALL_END' || result.type === 'CALL_REJECT' || result.type === 'ENDED' || result.type === 'DECLINED')) {
        dismissAndClose('Call ended');
        return;
      }

      const callPayload = {
        ...result,
        callId: result.callId || callId,
        callerId: result.callerId || callerId || '',
        callerName: result.callerName || displayName,
        receiverId: result.receiverId || params.receiverId || '',
        channelName: result.channelName || channelName || '',
        agoraAppId: result.agoraAppId || agoraAppId || '',
        agoraToken: result.agoraToken || agoraToken || '',
        callType: (result.callType || (isVideo ? 'VIDEO' : 'VOICE')) as 'VOICE' | 'VIDEO',
      };

      // Proceed with Agora joining via CallContext
      await acceptCall(callPayload);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(main)');
      }
    } catch {
      dismissAndClose('Call ended');
    }
  };

  // "Accept" pressed on the notification: answer immediately, like a phone call.
  const autoAnsweredRef = useRef(false);
  useEffect(() => {
    if (!shouldAutoAnswer || autoAnsweredRef.current) return;
    autoAnsweredRef.current = true;
    handleAccept();
    // Runs once on entry; handleAccept reads the params of this screen instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoAnswer]);

  // Action: Decline Call
  const handleDecline = async () => {
    if (isProcessing || isEnded) return;
    setIsProcessing(true);
    setCallStatusText('Call declined');

    const callPayload = {
      type: 'CALL_REJECT' as const,
      callId,
      callerId: callerId || '',
      receiverId: params.receiverId || '',
      channelName: channelName || '',
      agoraAppId: agoraAppId || '',
      agoraToken: agoraToken || '',
      callType: (isVideo ? 'VIDEO' : 'VOICE') as 'VOICE' | 'VIDEO',
    };

    if (callId) {
      await notifee.cancelNotification(callId);
      await callService.declineCall(callId, 'DECLINED').catch(() => {});
    }
    rejectCall(callPayload);
    dismissAndClose();
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      {/* Top Header */}
      <View style={styles.topSection}>
        <View style={styles.callTypePill}>
          <Ionicons
            name={isVideo ? 'videocam' : 'call'}
            size={16}
            color="#5CC8D8"
          />
          <Text style={styles.callTypePillText}>
            {isVideo ? 'Incoming Video Call' : 'Incoming Voice Call'}
          </Text>
        </View>
        <Text style={styles.statusText}>{callStatusText}</Text>
      </View>

      {/* Center Avatar & Pulsing Ring */}
      <View style={styles.centerSection}>
        <Animated.View
          style={[
            styles.pulseRing,
            styles.pulseRingOuter,
            { transform: [{ scale: pulseAnim2 }] },
          ]}
        />
        <Animated.View
          style={[
            styles.pulseRing,
            styles.pulseRingInner,
            { transform: [{ scale: pulseAnim1 }] },
          ]}
        />

        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>

        <Text style={styles.callerName} numberOfLines={1}>
          {displayName}
        </Text>
      </View>

      {/* Bottom Actions: Decline (Red) & Accept (Green) */}
      <View style={styles.bottomSection}>
        {!isEnded && (
          <View style={styles.buttonsRow}>
            {/* Decline Button */}
            <View style={styles.buttonCol}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.declineBtn]}
                onPress={handleDecline}
                activeOpacity={0.8}
                accessibilityLabel="Decline Call"
                disabled={isProcessing}
              >
                <Ionicons
                  name="call"
                  size={32}
                  color="#FFFFFF"
                  style={{ transform: [{ rotate: '135deg' }] }}
                />
              </TouchableOpacity>
              <Text style={styles.btnLabel}>Decline</Text>
            </View>

            {/* Accept Button */}
            <View style={styles.buttonCol}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.acceptBtn]}
                onPress={handleAccept}
                activeOpacity={0.8}
                accessibilityLabel="Accept Call"
                disabled={isProcessing}
              >
                <Ionicons
                  name={isVideo ? 'videocam' : 'call'}
                  size={32}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
              <Text style={styles.btnLabel}>Accept</Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1120',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 32,
  },
  topSection: {
    alignItems: 'center',
    marginTop: 20,
  },
  callTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(92, 200, 216, 0.12)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(92, 200, 216, 0.3)',
    marginBottom: 12,
  },
  callTypePillText: {
    color: '#5CC8D8',
    fontSize: 14,
    fontWeight: '600',
  },
  statusText: {
    color: '#9AA0BD',
    fontSize: 16,
    fontWeight: '500',
  },
  centerSection: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  pulseRing: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
  },
  pulseRingOuter: {
    backgroundColor: 'rgba(92, 200, 216, 0.08)',
  },
  pulseRingInner: {
    backgroundColor: 'rgba(92, 200, 216, 0.16)',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#2A2F4F',
    borderWidth: 3,
    borderColor: '#5CC8D8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    elevation: 8,
    shadowColor: '#5CC8D8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '700',
  },
  callerName: {
    color: '#F5F6FC',
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  callerPhone: {
    color: '#646B8C',
    fontSize: 16,
    fontWeight: '500',
  },
  bottomSection: {
    width: '100%',
    paddingHorizontal: 40,
    marginBottom: 20,
  },
  buttonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    width: '100%',
  },
  buttonCol: {
    alignItems: 'center',
    gap: 12,
  },
  actionBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  declineBtn: {
    backgroundColor: '#EF4444',
    shadowColor: '#EF4444',
  },
  acceptBtn: {
    backgroundColor: '#14B8A6',
    shadowColor: '#14B8A6',
  },
  btnLabel: {
    color: '#E3E6F2',
    fontSize: 15,
    fontWeight: '600',
  },
});

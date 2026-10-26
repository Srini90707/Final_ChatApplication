import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import notifee from '@notifee/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCall } from '@/context/CallContext';
import { callService } from '@/services/call/callService';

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
  }>();

  const { callId, callerId, callerName, callType, channelName, agoraAppId, agoraToken } = params;
  const isVideo = (callType || '').toUpperCase() === 'VIDEO';
  const displayName = callerName || callerId || 'Unknown Caller';
  const initials = displayName.substring(0, 2).toUpperCase();

  const { acceptCall, rejectCall } = useCall();
  const [callStatusText, setCallStatusText] = useState(
    isVideo ? 'Incoming video call...' : 'Incoming voice call...'
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEnded, setIsEnded] = useState(false);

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

  // 1. 30-Second timeout guard
  useEffect(() => {
    const timer = setTimeout(() => {
      dismissAndClose('Call timed out');
    }, 30000);

    return () => clearTimeout(timer);
  }, []);

  // 2. Listen for live WebSocket call signals (CALL_END, CALL_REJECT, CALL_CANCELLED)
  useEffect(() => {
    const unsubscribe = callService.subscribeToCallSignals((signal) => {
      if (signal.callId && signal.callId === callId) {
        if (signal.type === 'CALL_END' || signal.type === 'CALL_REJECT') {
          dismissAndClose('Call ended');
        }
      }
    });

    return () => unsubscribe();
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
      const result = await callService.acceptCall(callId || '');
      if (result.type === 'CALL_END' || result.reason) {
        dismissAndClose('Call ended');
        return;
      }

      // Proceed with Agora joining via CallContext
      await acceptCall();
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(main)');
      }
    } catch {
      dismissAndClose('Call ended');
    }
  };

  // Action: Decline Call
  const handleDecline = async () => {
    if (isProcessing || isEnded) return;
    setIsProcessing(true);
    setCallStatusText('Call declined');

    if (callId) {
      await notifee.cancelNotification(callId);
      await callService.declineCall(callId, 'DECLINED').catch(() => {});
    }
    rejectCall();
    dismissAndClose();
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0B1120" />

      {/* Top Header */}
      <View style={styles.topSection}>
        <View style={styles.callTypePill}>
          <Ionicons
            name={isVideo ? 'videocam' : 'call'}
            size={16}
            color="#38BDF8"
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
        {callerId ? <Text style={styles.callerPhone}>{callerId}</Text> : null}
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
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    marginBottom: 12,
  },
  callTypePillText: {
    color: '#38BDF8',
    fontSize: 14,
    fontWeight: '600',
  },
  statusText: {
    color: '#94A3B8',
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
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  pulseRingInner: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#1E293B',
    borderWidth: 3,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    elevation: 8,
    shadowColor: '#38BDF8',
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
    color: '#F8FAFC',
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  callerPhone: {
    color: '#64748B',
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
    backgroundColor: '#10B981',
    shadowColor: '#10B981',
  },
  btnLabel: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '600',
  },
});

import React from 'react';
import {
  Modal,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CallSignalPayload } from '@/services/call/callService';
import { useThemedStyles } from '@/theme';
import { createStyles } from './CallModal.styles';

export interface CallModalProps {
  visible: boolean;
  callState: 'IDLE' | 'CALLING' | 'INCOMING' | 'CONNECTED';
  activeCall: CallSignalPayload | null;
  callDuration: number;
  isMuted: boolean;
  isSpeakerOn: boolean;
  onAccept: () => void;
  onReject: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
}

const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export const CallModal: React.FC<CallModalProps> = ({
  visible,
  callState,
  activeCall,
  callDuration,
  isMuted,
  isSpeakerOn,
  onAccept,
  onReject,
  onEndCall,
  onToggleMute,
  onToggleSpeaker,
}) => {
  const styles = useThemedStyles(createStyles);

  if (!visible || callState === 'IDLE') return null;

  const isIncoming = callState === 'INCOMING';
  const isCalling = callState === 'CALLING';
  const isConnected = callState === 'CONNECTED';

  const displayName = isIncoming
    ? activeCall?.callerName || activeCall?.callerId || 'Incoming Call'
    : activeCall?.receiverName || activeCall?.receiverId || 'Calling...';

  const displaySubtitle = isIncoming
    ? activeCall?.callerId || 'Incoming voice call'
    : activeCall?.receiverId || 'Voice call';

  const initials = displayName.substring(0, 2).toUpperCase();

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <StatusBar barStyle="light-content" backgroundColor="#0B1120" />
      <SafeAreaView style={styles.modalOverlay}>
        {/* Top Section: Status & Duration */}
        <View style={styles.topSection}>
          <Text
            style={[
              styles.statusText,
              isConnected && styles.statusConnected,
            ]}
          >
            {isIncoming
              ? 'Incoming Voice Call'
              : isCalling
              ? 'Ringing...'
              : 'Call in Progress'}
          </Text>

          {isConnected && (
            <Text style={styles.timerText}>{formatDuration(callDuration)}</Text>
          )}
        </View>

        {/* Center Section: Pulsing Avatar & Contact Name */}
        <View style={styles.centerSection}>
          <View style={styles.avatarPulseRing}>
            <View style={styles.avatarInnerRing}>
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            </View>
          </View>

          <Text style={styles.callerName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.callerId}>{displaySubtitle}</Text>
        </View>

        {/* Bottom Section: Controls */}
        <View style={styles.controlsSection}>
          {isIncoming ? (
            /* Incoming Call Controls: Decline or Accept */
            <View style={styles.incomingControls}>
              <View style={styles.controlCol}>
                <TouchableOpacity
                  style={styles.hangupBtn}
                  onPress={onReject}
                  activeOpacity={0.8}
                  accessibilityLabel="Decline Call"
                >
                  <Ionicons name="call" size={32} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
                </TouchableOpacity>
                <Text style={styles.actionLabel}>Decline</Text>
              </View>

              <View style={styles.controlCol}>
                <TouchableOpacity
                  style={styles.acceptBtn}
                  onPress={onAccept}
                  activeOpacity={0.8}
                  accessibilityLabel="Accept Call"
                >
                  <Ionicons name="call" size={32} color="#FFFFFF" />
                </TouchableOpacity>
                <Text style={styles.actionLabel}>Accept</Text>
              </View>
            </View>
          ) : (
            /* Active Call / Calling Controls */
            <>
              {isConnected && (
                <View style={styles.inCallControls}>
                  {/* Mute Button */}
                  <View style={styles.controlCol}>
                    <TouchableOpacity
                      style={[styles.controlBtn, isMuted && styles.controlBtnActive]}
                      onPress={onToggleMute}
                      activeOpacity={0.75}
                      accessibilityLabel="Mute Microphone"
                    >
                      <Ionicons
                        name={isMuted ? 'mic-off' : 'mic'}
                        size={26}
                        color="#FFFFFF"
                      />
                    </TouchableOpacity>
                    <Text style={styles.controlLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
                  </View>

                  {/* Speaker Button */}
                  <View style={styles.controlCol}>
                    <TouchableOpacity
                      style={[styles.controlBtn, isSpeakerOn && styles.controlBtnActive]}
                      onPress={onToggleSpeaker}
                      activeOpacity={0.75}
                      accessibilityLabel="Toggle Speaker"
                    >
                      <Ionicons
                        name={isSpeakerOn ? 'volume-high' : 'volume-medium'}
                        size={26}
                        color="#FFFFFF"
                      />
                    </TouchableOpacity>
                    <Text style={styles.controlLabel}>
                      {isSpeakerOn ? 'Speaker On' : 'Earpiece'}
                    </Text>
                  </View>
                </View>
              )}

              {/* End / Hang Up Button */}
              <TouchableOpacity
                style={styles.hangupBtn}
                onPress={onEndCall}
                activeOpacity={0.8}
                accessibilityLabel="End Call"
              >
                <Ionicons name="call" size={32} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
              </TouchableOpacity>
              <Text style={styles.actionLabel}>
                {isCalling ? 'Cancel' : 'End Call'}
              </Text>
            </>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Modal,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CallSignalPayload } from '@/services/call/callService';
import { useThemedStyles } from '@/theme';
import { AgoraVideoView } from './AgoraVideoView';
import { createStyles } from './CallModal.styles';

export interface CallModalProps {
  visible: boolean;
  callState: 'IDLE' | 'CALLING' | 'INCOMING' | 'CONNECTED';
  activeCall: CallSignalPayload | null;
  callDuration: number;
  isMuted: boolean;
  isSpeakerOn: boolean;
  isVideoMuted?: boolean;
  isFrontCamera?: boolean;
  remoteUid?: number | null;
  onAccept: () => void;
  onReject: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  onSwitchCamera?: () => void;
  onToggleVideoMute?: () => void;
  /** Shrinks the call screen to a floating bubble so the rest of the app can be used. */
  onMinimize?: () => void;
}

export const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const CallModalContent: React.FC<CallModalProps> = ({
  visible,
  callState,
  activeCall,
  callDuration,
  isMuted,
  isSpeakerOn,
  isVideoMuted = false,
  isFrontCamera = true,
  remoteUid = null,
  onAccept,
  onReject,
  onEndCall,
  onToggleMute,
  onToggleSpeaker,
  onSwitchCamera,
  onToggleVideoMute,
  onMinimize,
}) => {
  const styles = useThemedStyles(createStyles);
  const [isLocalMain, setIsLocalMain] = useState(false);

  useEffect(() => {
    if (!visible || callState === 'IDLE') {
      setIsLocalMain(false);
    }
  }, [visible, callState]);

  // Ringtone, ringback and ring vibration are driven by useVoiceCall (services/call/callSounds).

  if (!visible || callState === 'IDLE') return null;

  const isVideo = activeCall?.callType === 'VIDEO';
  const isIncoming = callState === 'INCOMING';
  const isCalling = callState === 'CALLING';
  const isConnected = callState === 'CONNECTED';

  const isPhone = (str?: string) => !str || /^\+?\d{7,15}$/.test(str.trim());
  const displayName = isIncoming
    ? activeCall?.callerName && !isPhone(activeCall.callerName)
      ? activeCall.callerName
      : 'Incoming Call'
    : activeCall?.receiverName && !isPhone(activeCall.receiverName)
      ? activeCall.receiverName
      : isConnected ? 'Connected' : 'Calling...';

  const displaySubtitle = isConnected
    ? (isVideo ? 'Video call in progress' : 'Voice call in progress')
    : isIncoming
    ? (isVideo ? 'Incoming video call' : 'Incoming voice call')
    : (isVideo ? 'Connecting video call...' : 'Connecting voice call...');

  const initials = displayName.substring(0, 2).toUpperCase();

  // Not while ringing: an incoming call is answered or declined first.
  const minimizeButton =
    onMinimize && !isIncoming ? (
      <TouchableOpacity
        style={styles.minimizeBtn}
        onPress={onMinimize}
        activeOpacity={0.75}
        hitSlop={8}
        accessibilityLabel="Minimize call"
      >
        <Ionicons name="chevron-down" size={24} color="#FFFFFF" />
      </TouchableOpacity>
    ) : null;

  // 1. CONNECTED VIDEO CALL VIEW
  if (isVideo && isConnected) {
    return (
      <>
        <StatusBar style="light" />
        <View style={styles.videoContainer}>
          {/* Main Full-Screen Video (Remote by default, or Local when swapped) */}
          {isLocalMain ? (
            !isVideoMuted ? (
              <AgoraVideoView
                uid={0}
                renderMode={1}
                style={styles.fullScreenVideo}
              />
            ) : (
              <View style={styles.remoteVideoPlaceholder}>
                <View style={styles.avatarPlaceholder}>
                  <Ionicons name="videocam-off" size={40} color="#9AA0BD" />
                </View>
                <Text style={styles.remotePlaceholderText}>Camera Off</Text>
              </View>
            )
          ) : remoteUid !== null && remoteUid !== undefined && remoteUid > 0 ? (
            <AgoraVideoView
              uid={remoteUid}
              channelId={activeCall?.channelName}
              renderMode={1}
              style={styles.fullScreenVideo}
            />
          ) : (
            <View style={styles.remoteVideoPlaceholder}>
              <View style={styles.avatarPulseRing}>
                <View style={styles.avatarInnerRing}>
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarInitials}>{initials}</Text>
                  </View>
                </View>
              </View>
              <Text style={styles.callerName}>{displayName}</Text>
              <Text style={styles.remotePlaceholderText}>
                Connecting video stream...
              </Text>
            </View>
          )}

          {/* Picture-in-Picture Video (Tap to swap full-screen & PiP) */}
          <TouchableOpacity
            style={styles.pipContainer}
            onPress={() => setIsLocalMain((prev) => !prev)}
            activeOpacity={0.9}
            accessibilityLabel="Tap to swap video views"
          >
            {isLocalMain ? (
              remoteUid !== null && remoteUid !== undefined && remoteUid > 0 ? (
                <AgoraVideoView
                  uid={remoteUid}
                  channelId={activeCall?.channelName}
                  zOrderMediaOverlay={true}
                  renderMode={1}
                  style={styles.pipVideo}
                />
              ) : (
                <View style={styles.pipMutedPlaceholder}>
                  <Text style={styles.pipMutedText}>Connecting...</Text>
                </View>
              )
            ) : !isVideoMuted ? (
              <AgoraVideoView
                uid={0}
                zOrderMediaOverlay={true}
                renderMode={1}
                style={styles.pipVideo}
              />
            ) : (
              <View style={styles.pipMutedPlaceholder}>
                <Ionicons name="videocam-off" size={24} color="#9AA0BD" />
                <Text style={styles.pipMutedText}>Camera Off</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Top Bar Overlay */}
          <SafeAreaView style={styles.videoTopOverlay} edges={['top']}>
            <View style={styles.videoHeaderPill}>
              {minimizeButton}
              <Text style={styles.videoCallerName} numberOfLines={1}>
                {displayName}
              </Text>
              <View style={styles.videoTimerBadge}>
                <Text style={styles.videoTimerText}>{formatDuration(callDuration)}</Text>
              </View>
            </View>
          </SafeAreaView>

          {/* Bottom Floating Control Bar */}
          <SafeAreaView style={styles.videoControlsOverlay} edges={['bottom']}>
            <View style={styles.videoControlsRow}>
              {/* Flip Camera */}
              <TouchableOpacity
                style={styles.videoControlBtn}
                onPress={onSwitchCamera}
                activeOpacity={0.75}
                accessibilityLabel="Switch Camera"
              >
                <Ionicons name="camera-reverse" size={24} color="#FFFFFF" />
              </TouchableOpacity>

              {/* Toggle Video Stream (Camera On / Off) */}
              <TouchableOpacity
                style={[
                  styles.videoControlBtn,
                  isVideoMuted && styles.videoControlBtnAlert,
                ]}
                onPress={onToggleVideoMute}
                activeOpacity={0.75}
                accessibilityLabel="Toggle Camera"
              >
                <Ionicons
                  name={isVideoMuted ? 'videocam-off' : 'videocam'}
                  size={24}
                  color={isVideoMuted ? '#EF4444' : '#FFFFFF'}
                />
              </TouchableOpacity>

              {/* Toggle Microphone Mute */}
              <TouchableOpacity
                style={[
                  styles.videoControlBtn,
                  isMuted && styles.videoControlBtnAlert,
                ]}
                onPress={onToggleMute}
                activeOpacity={0.75}
                accessibilityLabel="Toggle Microphone"
              >
                <Ionicons
                  name={isMuted ? 'mic-off' : 'mic'}
                  size={24}
                  color={isMuted ? '#EF4444' : '#FFFFFF'}
                />
              </TouchableOpacity>

              {/* Toggle Speakerphone */}
              <TouchableOpacity
                style={[
                  styles.videoControlBtn,
                  isSpeakerOn && styles.videoControlBtnActive,
                ]}
                onPress={onToggleSpeaker}
                activeOpacity={0.75}
                accessibilityLabel="Toggle Speaker"
              >
                <Ionicons
                  name={isSpeakerOn ? 'volume-high' : 'volume-medium'}
                  size={24}
                  color="#FFFFFF"
                />
              </TouchableOpacity>

              {/* End Call */}
              <TouchableOpacity
                style={styles.videoHangupBtn}
                onPress={() => onEndCall()}
                activeOpacity={0.8}
                accessibilityLabel="End Video Call"
              >
                <Ionicons
                  name="call"
                  size={28}
                  color="#FFFFFF"
                  style={{ transform: [{ rotate: '135deg' }] }}
                />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </>
    );
  }

  // 2. OUTGOING VIDEO CALL (CALLING / RINGING PREVIEW)
  if (isVideo && isCalling) {
    return (
      <>
        <StatusBar style="light" />
        <View style={styles.videoContainer}>
          {/* Local Camera Preview in background */}
          {!isVideoMuted && (
            <AgoraVideoView
              uid={0}
              renderMode={1}
              style={styles.fullScreenVideo}
            />
          )}

          <SafeAreaView
            style={[
              styles.modalOverlay,
              { backgroundColor: isVideoMuted ? 'rgba(15, 18, 32, 0.96)' : 'rgba(15, 18, 32, 0.65)' },
            ]}
          >
            {minimizeButton && <View style={styles.minimizeCorner}>{minimizeButton}</View>}
            {/* Top Status */}
            <View style={styles.topSection}>
              <View style={styles.callTypeBadge}>
                <Ionicons name="videocam" size={14} color="#6B7AF5" />
                <Text style={styles.callTypeBadgeText}>Video Call</Text>
              </View>
              <Text style={styles.statusText}>Ringing...</Text>
            </View>

            {/* Center: Recipient details */}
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

            {/* Bottom Controls: Flip Camera & Cancel */}
            <View style={styles.controlsSection}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 24, marginBottom: 16 }}>
                <TouchableOpacity
                  style={styles.controlBtn}
                  onPress={onSwitchCamera}
                  activeOpacity={0.75}
                  accessibilityLabel="Switch Camera"
                >
                  <Ionicons name="camera-reverse" size={24} color="#FFFFFF" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.controlBtn, isVideoMuted && styles.videoControlBtnAlert]}
                  onPress={onToggleVideoMute}
                  activeOpacity={0.75}
                  accessibilityLabel="Toggle Camera"
                >
                  <Ionicons name={isVideoMuted ? 'videocam-off' : 'videocam'} size={24} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.hangupBtn}
                onPress={() => onEndCall()}
                activeOpacity={0.8}
                accessibilityLabel="Cancel Call"
              >
                <Ionicons
                  name="call"
                  size={32}
                  color="#FFFFFF"
                  style={{ transform: [{ rotate: '135deg' }] }}
                />
              </TouchableOpacity>
              <Text style={styles.actionLabel}>Cancel</Text>
            </View>
          </SafeAreaView>
        </View>
      </>
    );
  }

  // 3. VOICE CALL OR INCOMING CALL VIEW
  return (
    <>
      <StatusBar style="light" />
      <SafeAreaView style={styles.modalOverlay}>
        {minimizeButton && <View style={styles.minimizeCorner}>{minimizeButton}</View>}
        {/* Top Section: Call Type Badge & Status */}
        <View style={styles.topSection}>
          <View style={styles.callTypeBadge}>
            <Ionicons
              name={isVideo ? 'videocam' : 'call'}
              size={14}
              color="#6B7AF5"
            />
            <Text style={styles.callTypeBadgeText}>
              {isVideo ? 'Video Call' : 'Voice Call'}
            </Text>
          </View>

          <Text
            style={[
              styles.statusText,
              isConnected && styles.statusConnected,
            ]}
          >
            {isIncoming
              ? isVideo
                ? 'Incoming Video Call'
                : 'Incoming Voice Call'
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
                  onPress={() => onReject()}
                  activeOpacity={0.8}
                  accessibilityLabel="Decline Call"
                >
                  <Ionicons
                    name="call"
                    size={32}
                    color="#FFFFFF"
                    style={{ transform: [{ rotate: '135deg' }] }}
                  />
                </TouchableOpacity>
                <Text style={styles.actionLabel}>Decline</Text>
              </View>

              <View style={styles.controlCol}>
                <TouchableOpacity
                  style={styles.acceptBtn}
                  onPress={() => onAccept()}
                  activeOpacity={0.8}
                  accessibilityLabel="Accept Call"
                >
                  <Ionicons
                    name={isVideo ? 'videocam' : 'call'}
                    size={32}
                    color="#FFFFFF"
                  />
                </TouchableOpacity>
                <Text style={styles.actionLabel}>Accept</Text>
              </View>
            </View>
          ) : (
            /* Active Voice Call Controls */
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
                onPress={() => onEndCall()}
                activeOpacity={0.8}
                accessibilityLabel="End Call"
              >
                <Ionicons
                  name="call"
                  size={32}
                  color="#FFFFFF"
                  style={{ transform: [{ rotate: '135deg' }] }}
                />
              </TouchableOpacity>
              <Text style={styles.actionLabel}>
                {isCalling ? 'Cancel' : 'End Call'}
              </Text>
            </>
          )}
        </View>
      </SafeAreaView>
    </>
  );
};

/**
 * One Modal for the whole call. Each call state (ringing, calling, connected, voice or video) used
 * to render its own Modal, so moving between states closed one full-screen modal and opened
 * another: the whole app blinked (e.g. when a video call was answered). Now only the content
 * inside the single Modal changes.
 */
export const CallModal: React.FC<CallModalProps> = (props) => (
  <Modal
    visible={props.visible && props.callState !== 'IDLE'}
    transparent
    animationType="slide"
    statusBarTranslucent
    navigationBarTranslucent
    // Android back button: an incoming call stays on screen (answer or decline it); a call that is
    // ringing out or connected shrinks to the floating bubble and keeps going, as phone apps do.
    onRequestClose={() => {
      if (props.callState !== 'INCOMING') props.onMinimize?.();
    }}
  >
    <CallModalContent {...props} />
  </Modal>
);

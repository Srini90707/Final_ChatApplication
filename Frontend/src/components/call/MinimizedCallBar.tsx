import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '@/hooks/useAuth';
import { CallSignalPayload } from '@/services/call/callService';
import { AgoraVideoView } from './AgoraVideoView';
import { formatDuration } from './CallModal';

export interface MinimizedCallBarProps {
  callState: 'CALLING' | 'CONNECTED';
  activeCall: CallSignalPayload | null;
  callDuration: number;
  isMuted: boolean;
  isVideoMuted: boolean;
  remoteUid: number | null;
  onExpand: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
}

const PILL_WIDTH = 236;
const PILL_HEIGHT = 56;
const TILE_WIDTH = 112;
const TILE_HEIGHT = 168;
const EDGE = 12;
/** Below the status bar and clear of most screen headers. */
const TOP_OFFSET = 72;

const isPhone = (str?: string) => !str || /^\+?\d{7,15}$/.test(str.trim());

type Point = { x: number; y: number };
type DragLayout = { boxW: number; screenW: number; minX: number; maxX: number; minY: number; maxY: number };

/** Drags the bubble; on release it settles at the nearest side, inside the screen. */
function createDragResponder(
  position: Animated.ValueXY,
  offset: React.RefObject<Point>,
  layout: React.RefObject<DragLayout>
) {
  return PanResponder.create({
    // Taps go to the buttons inside; only a real drag moves the bubble.
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => {
      position.setValue({ x: offset.current.x + g.dx, y: offset.current.y + g.dy });
    },
    onPanResponderRelease: (_, g) => {
      const l = layout.current;
      const rawX = offset.current.x + g.dx;
      const rawY = offset.current.y + g.dy;
      const x = rawX + l.boxW / 2 > l.screenW / 2 ? l.maxX : l.minX;
      const y = Math.min(Math.max(rawY, l.minY), l.maxY);
      offset.current = { x, y };
      Animated.spring(position, { toValue: { x, y }, useNativeDriver: false, friction: 7 }).start();
    },
    onPanResponderTerminate: () => {
      position.setValue(offset.current);
    },
  });
}

/**
 * The call while its screen is minimized: a bubble floating above the app, so chats (with the same
 * person or anyone else) can be used during the call. Drag it anywhere; it settles at the nearest
 * side. Tap it to go back to the call screen.
 */
export const MinimizedCallBar: React.FC<MinimizedCallBarProps> = ({
  callState,
  activeCall,
  callDuration,
  isMuted,
  isVideoMuted,
  remoteUid,
  onExpand,
  onEndCall,
  onToggleMute,
}) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const isConnected = callState === 'CONNECTED';
  const showVideo = activeCall?.callType === 'VIDEO' && isConnected;
  const boxW = showVideo ? TILE_WIDTH : PILL_WIDTH;
  const boxH = showVideo ? TILE_HEIGHT : PILL_HEIGHT;

  // Drag state: changed only by the drag handlers and the effect below, never read while rendering.
  const offset = useRef<Point>({ x: screenW - boxW - EDGE, y: insets.top + TOP_OFFSET });
  const layout = useRef<DragLayout>({ boxW, screenW, minX: 0, maxX: 0, minY: 0, maxY: 0 });
  const [position] = useState(
    () => new Animated.ValueXY({ x: screenW - boxW - EDGE, y: insets.top + TOP_OFFSET })
  );

  // Keep the bubble on screen when it changes size (voice pill to video tile) or the screen rotates.
  useEffect(() => {
    const l = {
      boxW,
      screenW,
      minX: EDGE,
      maxX: Math.max(EDGE, screenW - boxW - EDGE),
      minY: insets.top + EDGE,
      maxY: Math.max(insets.top + EDGE, screenH - boxH - insets.bottom - EDGE),
    };
    layout.current = l;
    const x = offset.current.x + boxW / 2 > screenW / 2 ? l.maxX : l.minX;
    const y = Math.min(Math.max(offset.current.y, l.minY), l.maxY);
    offset.current = { x, y };
    position.setValue({ x, y });
  }, [boxW, boxH, screenW, screenH, insets.top, insets.bottom, position]);

  // The handlers read the refs only while a drag runs, not during render; the lint rule cannot
  // tell, as it treats handing a ref to a function as reading it.
  // eslint-disable-next-line react-hooks/refs
  const [panResponder] = useState(() => createDragResponder(position, offset, layout));

  // The person on the other end: the receiver if this phone made the call, else the caller.
  const myIds = [user?.id, user?.mobileNumber].filter(Boolean).map(String);
  const iAmCaller = !!activeCall?.callerId && myIds.includes(String(activeCall.callerId));
  const otherName = iAmCaller || callState === 'CALLING' ? activeCall?.receiverName : activeCall?.callerName;
  const name =
    otherName && !isPhone(otherName)
      ? otherName
      : activeCall?.callType === 'VIDEO'
      ? 'Video call'
      : 'Voice call';
  const status = isConnected ? formatDuration(callDuration) : 'Calling…';

  return (
    <Animated.View
      style={[
        styles.container,
        { width: boxW, height: boxH, transform: position.getTranslateTransform() },
      ]}
      {...panResponder.panHandlers}
    >
      {showVideo ? (
        <TouchableOpacity
          style={styles.tile}
          activeOpacity={0.9}
          onPress={onExpand}
          accessibilityLabel="Return to video call"
        >
          {remoteUid !== null && remoteUid > 0 ? (
            <AgoraVideoView
              uid={remoteUid}
              channelId={activeCall?.channelName}
              zOrderMediaOverlay
              renderMode={1}
              style={StyleSheet.absoluteFill}
            />
          ) : !isVideoMuted ? (
            <AgoraVideoView uid={0} zOrderMediaOverlay renderMode={1} style={StyleSheet.absoluteFill} />
          ) : (
            <View style={styles.tilePlaceholder}>
              <Ionicons name="videocam-off" size={26} color="#9AA0BD" />
            </View>
          )}
          <View style={styles.tileTimer}>
            <Text style={styles.tileTimerText}>{status}</Text>
          </View>
          <TouchableOpacity
            style={styles.tileHangup}
            onPress={onEndCall}
            activeOpacity={0.8}
            hitSlop={6}
            accessibilityLabel="End call"
          >
            <Ionicons name="call" size={18} color="#FFFFFF" style={styles.hangupIcon} />
          </TouchableOpacity>
        </TouchableOpacity>
      ) : (
        <View style={styles.pill}>
          <TouchableOpacity
            style={styles.pillInfo}
            activeOpacity={0.8}
            onPress={onExpand}
            accessibilityLabel="Return to call"
          >
            <View style={[styles.liveDot, !isConnected && styles.liveDotCalling]}>
              <Ionicons
                name={activeCall?.callType === 'VIDEO' ? 'videocam' : 'call'}
                size={14}
                color="#FFFFFF"
              />
            </View>
            <View style={styles.pillText}>
              <Text style={styles.pillName} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.pillStatus}>{status}</Text>
            </View>
          </TouchableOpacity>
          {isConnected && (
            <TouchableOpacity
              style={[styles.pillBtn, isMuted && styles.pillBtnActive]}
              onPress={onToggleMute}
              activeOpacity={0.75}
              accessibilityLabel={isMuted ? 'Unmute' : 'Mute'}
            >
              <Ionicons name={isMuted ? 'mic-off' : 'mic'} size={18} color="#FFFFFF" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.pillBtn, styles.pillHangup]}
            onPress={onEndCall}
            activeOpacity={0.8}
            accessibilityLabel={isConnected ? 'End call' : 'Cancel call'}
          >
            <Ionicons name="call" size={18} color="#FFFFFF" style={styles.hangupIcon} />
          </TouchableOpacity>
        </View>
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 1000,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: PILL_HEIGHT / 2,
    backgroundColor: 'rgba(15, 18, 32, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingLeft: 8,
    paddingRight: 8,
    gap: 6,
  },
  pillInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
  },
  liveDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  liveDotCalling: {
    backgroundColor: '#5465F0',
  },
  pillText: {
    flex: 1,
  },
  pillName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pillStatus: {
    color: '#14B8A6',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  pillBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  pillBtnActive: {
    backgroundColor: '#EF4444',
  },
  pillHangup: {
    backgroundColor: '#EF4444',
  },
  hangupIcon: {
    transform: [{ rotate: '135deg' }],
  },
  tile: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#2A2F4F',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  tilePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTimer: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(15, 18, 32, 0.7)',
  },
  tileTimerText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  tileHangup: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

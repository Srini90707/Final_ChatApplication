import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '@/theme';
import { CallLogInfo, describeCallLog } from '@/utils/callLog';

export interface CallLogBubbleProps {
  info: CallLogInfo;
  /** The viewer placed the call. */
  isOutgoing: boolean;
  /** Formatted time of the entry. */
  time: string;
  /** Calls back with the same call type; omitted when calling is not possible (blocked). */
  onCallBack?: (isVideo: boolean) => void;
}

const MISSED_RED = '#EF4444';

/**
 * Content of a call entry inside the chat bubble: direction/missed icon, wording from the viewer's
 * side, duration, time, and a call-back button.
 */
export const CallLogBubble: React.FC<CallLogBubbleProps> = ({ info, isOutgoing, time, onCallBack }) => {
  const { theme } = useTheme();
  const label = describeCallLog(info, isOutgoing);

  const primary = isOutgoing ? '#FFFFFF' : theme.colors.textPrimary;
  const secondary = isOutgoing ? 'rgba(255,255,255,0.78)' : theme.colors.textSecondary;
  const iconBg = isOutgoing
    ? 'rgba(255,255,255,0.2)'
    : label.missed
      ? 'rgba(239,68,68,0.12)'
      : theme.isDark
        ? 'rgba(107,122,245,0.18)'
        : '#EEF0FD';
  const iconColor = isOutgoing ? '#FFFFFF' : label.missed ? MISSED_RED : theme.colors.primary;
  const arrowColor = label.missed ? MISSED_RED : isOutgoing ? 'rgba(255,255,255,0.9)' : '#22A06B';
  // Outgoing: arrow up-right; incoming: down-left; missed (incoming only) in red.
  // Rotated 45°: up → up-right (outgoing), down → down-left (incoming).
  const arrow = isOutgoing ? 'arrow-up' : 'arrow-down';

  const accessibilityLabel = `${label.title}${label.detail ? `, ${label.detail}` : ''}, ${time}${
    onCallBack ? '. Double tap to call back' : ''
  }`;

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onCallBack ? () => onCallBack(info.isVideo) : undefined}
      disabled={!onCallBack}
      activeOpacity={0.75}
      accessibilityRole={onCallBack ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel}
    >
      <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
        <Ionicons name={info.isVideo ? 'videocam' : 'call'} size={18} color={iconColor} />
      </View>

      <View style={styles.texts}>
        <Text style={[styles.title, { color: label.missed ? MISSED_RED : primary }]} numberOfLines={1}>
          {label.title}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons
            name={arrow}
            size={12}
            color={arrowColor}
            style={styles.arrow}
          />
          <Text style={[styles.meta, { color: secondary }]} numberOfLines={1}>
            {label.detail ? `${label.detail} · ${time}` : time}
          </Text>
        </View>
      </View>

      {!!onCallBack && (
        <View style={[styles.callBack, { borderColor: isOutgoing ? 'rgba(255,255,255,0.3)' : theme.colors.border }]}>
          <Ionicons name={info.isVideo ? 'videocam-outline' : 'call-outline'} size={17} color={iconColor} />
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minWidth: 220,
    gap: 10,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flexShrink: 1, flexGrow: 1 },
  title: { fontSize: 15, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  meta: { fontSize: 12 },
  arrow: { transform: [{ rotate: '45deg' }] },
  callBack: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
});

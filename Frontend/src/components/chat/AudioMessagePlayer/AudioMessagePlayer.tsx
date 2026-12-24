import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  GestureResponderEvent,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import Ionicons from '@expo/vector-icons/Ionicons';
import { formatDuration, formatFileSize, getAttachmentUrl } from '@/services/media/mediaService';
import { useTheme, useThemedStyles } from '@/theme';
import { createStyles } from './AudioMessagePlayer.styles';

export interface AudioMessagePlayerProps {
  sourceUrl: string;
  isCurrentUser: boolean;
  attachmentSize?: number;
  attachmentName?: string;
}

// Fixed pseudo-random amplitudes for a pleasing WhatsApp-like voice note waveform
const WAVE_PATTERN = [
  8, 14, 20, 12, 6, 16, 22, 18, 10, 14, 24, 18, 12, 8, 15, 20, 16, 10, 18, 22, 14, 8, 12, 16, 10, 6,
];

export const AudioMessagePlayer: React.FC<AudioMessagePlayerProps> = ({
  sourceUrl,
  isCurrentUser,
  attachmentSize,
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const resolvedUrl = useMemo(() => getAttachmentUrl(sourceUrl), [sourceUrl]);

  // The player starts without a source and loads the file on the first tap. Creating it with the
  // URL made every voice note in the visible list start downloading as soon as the chat opened.
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const isSourceLoaded = loadedUrl === resolvedUrl;
  const durationSec = isSourceLoaded ? status.duration || 0 : 0;
  const currentSec = isSourceLoaded ? status.currentTime || 0 : 0;
  const progressRatio = durationSec > 0 ? Math.min(1, Math.max(0, currentSec / durationSec)) : 0;
  const isLoading = !!loadedUrl && (!status.isLoaded || (status.isBuffering && !status.playing));

  const togglePlay = useCallback(() => {
    if (!player || !resolvedUrl) return;
    if (status.playing) {
      player.pause();
      return;
    }
    if (!isSourceLoaded) {
      player.replace(resolvedUrl);
      player.setPlaybackRate(playbackSpeed);
      setLoadedUrl(resolvedUrl);
    } else if (durationSec > 0 && currentSec >= durationSec - 0.2) {
      // At or near the end: restart from the beginning
      player.seekTo(0);
    }
    player.play();
  }, [player, resolvedUrl, status.playing, isSourceLoaded, durationSec, currentSec, playbackSpeed]);

  const handleTrackPress = (e: GestureResponderEvent) => {
    if (!player || durationSec <= 0) return;
    const { locationX } = e.nativeEvent;
    // Estimated width of waveform track is ~160px
    const targetRatio = Math.max(0, Math.min(1, locationX / 160));
    const targetSeconds = targetRatio * durationSec;
    player.seekTo(targetSeconds);
  };

  const cycleSpeed = () => {
    if (!player) return;
    let nextSpeed = 1.0;
    if (playbackSpeed === 1.0) nextSpeed = 1.5;
    else if (playbackSpeed === 1.5) nextSpeed = 2.0;
    else nextSpeed = 1.0;

    setPlaybackSpeed(nextSpeed);
    if (isSourceLoaded) player.setPlaybackRate(nextSpeed);
  };

  const textColor = isCurrentUser ? 'rgba(255, 255, 255, 0.9)' : theme.colors.text;
  const mutedTextColor = isCurrentUser ? 'rgba(255, 255, 255, 0.7)' : theme.colors.textMuted;
  const playedBarColor = isCurrentUser ? '#FFFFFF' : theme.colors.primary;
  const unplayedBarColor = isCurrentUser ? 'rgba(255, 255, 255, 0.35)' : (theme.isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.15)');

  return (
    <View style={styles.container}>
      {/* Play/Pause Button */}
      <TouchableOpacity
        style={[
          styles.playBtn,
          isCurrentUser ? styles.playBtnOutgoing : styles.playBtnIncoming,
        ]}
        onPress={togglePlay}
        activeOpacity={0.8}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons
            name={status.playing ? 'pause' : 'play'}
            size={22}
            color="#FFFFFF"
            style={{ marginLeft: status.playing ? 0 : 2 }}
          />
        )}
      </TouchableOpacity>

      {/* Waveform & Timing Body */}
      <View style={styles.body}>
        <TouchableOpacity
          style={styles.trackContainer}
          activeOpacity={1}
          onPress={handleTrackPress}
        >
          <View style={styles.waveformRow}>
            {WAVE_PATTERN.map((height, idx) => {
              const barRatio = idx / WAVE_PATTERN.length;
              const isPlayed = barRatio <= progressRatio;
              return (
                <View
                  key={idx}
                  style={[
                    styles.waveBar,
                    {
                      height,
                      backgroundColor: isPlayed ? playedBarColor : unplayedBarColor,
                    },
                  ]}
                />
              );
            })}
          </View>
        </TouchableOpacity>

        {/* Time and Speed Row */}
        <View style={styles.metaRow}>
          <Text style={[styles.timeText, { color: mutedTextColor }]}>
            {status.playing || currentSec > 0
              ? formatDuration(currentSec)
              : durationSec > 0
              ? formatDuration(durationSec)
              : attachmentSize
              ? formatFileSize(attachmentSize)
              : 'Voice note'}
          </Text>

          {durationSec > 0 && (
            <TouchableOpacity
              onPress={cycleSpeed}
              style={[
                styles.speedBadge,
                {
                  backgroundColor: isCurrentUser
                    ? 'rgba(255, 255, 255, 0.2)'
                    : (theme.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)'),
                },
              ]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={[styles.speedText, { color: textColor }]}>
                {playbackSpeed}x
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
};


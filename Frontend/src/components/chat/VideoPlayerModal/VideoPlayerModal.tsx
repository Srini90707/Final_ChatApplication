import React, { useEffect, useMemo } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { toVideoSource } from '@/services/media/mediaService';
import { styles } from './VideoPlayerModal.styles';

export interface VideoPlayerModalProps {
  visible: boolean;
  videoUrl: string;
  title?: string;
  onClose: () => void;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  visible,
  videoUrl,
  title = 'Video',
  onClose,
}) => {
  // Same cached source as the inline preview, so playback starts from the bytes already on disk.
  const source = useMemo(() => toVideoSource(videoUrl), [videoUrl]);
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    if (visible && player) {
      try {
        player.play();
      } catch (err) {
        console.warn('Failed to start video playback:', err);
      }
    } else if (!visible && player) {
      try {
        player.pause();
      } catch {}
    }
  }, [visible, player]);

  const handleClose = () => {
    if (player) {
      try {
        player.pause();
      } catch {}
    }
    onClose();
  };

  return (
    <Modal
      visible={visible}
      // Transparent over its own black overlay: an opaque Modal shows the window's default
      // background for a frame before the player draws (a white flash on opening).
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      // Both flags: on edge-to-edge Android a Modal without them is laid out in a different window
      // shape than the app, so the screen jumps/blinks when it opens and closes.
      statusBarTranslucent
      navigationBarTranslucent
    >
      <StatusBar style="light" />
      <View style={[styles.overlay, { paddingBottom: insets.bottom }]}>
        {/* Top Header Bar */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={handleClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Video Player Area */}
        <View style={styles.videoContainer}>
          {visible && (
            <VideoView
              style={styles.videoView}
              player={player}
              nativeControls
              contentFit="contain"
            />
          )}
        </View>
      </View>
    </Modal>
  );
};


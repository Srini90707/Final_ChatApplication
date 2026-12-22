import React, { useEffect, useMemo } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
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
      transparent={false}
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <StatusBar style="light" />
      <View style={styles.overlay}>
        {/* Top Header Bar */}
        <View style={styles.header}>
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


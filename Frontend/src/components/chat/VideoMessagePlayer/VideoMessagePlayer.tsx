import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BufferOptions, useVideoPlayer, VideoView } from 'expo-video';
import Ionicons from '@expo/vector-icons/Ionicons';
import { formatFileSize, getAttachmentUrl, toVideoSource } from '@/services/media/mediaService';
import { MessageStatus } from '@/types/chat';
import { VideoPlayerModal } from '../VideoPlayerModal/VideoPlayerModal';
import { styles } from './VideoMessagePlayer.styles';

export interface VideoMessagePlayerProps {
  sourceUrl: string;
  attachmentName?: string;
  attachmentSize?: number;
  status?: MessageStatus;
  /** 0-100 while the video is being uploaded. */
  uploadProgress?: number;
  /** Replaces opening the video in its own full-screen player (e.g. to open the chat's gallery). */
  onPress?: () => void;
}

/**
 * The inline preview is paused and only shows the first frame. By default players buffer ~20 s
 * ahead even while paused, so every video bubble on screen was downloading a large chunk of its
 * video. One second is enough for the poster frame.
 */
const PREVIEW_BUFFER_OPTIONS: BufferOptions = {
  preferredForwardBufferDuration: 1,
  minBufferForPlayback: 1,
};

export const VideoMessagePlayer: React.FC<VideoMessagePlayerProps> = ({
  sourceUrl,
  attachmentName,
  attachmentSize,
  status,
  uploadProgress,
  onPress,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const resolvedUrl = useMemo(() => getAttachmentUrl(sourceUrl), [sourceUrl]);
  const source = useMemo(() => toVideoSource(resolvedUrl), [resolvedUrl]);

  const previewPlayer = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.muted = true;
    try {
      p.bufferOptions = PREVIEW_BUFFER_OPTIONS;
      p.pause();
    } catch {}
  });

  const isSending = status === 'sending';

  const handleOpenPlayer = () => {
    if (isSending) return;
    try {
      previewPlayer.pause();
    } catch {}
    if (onPress) onPress();
    else setIsModalOpen(true);
  };

  return (
    <>
      <TouchableOpacity
        style={styles.container}
        activeOpacity={0.88}
        onPress={handleOpenPlayer}
        accessibilityRole="button"
        accessibilityLabel={`Play video ${attachmentName || ''}`}
      >
        {/* Native Video Background Thumbnail - pointerEvents none ensures click propagates to parent */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {resolvedUrl ? (
            <VideoView
              style={styles.videoPreview}
              player={previewPlayer}
              nativeControls={false}
              contentFit="cover"
            />
          ) : null}
          <View style={styles.backdropDarkener} />
        </View>

        {/* Center Circular Play Button */}
        {!isSending && (
          <View style={styles.playBtn} pointerEvents="none">
            <Ionicons name="play" size={26} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
        )}

        {/* Bottom Right Duration / Size Pill */}
        <View style={styles.metaBadge} pointerEvents="none">
          <Ionicons name="videocam" size={13} color="#FFFFFF" />
          <Text style={styles.metaText}>
            {attachmentSize ? formatFileSize(attachmentSize) : 'Video'}
          </Text>
        </View>

        {/* Sending Overlay */}
        {isSending && (
          <View style={styles.sendingOverlay}>
            <View style={styles.sendingPill}>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.sendingText}>
                {uploadProgress !== undefined && uploadProgress < 100
                  ? `Uploading ${uploadProgress}%`
                  : 'Sending...'}
              </Text>
            </View>
          </View>
        )}
      </TouchableOpacity>

      {/* Fullscreen Video Modal - Only mounted when opened to conserve codecs */}
      {isModalOpen && (
        <VideoPlayerModal
          visible={isModalOpen}
          videoUrl={resolvedUrl}
          title={attachmentName || 'Video'}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </>
  );
};


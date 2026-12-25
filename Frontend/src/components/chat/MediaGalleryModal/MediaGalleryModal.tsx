import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList as RNFlatList,
  ListRenderItem,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
// Gesture Handler's list: a pinch that starts on a photo wins over the swipe instead of both running.
import { FlatList, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useDecryptedMedia } from '@/hooks/useDecryptedMedia';
import { formatFileSize, getAttachmentUrl, toVideoSource } from '@/services/media/mediaService';
import { Message } from '@/types/chat';
import { formatDateSeparator, formatMessageTime } from '@/utils/dateUtils';
import { AUTO_DOWNLOAD_VIDEO_BYTES, getMessageMediaKind } from '@/utils/messageMedia';
import { ZoomableImage, ZoomableImageHandle } from '../ImageViewerModal/ZoomableImage';

const ZOOM_STEP = 1.6;

export interface MediaGalleryModalProps {
  /** The chat's photos and videos, oldest first. */
  items: Message[];
  /** The one that was tapped. */
  initialIndex: number;
  /** Whose media it is, for the header: "You" for the user's own. */
  isOwnMessage: (message: Message) => boolean;
  partnerName?: string;
  onClose: () => void;
}

/**
 * Every photo and video of a chat, full screen: swipe left and right to go through them, pinch or
 * double-tap a photo to zoom (swiping pauses while it is zoomed in). Mount it only while open.
 */
export const MediaGalleryModal: React.FC<MediaGalleryModalProps> = ({
  items,
  initialIndex,
  isOwnMessage,
  partnerName,
  onClose,
}) => {
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(initialIndex);
  const [isZoomed, setIsZoomed] = useState(false);
  const zoomHandle = useRef<ZoomableImageHandle | null>(null);
  const listRef = useRef<RNFlatList<Message>>(null);

  const current = items[index];
  const currentKind = current ? getMessageMediaKind(current) : null;

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / width);
      if (next >= 0 && next < items.length) setIndex(next);
    },
    [width, items.length]
  );

  // Back on the same page after the screen rotates.
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: index * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  const registerZoom = useCallback((handle: ZoomableImageHandle | null) => {
    zoomHandle.current = handle;
  }, []);

  const renderItem = useCallback<ListRenderItem<Message>>(
    ({ item, index: itemIndex }) => (
      <GalleryPage
        message={item}
        width={width}
        height={height}
        isActive={itemIndex === index}
        onZoomChange={setIsZoomed}
        registerZoom={registerZoom}
      />
    ),
    [width, height, index, registerZoom]
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<Message> | null | undefined, i: number) => ({ length: width, offset: width * i, index: i }),
    [width]
  );

  const title = current ? (isOwnMessage(current) ? 'You' : partnerName || 'Media') : '';
  const subtitle = current
    ? `${formatDateSeparator(current.timestamp)}, ${formatMessageTime(current.timestamp)}`
    : '';

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <StatusBar style="light" />
      {/* Gestures inside a Modal need their own root view (it is a separate native window). */}
      <GestureHandlerRootView style={styles.backdrop}>
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          extraData={index}
          horizontal
          pagingEnabled
          scrollEnabled={!isZoomed}
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={initialIndex}
          getItemLayout={getItemLayout}
          onMomentumScrollEnd={handleMomentumEnd}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
        />

        {/* Header */}
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.header}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onClose}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
          <Text style={styles.counter}>
            {index + 1} / {items.length}
          </Text>
        </SafeAreaView>

        {/* Zoom buttons for photos (videos have their own player controls) */}
        {currentKind === 'image' && (
          <SafeAreaView edges={['bottom']} style={styles.zoomBar} pointerEvents="box-none">
            <View style={styles.zoomPill}>
              <TouchableOpacity
                style={styles.zoomButton}
                onPress={() => zoomHandle.current?.zoomBy(1 / ZOOM_STEP)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Zoom out"
              >
                <Ionicons name="remove" size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.zoomButton}
                onPress={() => zoomHandle.current?.reset()}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Fit to screen"
              >
                <Ionicons name="scan-outline" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.zoomButton}
                onPress={() => zoomHandle.current?.zoomBy(ZOOM_STEP)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Zoom in"
              >
                <Ionicons name="add" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
};

const keyExtractor = (item: Message) => item.id;

interface GalleryPageProps {
  message: Message;
  width: number;
  height: number;
  isActive: boolean;
  onZoomChange: (zoomed: boolean) => void;
  registerZoom: (handle: ZoomableImageHandle | null) => void;
}

/** One photo or video. Encrypted files are decrypted the same way (and from the same cache) as the bubbles. */
const GalleryPage = React.memo<GalleryPageProps>(function GalleryPage({
  message,
  width,
  height,
  isActive,
  onZoomChange,
  registerZoom,
}) {
  const isVideo = getMessageMediaKind(message) === 'video';
  // Photos load as they come near; a video only on its own page, and a large one only on a tap.
  const autoLoad = !isVideo || (isActive && (message.attachmentSize ?? 0) <= AUTO_DOWNLOAD_VIDEO_BYTES);
  const media = useDecryptedMedia(message, autoLoad);
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const zoomRef = useRef<ZoomableImageHandle>(null);

  useEffect(() => {
    if (isActive && !isVideo) registerZoom(zoomRef.current);
  }, [isActive, isVideo, registerZoom, media.uri]);

  const source = useMemo(() => (media.uri ? { uri: getAttachmentUrl(media.uri) } : null), [media.uri]);

  let content: React.ReactNode;
  if (media.pending || !media.uri) {
    const label = media.failed
      ? 'Could not load. Tap to retry'
      : isVideo
        ? `Tap to download${message.attachmentSize ? ` · ${formatFileSize(message.attachmentSize)}` : ''}`
        : 'Tap to load';
    content = media.loading ? (
      <ActivityIndicator size="large" color="#6B7AF5" />
    ) : (
      <TouchableOpacity style={styles.placeholder} onPress={media.load} activeOpacity={0.8}>
        <Ionicons name={media.failed ? 'refresh' : isVideo ? 'download-outline' : 'image-outline'} size={40} color="#9AA0BD" />
        <Text style={styles.placeholderText}>{label}</Text>
      </TouchableOpacity>
    );
  } else if (isVideo) {
    // Only the page on screen holds a player, so swiping never plays two videos or keeps decoders.
    content = isActive ? (
      <GalleryVideo uri={media.uri} />
    ) : (
      <Ionicons name="play-circle-outline" size={64} color="rgba(255,255,255,0.7)" />
    );
  } else if (imageError) {
    content = (
      <View style={styles.placeholder}>
        <Ionicons name="image-outline" size={40} color="#9AA0BD" />
        <Text style={styles.placeholderText}>Unable to load this photo</Text>
      </View>
    );
  } else {
    content = (
      <>
        <ZoomableImage
          ref={zoomRef}
          source={source!}
          onLoadStart={() => setImageLoading(true)}
          onLoadEnd={() => setImageLoading(false)}
          onError={() => {
            setImageLoading(false);
            setImageError(true);
          }}
          onZoomChange={onZoomChange}
        />
        {imageLoading && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator size="large" color="#6B7AF5" />
          </View>
        )}
      </>
    );
  }

  return <View style={[styles.page, { width, height }]}>{content}</View>;
});

const GalleryVideo: React.FC<{ uri: string }> = ({ uri }) => {
  const source = useMemo(() => toVideoSource(getAttachmentUrl(uri)), [uri]);
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    try {
      p.play();
    } catch {}
  });
  return <VideoView style={styles.video} player={player} nativeControls contentFit="contain" />;
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#050811',
  },
  page: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  placeholderText: {
    color: '#9AA0BD',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(5, 8, 17, 0.75)',
  },
  circleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
    marginHorizontal: 12,
  },
  headerTitle: {
    color: '#F5F6FC',
    fontSize: 15,
    fontWeight: '600',
  },
  headerSubtitle: {
    color: '#9AA0BD',
    fontSize: 12,
    marginTop: 2,
  },
  counter: {
    color: '#C9CDE0',
    fontSize: 13,
    fontWeight: '600',
    minWidth: 40,
    textAlign: 'right',
  },
  zoomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingBottom: 16,
  },
  zoomPill: {
    flexDirection: 'row',
    gap: 6,
    padding: 6,
    borderRadius: 28,
    backgroundColor: 'rgba(5, 8, 17, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  zoomButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
});

import React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ZoomableImage, ZoomableImageHandle } from './ZoomableImage';

const ZOOM_STEP = 1.6;

export interface ImageViewerModalProps {
  visible: boolean;
  imageUrl?: string;
  title?: string;
  timestamp?: string;
  onClose: () => void;
}

export const ImageViewerModal: React.FC<ImageViewerModalProps> = ({
  visible,
  imageUrl,
  title,
  timestamp,
  onClose,
}) => {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);
  const zoomRef = React.useRef<ZoomableImageHandle>(null);

  React.useEffect(() => {
    if (visible) {
      setLoading(true);
      setError(false);
    }
  }, [visible, imageUrl]);

  // Stays mounted while hidden (a hidden Modal renders nothing), so closing fades out instead of
  // the viewer vanishing in one frame.
  if (!imageUrl) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* Gestures inside a Modal need their own root view (it is a separate native window). */}
      <GestureHandlerRootView style={styles.backdrop}>
        {/* Header Bar */}
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.header}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onClose}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Close image viewer"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.headerInfo}>
            {!!title && (
              <Text style={styles.headerTitle} numberOfLines={1}>
                {title}
              </Text>
            )}
            {!!timestamp && (
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {timestamp}
              </Text>
            )}
          </View>

          <View style={{ width: 40 }} />
        </SafeAreaView>

        {/* Centered Image */}
        <View style={styles.imageContainer}>
          {loading && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#6B7AF5" />
            </View>
          )}

          {error ? (
            <View style={styles.errorContainer}>
              <Ionicons name="image-outline" size={48} color="#9AA0BD" />
              <Text style={styles.errorText}>Unable to load full resolution photo</Text>
            </View>
          ) : (
            <ZoomableImage
              ref={zoomRef}
              source={{ uri: imageUrl }}
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setError(true);
              }}
            />
          )}
        </View>

        {/* Zoom buttons, for those who don't pinch or double-tap */}
        {!error && !loading && (
          <SafeAreaView edges={['bottom']} style={styles.zoomBar} pointerEvents="box-none">
            <View style={styles.zoomPill}>
              <TouchableOpacity
                style={styles.zoomButton}
                onPress={() => zoomRef.current?.zoomBy(1 / ZOOM_STEP)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Zoom out"
              >
                <Ionicons name="remove" size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.zoomButton}
                onPress={() => zoomRef.current?.reset()}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Fit to screen"
              >
                <Ionicons name="scan-outline" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.zoomButton}
                onPress={() => zoomRef.current?.zoomBy(ZOOM_STEP)}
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#050811',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(5, 8, 17, 0.75)',
    zIndex: 10,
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
    alignItems: 'center',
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
  imageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    overflow: 'hidden',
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
  loadingContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: {
    color: '#9AA0BD',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center',
  },
});

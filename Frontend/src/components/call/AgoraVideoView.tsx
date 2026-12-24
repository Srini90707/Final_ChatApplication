import React from 'react';
import { View, ViewStyle, StyleProp, Platform } from 'react-native';

// Gracefully load Agora video rendering components
let RtcSurfaceViewComponent: React.ComponentType<any> | null = null;
let RtcTextureViewComponent: React.ComponentType<any> | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const agoraModule = require('react-native-agora');
  if (agoraModule) {
    RtcSurfaceViewComponent = agoraModule.RtcSurfaceView || null;
    RtcTextureViewComponent = agoraModule.RtcTextureView || null;
  }
} catch {
  RtcSurfaceViewComponent = null;
  RtcTextureViewComponent = null;
}

export interface AgoraVideoViewProps {
  uid: number; // 0 for local user camera, or remoteUid for remote peer
  channelId?: string;
  zOrderMediaOverlay?: boolean;
  zOrderOnTop?: boolean;
  renderMode?: number; // 1 = RenderModeHidden (proportional fill/crop), 2 = RenderModeFit
  style?: StyleProp<ViewStyle>;
}

/**
 * Memoised, with a stable canvas object: the call screen re-renders every second (call timer), and
 * a new canvas made the native view set up the video again each time.
 */
export const AgoraVideoView = React.memo<AgoraVideoViewProps>(function AgoraVideoView({
  uid,
  channelId,
  zOrderMediaOverlay = false,
  zOrderOnTop = false,
  renderMode = 1,
  style,
}) {
  // On Android, RtcTextureView avoids SurfaceView black-screen and z-ordering bugs
  // when rendered inside React Native Modals or picture-in-picture overlays.
  // On iOS, RtcSurfaceView wraps native UIView which handles compositing smoothly.
  const Component =
    Platform.OS === 'android'
      ? (RtcTextureViewComponent || RtcSurfaceViewComponent)
      : (RtcSurfaceViewComponent || RtcTextureViewComponent);

  const canvas = React.useMemo(
    () =>
      uid === 0
        ? { uid: 0, renderMode, sourceType: 0 }
        : { uid, renderMode, ...(channelId ? { channelId } : {}) },
    [uid, renderMode, channelId]
  );

  if (!Component) {
    return <View style={style} />;
  }

  return (
    <Component
      canvas={canvas}
      zOrderMediaOverlay={zOrderMediaOverlay}
      zOrderOnTop={zOrderOnTop}
      style={style}
    />
  );
});

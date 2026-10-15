import React from 'react';
import { View, ViewStyle, StyleProp } from 'react-native';

// Gracefully load Agora RtcSurfaceView (available in native build / APK)
let RtcSurfaceViewComponent: React.ComponentType<any> | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const agoraModule = require('react-native-agora');
  if (agoraModule && agoraModule.RtcSurfaceView) {
    RtcSurfaceViewComponent = agoraModule.RtcSurfaceView;
  }
} catch {
  RtcSurfaceViewComponent = null;
}

export interface AgoraVideoViewProps {
  uid: number; // 0 for local user camera, or remoteUid for remote peer
  zOrderMediaOverlay?: boolean;
  zOrderOnTop?: boolean;
  renderMode?: number; // 1 = RenderModeHidden (proportional fill/crop), 2 = RenderModeFit
  style?: StyleProp<ViewStyle>;
}

export const AgoraVideoView: React.FC<AgoraVideoViewProps> = ({
  uid,
  zOrderMediaOverlay = false,
  zOrderOnTop = false,
  renderMode = 1,
  style,
}) => {
  if (!RtcSurfaceViewComponent) {
    return <View style={style} />;
  }

  const Component = RtcSurfaceViewComponent;
  return (
    <Component
      canvas={{ uid, renderMode }}
      zOrderMediaOverlay={zOrderMediaOverlay}
      zOrderOnTop={zOrderOnTop}
      style={style}
    />
  );
};

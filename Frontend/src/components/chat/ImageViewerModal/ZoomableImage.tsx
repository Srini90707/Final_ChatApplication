import React, { useCallback, useImperativeHandle, useState } from 'react';
import { Image, ImageProps, LayoutChangeEvent, StyleSheet } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

export const MIN_SCALE = 1;
export const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const TIMING = { duration: 220 };

export interface ZoomableImageHandle {
  /** Zooms by a factor around the centre (e.g. 1.5 in, 1 / 1.5 out). */
  zoomBy: (factor: number) => void;
  reset: () => void;
}

export interface ZoomableImageProps {
  source: ImageProps['source'];
  onLoadStart?: () => void;
  onLoadEnd?: () => void;
  onError?: () => void;
  /**
   * True while the photo is zoomed in (or being pinched), false once it is back to fitted. A
   * gallery uses it to stop swiping to the next photo while this one is zoomed.
   */
  onZoomChange?: (zoomed: boolean) => void;
}

function clamp(value: number, min: number, max: number) {
  'worklet';
  return Math.min(Math.max(value, min), max);
}

/**
 * A photo that can be zoomed: pinch to make it bigger or smaller, drag to move around while it is
 * zoomed in, double-tap to zoom in on a spot or back out. It never zooms out past fitted to the
 * screen, and never pans past the photo's edges.
 */
export const ZoomableImage = React.forwardRef<ZoomableImageHandle, ZoomableImageProps>(
  function ZoomableImage({ source, onLoadStart, onLoadEnd, onError, onZoomChange }, ref) {
    const width = useSharedValue(0);
    const height = useSharedValue(0);
    const scale = useSharedValue(1);
    const savedScale = useSharedValue(1);
    const tx = useSharedValue(0);
    const ty = useSharedValue(0);
    const savedTx = useSharedValue(0);
    const savedTy = useSharedValue(0);

    // Dragging only moves a zoomed-in photo; when fitted, a drag is left to the gallery's swipe.
    const [zoomed, setZoomed] = useState(false);
    const reportZoom = useCallback(
      (next: boolean) => {
        setZoomed(next);
        onZoomChange?.(next);
      },
      [onZoomChange]
    );

    /** Moves (x, y) inside the area the zoomed photo covers, so its edge never leaves the screen. */
    const bound = (x: number, y: number, s: number) => {
      'worklet';
      const maxX = (width.value * (s - 1)) / 2;
      const maxY = (height.value * (s - 1)) / 2;
      return { x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
    };

    const settle = (s: number, x: number, y: number) => {
      'worklet';
      const target = clamp(s, MIN_SCALE, MAX_SCALE);
      const p = target === MIN_SCALE ? { x: 0, y: 0 } : bound(x, y, target);
      scale.value = withTiming(target, TIMING);
      tx.value = withTiming(p.x, TIMING);
      ty.value = withTiming(p.y, TIMING);
      savedScale.value = target;
      savedTx.value = p.x;
      savedTy.value = p.y;
      scheduleOnRN(reportZoom, target > MIN_SCALE);
    };

    const pinch = usePinchGesture({
      onBegin: () => {
        'worklet';
        savedScale.value = scale.value;
        savedTx.value = tx.value;
        savedTy.value = ty.value;
      },
      onActivate: () => {
        'worklet';
        scheduleOnRN(reportZoom, true);
      },
      onUpdate: (e) => {
        'worklet';
        // A little give below fitted and above the maximum; it springs back on release.
        const next = clamp(savedScale.value * e.scale, MIN_SCALE * 0.7, MAX_SCALE * 1.2);
        // Keep the spot between the fingers under the fingers while zooming.
        const fx = e.focalX - width.value / 2;
        const fy = e.focalY - height.value / 2;
        const ratio = next / savedScale.value;
        scale.value = next;
        tx.value = fx - (fx - savedTx.value) * ratio;
        ty.value = fy - (fy - savedTy.value) * ratio;
      },
      onDeactivate: () => {
        'worklet';
        settle(scale.value, tx.value, ty.value);
      },
    });

    const pan = usePanGesture({
      enabled: zoomed,
      maxPointers: 2,
      onBegin: () => {
        'worklet';
        savedTx.value = tx.value;
        savedTy.value = ty.value;
      },
      onUpdate: (e) => {
        'worklet';
        if (scale.value <= MIN_SCALE) return; // nothing to move around when fitted
        tx.value = savedTx.value + e.translationX;
        ty.value = savedTy.value + e.translationY;
      },
      onDeactivate: () => {
        'worklet';
        settle(scale.value, tx.value, ty.value);
      },
    });

    const doubleTap = useTapGesture({
      numberOfTaps: 2,
      onDeactivate: (e) => {
        'worklet';
        if (e.canceled) return;
        if (scale.value > MIN_SCALE + 0.01) {
          settle(MIN_SCALE, 0, 0);
          return;
        }
        // Zoom in on the tapped spot.
        const fx = e.x - width.value / 2;
        const fy = e.y - height.value / 2;
        settle(DOUBLE_TAP_SCALE, -fx * (DOUBLE_TAP_SCALE - 1), -fy * (DOUBLE_TAP_SCALE - 1));
      },
    });

    const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

    useImperativeHandle(
      ref,
      () => ({
        zoomBy: (factor: number) => {
          const next = clamp(savedScale.value * factor, MIN_SCALE, MAX_SCALE);
          const ratio = next / savedScale.value;
          settle(next, savedTx.value * ratio, savedTy.value * ratio);
        },
        reset: () => settle(MIN_SCALE, 0, 0),
      }),
      // The shared values are stable; settle changes only with reportZoom.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [reportZoom]
    );

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
    }));

    const onLayout = (e: LayoutChangeEvent) => {
      width.value = e.nativeEvent.layout.width;
      height.value = e.nativeEvent.layout.height;
    };

    return (
      <GestureDetector gesture={gesture}>
        <Animated.View style={styles.fill} onLayout={onLayout} collapsable={false}>
          <Animated.View style={[styles.fill, animatedStyle]}>
            <Image
              source={source}
              style={styles.fill}
              resizeMode="contain"
              onLoadStart={onLoadStart}
              onLoadEnd={onLoadEnd}
              onError={onError}
            />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    );
  }
);

const styles = StyleSheet.create({
  fill: {
    width: '100%',
    height: '100%',
  },
});

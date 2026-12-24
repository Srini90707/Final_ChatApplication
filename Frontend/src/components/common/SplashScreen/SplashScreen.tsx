import React, { useEffect, useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface SplashScreenProps {
  onFinish?: () => void;
  isReady?: boolean;
}

const safeHaptic = (type: 'impact' | 'success') => {
  try {
    if (type === 'impact') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  } catch {
    // Ignore on unsupported devices
  }
};

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onFinish,
  isReady = true,
}) => {
  const [statusText, setStatusText] = useState('Initializing secure link...');

  // Animation shared values
  const logoScale = useSharedValue(0.1);
  const logoOpacity = useSharedValue(0);
  const floatY = useSharedValue(0);

  const ring1Scale = useSharedValue(0.8);
  const ring1Opacity = useSharedValue(0);

  const ring2Scale = useSharedValue(0.8);
  const ring2Opacity = useSharedValue(0);

  const brandOpacity = useSharedValue(0);
  const brandTranslateY = useSharedValue(24);

  const progress = useSharedValue(0);

  const orb1Y = useSharedValue(0);
  const orb2Y = useSharedValue(0);

  const screenScale = useSharedValue(1);
  const screenOpacity = useSharedValue(1);

  // Status text progression
  useEffect(() => {
    const t1 = setTimeout(() => {
      setStatusText('Syncing end-to-end keys...');
    }, 800);

    const t2 = setTimeout(() => {
      setStatusText('Securing chat environment...');
    }, 1500);

    const t3 = setTimeout(() => {
      setStatusText('Ready • Welcome back');
    }, 2100);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  useEffect(() => {
    // 1. Ambient Background Orbs float
    orb1Y.value = withRepeat(
      withSequence(
        withTiming(-30, { duration: 3500, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 3500, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    orb2Y.value = withRepeat(
      withSequence(
        withTiming(25, { duration: 4000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 4000, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    // 2. Hero Logo Elastic Entrance
    logoScale.value = withSpring(1, { damping: 11, stiffness: 120 });
    logoOpacity.value = withTiming(1, { duration: 400 });

    const hapticTimer = setTimeout(() => {
      safeHaptic('impact');
    }, 380);

    // 3. Subtle floating breathing for hero emblem
    floatY.value = withDelay(
      600,
      withRepeat(
        withSequence(
          withTiming(-8, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        true
      )
    );

    // 4. Sonar Radar Rings pulsing outwards
    ring1Scale.value = withDelay(
      350,
      withRepeat(
        withTiming(2.4, { duration: 2400, easing: Easing.out(Easing.cubic) }),
        -1,
        false
      )
    );
    ring1Opacity.value = withDelay(
      350,
      withRepeat(
        withSequence(
          withTiming(0.65, { duration: 400 }),
          withTiming(0, { duration: 2000, easing: Easing.out(Easing.quad) })
        ),
        -1,
        false
      )
    );

    ring2Scale.value = withDelay(
      1100,
      withRepeat(
        withTiming(2.4, { duration: 2400, easing: Easing.out(Easing.cubic) }),
        -1,
        false
      )
    );
    ring2Opacity.value = withDelay(
      1100,
      withRepeat(
        withSequence(
          withTiming(0.65, { duration: 400 }),
          withTiming(0, { duration: 2000, easing: Easing.out(Easing.quad) })
        ),
        -1,
        false
      )
    );

    // 5. Brand text slide & fade
    brandOpacity.value = withDelay(650, withTiming(1, { duration: 600 }));
    brandTranslateY.value = withDelay(
      650,
      withSpring(0, { damping: 14, stiffness: 130 })
    );

    // 6. Charging Progress Bar (0 to 100%)
    progress.value = withDelay(
      400,
      withTiming(1, {
        duration: 1700,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      })
    );

    return () => {
      clearTimeout(hapticTimer);
    };
  }, []);

  // When both minimum display time (2.3s) and isReady (auth resolved) are met, transition out!
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;

    if (isReady) {
      timeout = setTimeout(() => {
        safeHaptic('success');
        screenScale.value = withTiming(1.08, {
          duration: 350,
          easing: Easing.out(Easing.cubic),
        });
        screenOpacity.value = withTiming(
          0,
          { duration: 320, easing: Easing.in(Easing.quad) },
          (finished) => {
            if (finished && onFinish) {
              runOnJS(onFinish)();
            }
          }
        );
      }, 2350);
    }

    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [isReady, onFinish]);

  // Animated Styles
  const animatedScreenStyle = useAnimatedStyle(() => ({
    transform: [{ scale: screenScale.value }],
    opacity: screenOpacity.value,
  }));

  const animatedLogoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }, { translateY: floatY.value }],
    opacity: logoOpacity.value,
  }));

  const animatedRing1Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring1Scale.value }],
    opacity: ring1Opacity.value,
  }));

  const animatedRing2Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring2Scale.value }],
    opacity: ring2Opacity.value,
  }));

  const animatedBrandStyle = useAnimatedStyle(() => ({
    opacity: brandOpacity.value,
    transform: [{ translateY: brandTranslateY.value }],
  }));

  const animatedProgressStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  const animatedOrb1Style = useAnimatedStyle(() => ({
    transform: [{ translateY: orb1Y.value }],
  }));

  const animatedOrb2Style = useAnimatedStyle(() => ({
    transform: [{ translateY: orb2Y.value }],
  }));

  return (
    <Animated.View style={[styles.rootContainer, animatedScreenStyle]}>
      {/* 1. Deep Space Midnight Mesh Canvas */}
      <LinearGradient
        colors={['#060913', '#0B1224', '#110F2E', '#080A16']}
        locations={[0, 0.45, 0.8, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* 2. Top-Left Luminous Cyan Aurora Orb */}
      <Animated.View style={[styles.orbTopLeft, animatedOrb1Style]}>
        <Svg width={300} height={300} viewBox="0 0 300 300">
          <Defs>
            <RadialGradient id="cyanOrb" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor="#22B8C9" stopOpacity="0.45" />
              <Stop offset="60%" stopColor="#6B7AF5" stopOpacity="0.18" />
              <Stop offset="100%" stopColor="#060913" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={150} cy={150} r={148} fill="url(#cyanOrb)" />
        </Svg>
      </Animated.View>

      {/* 3. Bottom-Right Luminous Magenta/Violet Aurora Orb */}
      <Animated.View style={[styles.orbBottomRight, animatedOrb2Style]}>
        <Svg width={340} height={340} viewBox="0 0 340 340">
          <Defs>
            <RadialGradient id="magentaOrb" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor="#9B7CF3" stopOpacity="0.42" />
              <Stop offset="60%" stopColor="#EC4899" stopOpacity="0.15" />
              <Stop offset="100%" stopColor="#060913" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={170} cy={170} r={168} fill="url(#magentaOrb)" />
        </Svg>
      </Animated.View>

      {/* 4. Ambient Sparkle Dust Elements */}
      <View style={styles.starsLayer} pointerEvents="none">
        <View style={[styles.starDot, { top: '18%', left: '22%', opacity: 0.5 }]} />
        <View style={[styles.starDot, { top: '26%', right: '18%', width: 3, height: 3, opacity: 0.8 }]} />
        <View style={[styles.starDot, { top: '65%', left: '14%', opacity: 0.6 }]} />
        <View style={[styles.starDot, { top: '75%', right: '25%', width: 4, height: 4, opacity: 0.9 }]} />
        <View style={[styles.starDot, { top: '45%', right: '10%', opacity: 0.4 }]} />
      </View>

      {/* 5. Center Hero Showcase Section */}
      <View style={styles.centerHeroSection}>
        {/* Outward Sonar Resonance Wave 1 */}
        <Animated.View style={[styles.sonarWaveRing, animatedRing1Style]} />

        {/* Outward Sonar Resonance Wave 2 */}
        <Animated.View style={[styles.sonarWaveRing, animatedRing2Style]} />

        {/* Central Luminous 3D Glass Emblem */}
        <Animated.View style={[styles.emblemContainer, animatedLogoStyle]}>
          {/* Multi-layered Neon Ambient Backglow */}
          <View style={styles.ambientNeonGlow} />

          {/* Spherical Gradient Core with Curved Specular Highlights */}
          <LinearGradient
            colors={['#5465F0', '#5A55E0', '#7C3AED', '#9333EA']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.emblemSphere}
          >
            {/* Specular 3D Glass Reflection Hemisphere */}
            <View style={styles.glassReflection} />

            {/* Signature Dual Overlapping Chat Bubbles Icon */}
            <Ionicons
              name="chatbubbles"
              size={58}
              color="#FFFFFF"
              style={styles.chatIcon}
            />
          </LinearGradient>

          {/* Orbiting Sparkle Star Accent Badge */}
          <View style={styles.orbitSparkleBadge}>
            <LinearGradient
              colors={['#5CC8D8', '#5465F0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.sparkleBadgeInner}
            >
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
            </LinearGradient>
          </View>
        </Animated.View>
      </View>

      {/* 6. Typography & Brand Presentation */}
      <Animated.View style={[styles.brandContainer, animatedBrandStyle]}>
        <View style={styles.titleRow}>
          <Text style={styles.brandTitle}>ChatApp</Text>
        </View>

        {/* Encrypted Security Capsule Pill */}
        <View style={styles.securityPill}>
          <View style={styles.greenBeaconDot} />
          <Ionicons
            name="shield-checkmark"
            size={13}
            color="#5CC8D8"
            style={{ marginRight: 5 }}
          />
          <Text style={styles.securityPillText}>END-TO-END ENCRYPTED</Text>
        </View>

        {/* Futuristic Laser Progress Track */}
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressBarFill, animatedProgressStyle]}>
            <LinearGradient
              colors={['#5CC8D8', '#5465F0', '#A855F7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </View>

        {/* Real-time Loading Status Feedback */}
        <Text style={styles.statusLabel}>{statusText}</Text>
      </Animated.View>

      {/* 7. Bottom Elegant Cryptography Subtext */}
      <View style={styles.footerContainer}>
        <Text style={styles.footerText}>
          SECURE COMMUNICATIONS • QUANTUM-READY
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#060913',
  },

  /* Atmospheric Aurora Glows */
  orbTopLeft: {
    position: 'absolute',
    top: -60,
    left: -80,
    width: 300,
    height: 300,
  },
  orbBottomRight: {
    position: 'absolute',
    bottom: -80,
    right: -80,
    width: 340,
    height: 340,
  },
  starsLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  starDot: {
    position: 'absolute',
    width: 2.5,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },

  /* Center Hero Area */
  centerHeroSection: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 240,
    height: 240,
    position: 'relative',
    marginBottom: 16,
  },
  sonarWaveRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
    borderColor: '#5CC8D8',
  },

  /* 3D Glowing Glass Emblem */
  emblemContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ambientNeonGlow: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    backgroundColor: 'rgba(84, 101, 240, 0.35)',
    shadowColor: '#5465F0',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 36,
    elevation: 12,
  },
  emblemSphere: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    overflow: 'hidden',
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 10,
  },
  glassReflection: {
    position: 'absolute',
    top: -20,
    left: 15,
    right: 15,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    transform: [{ rotate: '-18deg' }],
  },
  chatIcon: {
    textShadowColor: 'rgba(0, 0, 0, 0.28)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 6,
  },

  /* Orbit Sparkle Badge */
  orbitSparkleBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    borderRadius: 15,
    borderWidth: 2.5,
    borderColor: '#060913',
    elevation: 6,
    zIndex: 10,
  },
  sparkleBadgeInner: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Brand Typography & Presentation */
  brandContainer: {
    alignItems: 'center',
    paddingHorizontal: 24,
    marginTop: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  brandTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    textShadowColor: 'rgba(84, 101, 240, 0.5)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 14,
  },

  /* End-to-End Security Capsule Pill */
  securityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    marginBottom: 32,
  },
  greenBeaconDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#14B8A6',
    marginRight: 6,
    shadowColor: '#14B8A6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 5,
  },
  securityPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#D3D7EA',
    letterSpacing: 1,
  },

  /* Laser Progress Bar */
  progressTrack: {
    width: 190,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
    overflow: 'hidden',
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#9AA0BD',
    letterSpacing: 0.2,
    textAlign: 'center',
  },

  /* Footer */
  footerContainer: {
    position: 'absolute',
    bottom: 34,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: 'rgba(148, 163, 184, 0.5)',
    letterSpacing: 1.5,
  },
});

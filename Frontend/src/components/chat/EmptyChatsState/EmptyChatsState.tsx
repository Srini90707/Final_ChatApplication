import React, { useEffect } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useTheme } from '@/theme';

export interface EmptyChatsStateProps {
  onStartNewChat?: () => void;
  onDiscoverPress?: () => void;
}

export const EmptyChatsState: React.FC<EmptyChatsStateProps> = ({
  onStartNewChat,
  onDiscoverPress,
}) => {
  const { theme } = useTheme();
  const handleAction = onDiscoverPress || onStartNewChat;

  // Gentle Reanimated floating & breathing animations
  const floatY = useSharedValue(0);
  const ringScale = useSharedValue(1);
  const badgeScale = useSharedValue(1);

  useEffect(() => {
    // 60fps vertical float for the central speech bubble
    floatY.value = withRepeat(
      withSequence(
        withTiming(-6, { duration: 2500, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 2500, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );

    // Subtle breathing pulse for background halo
    ringScale.value = withRepeat(
      withSequence(
        withTiming(1.025, { duration: 3200, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.975, { duration: 3200, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    // Subtle counter-pulse for badges
    badgeScale.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
  }, []);

  const animatedFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  const animatedRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
  }));

  const animatedBadgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value }],
  }));

  const handleSyncContacts = () => {
    Alert.alert(
      'Sync Contacts',
      'Contact syncing is active. Your friends who use ChatApp will appear automatically.',
      [{ text: 'Got it' }]
    );
  };

  const isDark = theme.isDark;

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      {/* Hero Illustration Graphic Area */}
      <View style={styles.illustrationArea}>
        {/* Prominent Soft-Blue Circular Backdrop Disk + Ambient Glow */}
        <Animated.View style={[styles.haloContainer, animatedRingStyle]}>
          <Svg width={240} height={240} viewBox="0 0 240 240">
            <Defs>
              {/* Clearly visible soft pastel-blue circular disk */}
              <RadialGradient id="circleDiskGrad" cx="50%" cy="40%" rx="55%" ry="55%">
                <Stop
                  offset="0%"
                  stopColor={isDark ? '#192646' : '#EFF6FF'}
                  stopOpacity={1}
                />
                <Stop
                  offset="70%"
                  stopColor={isDark ? '#15213D' : '#E2EEFE'}
                  stopOpacity={0.96}
                />
                <Stop
                  offset="100%"
                  stopColor={isDark ? '#111C35' : '#D8E8FD'}
                  stopOpacity={0.92}
                />
              </RadialGradient>

              {/* Faint ambient outer glow halo */}
              <RadialGradient id="outerHaloGrad" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop
                  offset="65%"
                  stopColor={isDark ? '#2575E6' : '#93C5FD'}
                  stopOpacity={isDark ? 0.22 : 0.26}
                />
                <Stop
                  offset="100%"
                  stopColor={isDark ? '#0B1120' : '#FFFFFF'}
                  stopOpacity={0}
                />
              </RadialGradient>
            </Defs>

            {/* Ambient outer halo ring */}
            <Circle cx={120} cy={120} r={116} fill="url(#outerHaloGrad)" />

            {/* Clearly visible circular backdrop disk */}
            <Circle
              cx={120}
              cy={120}
              r={96}
              fill={isDark ? 'rgba(37, 117, 230, 0.2)' : 'url(#circleDiskGrad)'}
              stroke={isDark ? '#1E2D4A' : '#EBF3FE'}
              strokeWidth="1.5"
            />
          </Svg>
        </Animated.View>

        {/* Top-Left Radiating Designer Sparks */}
        <View style={styles.sparksContainer}>
          <Svg width={46} height={46} viewBox="0 0 46 46">
            <Line
              x1="36"
              y1="34"
              x2="22"
              y2="18"
              stroke="#38BDF8"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <Line
              x1="28"
              y1="40"
              x2="14"
              y2="32"
              stroke="#38BDF8"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <Line
              x1="42"
              y1="24"
              x2="34"
              y2="10"
              stroke="#38BDF8"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </Svg>
        </View>

        {/* Orbiting Green Badge Top-Right (Group) */}
        <Animated.View style={[styles.orbitBadgeTopRight, animatedBadgeStyle]}>
          <LinearGradient
            colors={['#34D399', '#059669']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.badgeGradient}
          >
            <Ionicons name="people" size={20} color="#FFFFFF" />
          </LinearGradient>
        </Animated.View>

        {/* Orbiting Violet Badge Bottom-Left (Add Person) */}
        <Animated.View style={[styles.orbitBadgeBottomLeft, animatedBadgeStyle]}>
          <LinearGradient
            colors={['#8B5CF6', '#6D28D9']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.badgeGradient}
          >
            <Ionicons name="person-add" size={18} color="#FFFFFF" />
          </LinearGradient>
        </Animated.View>

        {/* Main Floating Speech Bubble + Realistic Feathered Ground Shadow */}
        <Animated.View style={[styles.bubbleWrapper, animatedFloatStyle]}>
          <Svg width={138} height={126} viewBox="0 0 138 126">
            <Defs>
              {/* Vibrant Diagonal Blue-to-Violet Bubble Gradient */}
              <SvgLinearGradient id="bubbleGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#2575FC" />
                <Stop offset="100%" stopColor="#6A11CB" />
              </SvgLinearGradient>

              {/* Feathered Radial Ground Shadow */}
              <RadialGradient id="bubbleShadow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0%" stopColor="#2575FC" stopOpacity="0.32" />
                <Stop offset="55%" stopColor="#6A11CB" stopOpacity="0.14" />
                <Stop offset="100%" stopColor="#2575FC" stopOpacity="0" />
              </RadialGradient>
            </Defs>

            {/* Feathered Elliptical Drop Shadow */}
            <Ellipse cx={69} cy={112} rx={44} ry={7} fill="url(#bubbleShadow)" />

            {/* Smooth Speech Bubble Body with Curved Tail */}
            <Path
              d="M 50,6 
                 L 88,6 
                 C 110,6 126,20 126,42 
                 L 126,54 
                 C 126,76 110,90 88,90 
                 L 52,90 
                 C 42,90 32,94 24,106 
                 C 24,99 25,93 27,89 
                 C 16,85 12,73 12,54 
                 L 12,42 
                 C 12,20 28,6 50,6 
                 Z"
              fill="url(#bubbleGradient)"
            />

            {/* 3 Perfectly Centered White Dots */}
            <Circle cx={55} cy={48} r={4.5} fill="#FFFFFF" />
            <Circle cx={69} cy={48} r={4.5} fill="#FFFFFF" />
            <Circle cx={83} cy={48} r={4.5} fill="#FFFFFF" />
          </Svg>
        </Animated.View>
      </View>

      {/* Typography Hierarchy (Positioned with Clean Clearance Below the Graphic) */}
      <Text style={[styles.title, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
        Your conversations start here
      </Text>
      <Text style={[styles.subtitle, { color: isDark ? '#94A3B8' : '#64748B' }]}>
        Connect with friends and colleagues to start{'\n'}chatting and calling securely.
      </Text>

      {/* Primary CTA Button: Gradient Pill with Left Chat Icon + Text + Right Arrow */}
      <TouchableOpacity
        onPress={handleAction}
        activeOpacity={0.85}
        style={styles.primaryButtonTouch}
      >
        <LinearGradient
          colors={['#1D75FD', '#7A22FD']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.primaryButtonGradient}
        >
          <Ionicons
            name="chatbubble-ellipses"
            size={19}
            color="#FFFFFF"
            style={styles.btnChatIcon}
          />
          <Text style={styles.primaryButtonText}>Discover People</Text>
          <Ionicons
            name="arrow-forward"
            size={18}
            color="#FFFFFF"
            style={styles.btnArrowIcon}
          />
        </LinearGradient>
      </TouchableOpacity>

      {/* Secondary Text Link with Sync Icon */}
      <TouchableOpacity
        onPress={handleSyncContacts}
        style={styles.secondaryLink}
        activeOpacity={0.7}
        hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
      >
        <Ionicons
          name="sync"
          size={16}
          color="#1D75FD"
          style={styles.syncIcon}
        />
        <Text style={styles.secondaryLinkText}>
          Sync contacts or invite friends
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 28,
    paddingTop: 8,
    paddingBottom: 90,
  },
  illustrationArea: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    width: 240,
    height: 236,
  },
  haloContainer: {
    position: 'absolute',
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Top-Left Radiating Sparks */
  sparksContainer: {
    position: 'absolute',
    top: 24,
    left: 20,
    width: 46,
    height: 46,
    zIndex: 6,
  },

  /* Orbiting Badges */
  orbitBadgeTopRight: {
    position: 'absolute',
    top: 26,
    right: 22,
    borderRadius: 22,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
    zIndex: 10,
  },
  orbitBadgeBottomLeft: {
    position: 'absolute',
    bottom: 28,
    left: 18,
    borderRadius: 22,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
    zIndex: 10,
  },
  badgeGradient: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Main Speech Bubble Wrapper */
  bubbleWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },

  /* Typography */
  title: {
    fontSize: 23,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 310,
    marginBottom: 24,
  },

  /* Primary Button */
  primaryButtonTouch: {
    borderRadius: 26,
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 16,
    elevation: 8,
    marginBottom: 16,
  },
  primaryButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    paddingHorizontal: 28,
    borderRadius: 26,
    minWidth: 265,
  },
  btnChatIcon: {
    marginRight: 10,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  btnArrowIcon: {
    marginLeft: 10,
  },

  /* Secondary Link */
  secondaryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  syncIcon: {
    marginRight: 7,
  },
  secondaryLinkText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#1D75FD',
  },
});

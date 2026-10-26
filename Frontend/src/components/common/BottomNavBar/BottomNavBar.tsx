import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '@/theme';

export type MainTabType = 'chats' | 'people' | 'profile';

interface BottomNavBarProps {
  activeTab: MainTabType;
  onTabChange: (tab: MainTabType) => void;
  pendingRequestCount?: number;
  unreadChatsCount?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface TabButtonProps {
  name: MainTabType;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
  isActive: boolean;
  onPress: () => void;
  badgeCount?: number;
}

const TabButton: React.FC<TabButtonProps> = ({
  name,
  label,
  activeIcon,
  inactiveIcon,
  isActive,
  onPress,
  badgeCount = 0,
}) => {
  const { theme } = useTheme();
  const scale = useSharedValue(isActive ? 1.08 : 1);

  React.useEffect(() => {
    scale.value = withSpring(isActive ? 1.08 : 1, { damping: 14, stiffness: 280 });
  }, [isActive]);

  const animatedIconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    onPress();
  };

  const activeColor = '#2575E6';
  const inactiveColor = theme.isDark ? '#64748B' : '#94A3B8';

  return (
    <AnimatedPressable
      onPress={handlePress}
      style={styles.tabButton}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={`${label} tab`}
    >
      <Animated.View style={[styles.iconContainer, animatedIconStyle]}>
        <Ionicons
          name={isActive ? activeIcon : inactiveIcon}
          size={24}
          color={isActive ? activeColor : inactiveColor}
        />
        {badgeCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {badgeCount > 99 ? '99+' : badgeCount}
            </Text>
          </View>
        )}
      </Animated.View>

      <Text
        style={[
          styles.tabLabel,
          {
            color: isActive ? activeColor : inactiveColor,
            fontWeight: isActive ? '700' : '500',
          },
        ]}
      >
        {label}
      </Text>

      {/* Small glowing active pill indicator underneath */}
      {isActive && <View style={styles.activeIndicatorDot} />}
    </AnimatedPressable>
  );
};

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onTabChange,
  pendingRequestCount = 0,
  unreadChatsCount = 0,
}) => {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 12 : 8);

  return (
    <View style={[styles.outerContainer, { paddingBottom: bottomInset }]}>
      {/* Floating rounded bar with blur/translucency & subtle border */}
      <View
        style={[
          styles.floatingBar,
          {
            backgroundColor: theme.colors.tabBarBackground,
            borderColor: theme.colors.tabBarBorder,
          },
        ]}
      >
        <TabButton
          name="chats"
          label="Chats"
          activeIcon="chatbubbles"
          inactiveIcon="chatbubbles-outline"
          isActive={activeTab === 'chats'}
          onPress={() => onTabChange('chats')}
          badgeCount={unreadChatsCount}
        />

        <TabButton
          name="people"
          label="People"
          activeIcon="people"
          inactiveIcon="people-outline"
          isActive={activeTab === 'people'}
          onPress={() => onTabChange('people')}
          badgeCount={pendingRequestCount}
        />

        <TabButton
          name="profile"
          label="Profile"
          activeIcon="person"
          inactiveIcon="person-outline"
          isActive={activeTab === 'profile'}
          onPress={() => onTabChange('profile')}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 16,
    zIndex: 50,
  },
  floatingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 420,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    paddingHorizontal: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 10,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    paddingVertical: 6,
  },
  iconContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 11,
    marginTop: 2,
    letterSpacing: 0.2,
  },
  activeIndicatorDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2575E6',
    marginTop: 2,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
});

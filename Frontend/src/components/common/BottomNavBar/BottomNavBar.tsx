import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Path } from 'react-native-svg';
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
  isActive: boolean;
  onPress: () => void;
  badgeCount?: number;
}

const TabButton: React.FC<TabButtonProps> = ({
  name,
  label,
  isActive,
  onPress,
  badgeCount = 0,
}) => {
  const { theme } = useTheme();
  const scale = useSharedValue(isActive ? 1.05 : 1);

  React.useEffect(() => {
    scale.value = withSpring(isActive ? 1.05 : 1, { damping: 14, stiffness: 280 });
  }, [isActive]);

  const animatedIconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const activeColor = '#5465F0';
  const inactiveColor = theme.isDark ? '#A6ACC8' : '#646B8C';

  const renderIcon = () => {
    if (name === 'chats') {
      return (
        <Svg width={25} height={23} viewBox="0 0 25 23">
          <Path
            d="M 5,1 C 2.5,1 0.5,3 0.5,5.5 L 0.5,14.5 C 0.5,17 2.5,19 5,19 L 6.5,19 L 6.5,22 C 6.5,22.6 7.2,22.9 7.7,22.5 L 12,19 L 20,19 C 22.5,19 24.5,17 24.5,14.5 L 24.5,5.5 C 24.5,3 22.5,1 20,1 Z"
            fill={isActive ? activeColor : 'none'}
            stroke={isActive ? activeColor : inactiveColor}
            strokeWidth={isActive ? '0' : '1.8'}
          />
        </Svg>
      );
    }

    if (name === 'people') {
      return (
        <Ionicons
          name={isActive ? 'people' : 'people-outline'}
          size={24}
          color={isActive ? activeColor : inactiveColor}
        />
      );
    }

    return (
      <Ionicons
        name={isActive ? 'person' : 'person-outline'}
        size={23}
        color={isActive ? activeColor : inactiveColor}
      />
    );
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      style={styles.tabButton}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={`${label} tab`}
    >
      <Animated.View style={[styles.iconContainer, animatedIconStyle]}>
        {renderIcon()}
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

      {/* Thin capsule active indicator pill */}
      {isActive ? (
        <View style={styles.activeIndicatorBar} />
      ) : (
        <View style={styles.inactiveIndicatorPlaceholder} />
      )}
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

  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 10);

  return (
    <View style={[styles.outerContainer, { paddingBottom: bottomInset }]}>
      {/* Floating rounded bar with pure white/dark background, subtle dividers & soft floating shadow */}
      <View
        style={[
          styles.floatingBar,
          {
            backgroundColor: theme.isDark ? '#171B2E' : '#FFFFFF',
            borderColor: theme.isDark ? '#272D46' : '#EEF0F8',
          },
        ]}
      >
        <TabButton
          name="chats"
          label="Chats"
          isActive={activeTab === 'chats'}
          onPress={() => onTabChange('chats')}
          badgeCount={unreadChatsCount}
        />

        <TabButton
          name="people"
          label="People"
          isActive={activeTab === 'people'}
          onPress={() => onTabChange('people')}
          badgeCount={pendingRequestCount}
        />

        <TabButton
          name="profile"
          label="Profile"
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
    paddingHorizontal: 18,
    zIndex: 50,
  },
  floatingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 420,
    height: 66,
    borderRadius: 33,
    borderWidth: 1,
    paddingHorizontal: 12,
    shadowColor: '#1F2440',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 8,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    paddingVertical: 5,
  },
  verticalDivider: {
    width: 1,
    height: 24,
  },
  iconContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    height: 25,
  },
  tabLabel: {
    fontSize: 12,
    marginTop: 3,
    letterSpacing: 0.1,
  },
  activeIndicatorBar: {
    width: 20,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#5465F0',
    marginTop: 3,
  },
  inactiveIndicatorPlaceholder: {
    width: 20,
    height: 3,
    marginTop: 3,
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

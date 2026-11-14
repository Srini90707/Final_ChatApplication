import React, { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme';

export interface ConversationSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onClear?: () => void;
}

export const ConversationSearchBar: React.FC<ConversationSearchBarProps> = ({
  value,
  onChangeText,
  placeholder = 'Search chats or messages...',
  onClear,
}) => {
  const { theme } = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<any>(null);

  const focusAnim = useSharedValue(0);

  const handleFocus = () => {
    setIsFocused(true);
    focusAnim.value = withTiming(1, { duration: 200 });
  };

  const handleBlur = () => {
    setIsFocused(false);
    focusAnim.value = withTiming(0, { duration: 200 });
  };

  const handleClear = () => {
    onChangeText('');
    onClear?.();
    inputRef.current?.focus();
  };

  const animatedContainerStyle = useAnimatedStyle(() => {
    return {
      borderColor: focusAnim.value === 1 ? '#1D75FD' : theme.isDark ? '#1E2D4A' : '#E8EEF5',
      backgroundColor: theme.isDark ? '#16233B' : '#F6F8FB',
      shadowColor: '#1D75FD',
      shadowOpacity: focusAnim.value * 0.14,
      shadowRadius: focusAnim.value * 8,
      elevation: focusAnim.value * 2,
    };
  });

  return (
    <View style={styles.container}>
      <Pressable
        onPress={() => inputRef.current?.focus()}
        accessible={false}
        style={styles.pressableContainer}
      >
        <Animated.View style={[styles.searchPill, animatedContainerStyle]}>
          <Ionicons
            name="search-outline"
            size={19}
            color={isFocused ? '#1D75FD' : theme.isDark ? '#64748B' : '#94A3B8'}
            style={styles.searchIcon}
          />
          <TextInput
            ref={inputRef}
            style={[
              styles.input,
              {
                color: theme.colors.textPrimary,
              },
            ]}
            placeholder={placeholder}
            placeholderTextColor={theme.isDark ? '#64748B' : '#94A3B8'}
            value={value}
            onChangeText={onChangeText}
            onFocus={handleFocus}
            onBlur={handleBlur}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityRole="search"
            accessibilityLabel="Search conversations"
          />
          {value.length > 0 && (
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={handleClear}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Clear search input"
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={theme.isDark ? '#94A3B8' : '#64748B'}
              />
            </TouchableOpacity>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: 2,
  },
  pressableContainer: {
    width: '100%',
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
  },
  searchIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '400',
    paddingVertical: 0,
    height: '100%',
  },
  clearBtn: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

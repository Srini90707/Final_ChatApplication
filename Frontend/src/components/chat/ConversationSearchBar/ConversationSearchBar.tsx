import React, { useState } from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useThemedStyles } from '@/theme';
import { createStyles } from './ConversationSearchBar.styles';

export interface ConversationSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export const ConversationSearchBar: React.FC<ConversationSearchBarProps> = ({
  value,
  onChangeText,
  placeholder = 'Search conversations',
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.container}>
      <View style={[styles.searchWrapper, isFocused && styles.searchWrapperFocused]}>
        <Ionicons
          name="search-outline"
          size={19}
          color={isFocused ? '#2675E8' : (theme.isDark ? '#94A3B8' : '#78869A')}
          style={styles.searchIcon}
        />
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={theme.isDark ? '#64748B' : '#94A3B8'}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {value.length > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={() => onChangeText('')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Clear search text"
          >
            <Ionicons
              name="close-circle"
              size={18}
              color={theme.isDark ? '#94A3B8' : '#94A3B8'}
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

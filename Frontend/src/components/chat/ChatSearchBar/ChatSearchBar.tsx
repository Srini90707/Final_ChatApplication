import React, { useRef } from 'react';
import {
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme, useThemedStyles } from '@/theme';
import { createStyles } from './ChatSearchBar.styles';

export interface ChatSearchBarProps {
  query: string;
  onChangeQuery: (text: string) => void;
  onClose: () => void;
  matchCount: number;
  currentMatchIndex: number;
  onNextMatch: () => void;
  onPrevMatch: () => void;
}

export const ChatSearchBar: React.FC<ChatSearchBarProps> = ({
  query,
  onChangeQuery,
  onClose,
  matchCount,
  currentMatchIndex,
  onNextMatch,
  onPrevMatch,
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const inputRef = useRef<any>(null);

  const hasMatches = matchCount > 0;
  const isQueryEntered = query.trim().length > 0;

  return (
    <View style={styles.container}>
      {/* Exit search button */}
      <TouchableOpacity
        style={styles.backButton}
        onPress={onClose}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        activeOpacity={0.7}
        accessibilityLabel="Close search"
        accessibilityRole="button"
      >
        <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
      </TouchableOpacity>

      {/* Input box */}
      <View style={styles.inputWrapper}>
        <Ionicons
          name="search"
          size={16}
          color={theme.colors.textMuted}
          style={styles.searchIcon}
        />
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder="Search in chat..."
          placeholderTextColor={theme.colors.textMuted}
          value={query}
          onChangeText={onChangeQuery}
          autoFocus
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {isQueryEntered && (
          <TouchableOpacity
            style={styles.clearButton}
            onPress={() => {
              onChangeQuery('');
              inputRef.current?.focus();
            }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={17} color={theme.colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Right controls: Match counter & Nav chevrons */}
      <View style={styles.rightControls}>
        {isQueryEntered && (
          <View style={styles.matchBadge}>
            <Text style={styles.matchBadgeText}>
              {hasMatches ? `${currentMatchIndex + 1}/${matchCount}` : '0/0'}
            </Text>
          </View>
        )}

        {/* Up chevron (previous/older match) */}
        <TouchableOpacity
          style={[styles.navButton, (!hasMatches || matchCount <= 1) && styles.navButtonDisabled]}
          onPress={onPrevMatch}
          disabled={!hasMatches || matchCount <= 1}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          activeOpacity={0.7}
          accessibilityLabel="Previous match"
        >
          <Ionicons
            name="chevron-up"
            size={20}
            color={hasMatches ? theme.colors.textPrimary : theme.colors.textMuted}
          />
        </TouchableOpacity>

        {/* Down chevron (next/newer match) */}
        <TouchableOpacity
          style={[styles.navButton, (!hasMatches || matchCount <= 1) && styles.navButtonDisabled]}
          onPress={onNextMatch}
          disabled={!hasMatches || matchCount <= 1}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          activeOpacity={0.7}
          accessibilityLabel="Next match"
        >
          <Ionicons
            name="chevron-down"
            size={20}
            color={hasMatches ? theme.colors.textPrimary : theme.colors.textMuted}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

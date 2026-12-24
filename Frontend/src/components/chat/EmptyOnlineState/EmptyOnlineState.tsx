import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '@/theme';

export interface EmptyOnlineStateProps {
  onFindFriends?: () => void;
  onViewAll?: () => void;
}

export const EmptyOnlineState: React.FC<EmptyOnlineStateProps> = ({
  onFindFriends,
  onViewAll,
}) => {
  const { theme } = useTheme();
  const isDark = theme.isDark;

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: isDark ? '#2A2F4F' : '#EEF0F8',
            borderColor: isDark ? '#3A4063' : '#E3E6F2',
          },
        ]}
      >
        <Ionicons
          name="people-outline"
          size={34}
          color={isDark ? '#A6ACC8' : '#646B8C'}
        />
        {/* Clean green status indicator dot */}
        <View style={styles.onlineDot} />
      </View>

      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
        No contacts online
      </Text>
      <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
        Friends will appear here when they are active.
      </Text>

      {onViewAll && (
        <TouchableOpacity
          style={[
            styles.viewAllButton,
            {
              backgroundColor: isDark ? '#2A2F4F' : '#EEF0F8',
              borderColor: isDark ? '#3A4063' : '#E3E6F2',
            },
          ]}
          onPress={onViewAll}
          activeOpacity={0.7}
        >
          <Text style={styles.viewAllButtonText}>View all chats</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 90,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#14B8A6',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 260,
    marginBottom: 20,
  },
  viewAllButton: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1,
  },
  viewAllButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#5465F0',
  },
});

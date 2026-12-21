import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Avatar } from '@/components/common';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import { useTheme } from '@/theme';
import { User } from '@/types/chat';
import { formatPreviewTime } from '@/utils/dateUtils';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface ConversationItemProps {
  user: User;
  onPress: (user: User) => void;
  filterMode?: 'all' | 'unread' | 'online';
}

const ConversationItemComponent: React.FC<ConversationItemProps> = ({
  user,
  onPress,
  filterMode = 'all',
}) => {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const hasUnread = (user.unreadCount ?? 0) > 0;

  const imageUri = useMemo(() => {
    if (user.profileImage) {
      return user.profileImage.startsWith('data:')
        ? user.profileImage
        : `data:image/jpeg;base64,${user.profileImage}`;
    }
    if (user.avatar) {
      return user.avatar;
    }
    return null;
  }, [user.profileImage, user.avatar]);

  const firstName = useMemo(() => {
    const parts = (user.name || '').trim().split(/\s+/);
    return parts[0] || 'friend';
  }, [user.name]);

  const handlePressIn = () => {
    scale.value = withSpring(0.98, { damping: 15, stiffness: 350 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 350 });
  };

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      style={[
        styles.container,
        { backgroundColor: theme.colors.surface },
        animStyle,
      ]}
      onPress={() => onPress(user)}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="button"
      accessibilityLabel={`Conversation with ${user.name}`}
    >
      {/* 52px Modern Avatar with Online Ring / Dot & Gradient Fallback */}
      <View style={styles.avatarWrapper}>
        <Avatar
          name={user.name}
          imageUri={imageUri}
          size={52}
          isOnline={user.isOnline}
          showOnlineDot={!user.isGroup}
          isGroup={user.isGroup}
        />
      </View>

      {/* Conversation Info */}
      <View style={styles.content}>
        <View style={styles.topRow}>
          <View style={styles.nameContainer}>
            <Text
              style={[
                styles.name,
                { color: theme.colors.textPrimary },
                hasUnread && styles.nameUnread,
              ]}
              numberOfLines={1}
            >
              {user.name}
            </Text>
            {user.isGroup && (
              <View
                style={[
                  styles.groupTag,
                  {
                    backgroundColor: theme.isDark ? 'rgba(37, 117, 230, 0.2)' : '#EFF6FF',
                    borderColor: theme.isDark ? '#2563EB' : '#DBEAFE',
                  },
                ]}
              >
                <Text style={styles.groupTagText}>Group</Text>
              </View>
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {(user.isMuted || chatMuteApi.isChatMutedLocally(user.mobileNumber || user.id || user.groupId)) && (
              <Ionicons
                name="notifications-off-outline"
                size={13}
                color={theme.isDark ? '#9CA3AF' : '#6B7280'}
              />
            )}
            {user.lastMessageTime ? (
              <Text
                style={[
                  styles.time,
                  { color: hasUnread ? '#2575E6' : theme.colors.textSecondary },
                  hasUnread && styles.timeUnread,
                ]}
              >
                {formatPreviewTime(user.lastMessageTime)}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.bottomRow}>
          <View style={styles.messageRow}>
            {user.lastMessage && !user.isTyping && (
              <Ionicons
                name="checkmark-done"
                size={16}
                color={hasUnread ? '#2575E6' : theme.colors.textSecondary}
                style={styles.statusIcon}
              />
            )}

            <Text
              style={[
                styles.lastMessage,
                { color: theme.colors.textSecondary },
                hasUnread && [styles.lastMessageUnread, { color: theme.colors.textPrimary }],
                user.isTyping && [styles.typingText, { color: '#2575E6' }],
                !user.lastMessage && !user.isTyping && styles.emptyPromptText,
              ]}
              numberOfLines={1}
            >
              {user.isTyping
                ? 'typing...'
                : user.lastMessage || `Say hi to ${firstName}`}
            </Text>
          </View>

          {/* Unread Pill Badge (Gradient) */}
          {hasUnread ? (
            <LinearGradient
              colors={['#2575E6', '#5B5BF0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.unreadBadge}
            >
              <Text style={styles.unreadText}>
                {user.unreadCount && user.unreadCount > 99 ? '99+' : user.unreadCount}
              </Text>
            </LinearGradient>
          ) : null}
        </View>
      </View>
    </AnimatedPressable>
  );
};

/**
 * Memoized: a row re-renders only when its conversation object (or handler/filter) changes.
 * useChat keeps unchanged conversation objects referentially stable, including mute state.
 */
export const ConversationItem = React.memo(ConversationItemComponent);
ConversationItem.displayName = 'ConversationItem';

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  avatarWrapper: {
    marginRight: 14,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  nameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  nameUnread: {
    fontWeight: '700',
  },
  groupTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    marginLeft: 6,
    borderWidth: 1,
  },
  groupTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#2575E6',
  },
  time: {
    fontSize: 12,
    fontWeight: '400',
  },
  timeUnread: {
    fontWeight: '600',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  statusIcon: {
    marginRight: 4,
  },
  lastMessage: {
    fontSize: 14,
    lineHeight: 18,
    flex: 1,
  },
  lastMessageUnread: {
    fontWeight: '600',
  },
  typingText: {
    fontWeight: '600',
    fontStyle: 'italic',
  },
  emptyPromptText: {
    fontStyle: 'italic',
    opacity: 0.8,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});

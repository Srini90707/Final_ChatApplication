import React, { useMemo } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemedStyles } from '@/theme';
import { User } from '@/types/chat';
import { formatPreviewTime } from '@/utils/dateUtils';
import { createStyles } from './ConversationItem.styles';

export interface ConversationItemProps {
  user: User;
  onPress: (user: User) => void;
}

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

export const ConversationItem: React.FC<ConversationItemProps> = ({ user, onPress }) => {
  const styles = useThemedStyles(createStyles);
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

  const initials = useMemo(() => getInitials(user.name), [user.name]);

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress(user)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Conversation with ${user.name}`}
    >
      {/* Avatar with optional online dot */}
      <View style={styles.avatarWrapper}>
        <View style={styles.avatar}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarInitials}>{initials}</Text>
          )}
        </View>
        {user.isOnline && <View style={styles.onlineBadge} />}
      </View>

      {/* Main Content */}
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text
            style={[styles.name, hasUnread && styles.nameUnread]}
            numberOfLines={1}
          >
            {user.name}
          </Text>

          {user.lastMessageTime ? (
            <Text style={[styles.time, hasUnread && styles.timeUnread]}>
              {formatPreviewTime(user.lastMessageTime)}
            </Text>
          ) : null}
        </View>

        <View style={styles.bottomRow}>
          <View style={styles.messageRow}>
            {/* Delivery/read checkmark if message exists and is not typing */}
            {user.lastMessage && !user.isTyping && (
              <Ionicons
                name="checkmark-done"
                size={16}
                color={hasUnread ? '#2675E8' : '#78869A'}
                style={styles.statusIcon}
              />
            )}

            <Text
              style={[
                styles.lastMessage,
                hasUnread && styles.lastMessageUnread,
                user.isTyping && styles.typingText,
              ]}
              numberOfLines={1}
            >
              {user.isTyping ? 'Typing...' : user.lastMessage || 'No messages yet'}
            </Text>
          </View>

          {hasUnread ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>
                {user.unreadCount && user.unreadCount > 99 ? '99+' : user.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.divider} />
    </TouchableOpacity>
  );
};

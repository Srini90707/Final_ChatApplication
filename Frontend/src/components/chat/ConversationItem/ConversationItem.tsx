import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Avatar } from '@/components/common';
import { chatMuteApi, muteTargetFor } from '@/services/chat/chatMuteApi';
import { useTheme } from '@/theme';
import { User } from '@/types/chat';
import { formatPreviewTime } from '@/utils/dateUtils';
import { toImageUri } from '@/utils/imageUri';
import { ImageViewerModal } from '../ImageViewerModal/ImageViewerModal';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface ConversationItemProps {
  user: User;
  onPress: (user: User) => void;
  /** First/last row of the list: rounds the top/bottom corners of the grouped card. */
  isFirst?: boolean;
  isLast?: boolean;
}

const ConversationItemComponent: React.FC<ConversationItemProps> = ({
  user,
  onPress,
  isFirst = false,
  isLast = false,
}) => {
  const { theme } = useTheme();
  const scale = useSharedValue(1);
  const [isPhotoVisible, setPhotoVisible] = useState(false);

  const hasUnread = (user.unreadCount ?? 0) > 0;

  const imageUri = useMemo(() => {
    if (user.profileImage) {
      return toImageUri(user.profileImage);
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
        {
          backgroundColor: theme.isDark ? '#171B2E' : '#FFFFFF',
          borderColor: theme.isDark ? '#272D46' : '#EEF0F8',
        },
        isFirst && styles.containerFirst,
        isLast && styles.containerLast,
        animStyle,
      ]}
      onPress={() => onPress(user)}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="button"
      accessibilityLabel={`Conversation with ${user.name}`}
    >
      {/* 52px Modern Avatar with Online Ring / Dot & Gradient Fallback */}
      {/* Tapping the photo opens it full size; tapping anywhere else opens the chat. */}
      <Pressable
        style={styles.avatarWrapper}
        onPress={imageUri ? () => setPhotoVisible(true) : () => onPress(user)}
        hitSlop={4}
        accessibilityRole={imageUri ? 'imagebutton' : undefined}
        accessibilityLabel={imageUri ? `View ${user.name}'s photo` : undefined}
      >
        <Avatar
          name={user.name}
          imageUri={imageUri}
          size={48}
          isOnline={user.isOnline}
          showOnlineDot={!user.isGroup}
          isGroup={user.isGroup}
        />
      </Pressable>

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
                    backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.2)' : '#EEF0FE',
                    borderColor: theme.isDark ? '#4F5FE6' : '#E2E6FC',
                  },
                ]}
              >
                <Text style={styles.groupTagText}>Group</Text>
              </View>
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {(user.isMuted ?? chatMuteApi.isChatMutedLocally(muteTargetFor(user))) && (
              <Ionicons
                name="notifications-off-outline"
                size={13}
                color={theme.isDark ? '#A6ACC8' : '#6B7280'}
              />
            )}
            {user.lastMessageTime ? (
              <Text
                style={[
                  styles.time,
                  { color: hasUnread ? '#5465F0' : theme.isDark ? '#7C83A6' : '#9AA0BD' },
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

            <Text
              style={[
                styles.lastMessage,
                { color: theme.colors.textSecondary },
                hasUnread && [styles.lastMessageUnread, { color: theme.colors.textPrimary }],
                user.isTyping && [styles.typingText, { color: '#5465F0' }],
                !user.lastMessage && !user.isTyping && styles.emptyPromptText,
              ]}
              numberOfLines={1}
            >
              {user.isTyping
                ? 'typing...'
                : user.lastMessage || `Say hi to ${firstName}`}
            </Text>
          </View>

          {/* Unread count badge */}
          {hasUnread ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>
                {user.unreadCount && user.unreadCount > 99 ? '99+' : user.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Inset divider between rows (starts after the avatar) */}
      {!isLast && (
        <View
          style={[
            styles.divider,
            { backgroundColor: theme.isDark ? '#272D46' : '#EEF0F8' },
          ]}
        />
      )}
      {isPhotoVisible && !!imageUri && (
        <ImageViewerModal
          visible
          imageUrl={imageUri}
          title={user.name}
          onClose={() => setPhotoVisible(false)}
        />
      )}
    </AnimatedPressable>
  );
};

/**
 * Memoized: a row re-renders only when its conversation object (or handler/filter) changes.
 * useChat keeps unchanged conversation objects referentially stable, including mute state.
 */
export const ConversationItem = React.memo(ConversationItemComponent);
ConversationItem.displayName = 'ConversationItem';

const AVATAR_SIZE = 48;
const ROW_PADDING_X = 14;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: ROW_PADDING_X,
    paddingVertical: 11,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  containerFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 13,
  },
  containerLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    paddingBottom: 13,
  },
  avatarWrapper: {
    marginRight: 12,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  nameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  name: {
    fontSize: 15.5,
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
    color: '#5465F0',
  },
  time: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  timeUnread: {
    fontWeight: '700',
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
  lastMessage: {
    fontSize: 13.5,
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
    backgroundColor: '#5465F0',
  },
  unreadText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  divider: {
    position: 'absolute',
    bottom: 0,
    right: ROW_PADDING_X,
    left: ROW_PADDING_X + AVATAR_SIZE + 12,
    height: StyleSheet.hairlineWidth,
  },
});

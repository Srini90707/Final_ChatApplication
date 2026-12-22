import React, { useEffect, useState } from 'react';
import {
  Alert,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, StatusIndicator } from '@/components/common';
import { useCall } from '@/context/CallContext';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import { useTheme, useThemedStyles } from '@/theme';
import { User } from '@/types/chat';
import { ChatActionsSheet } from '../ChatActionsSheet/ChatActionsSheet';
import { createStyles } from './ChatHeader.styles';

export interface ChatHeaderProps {
  user: User | null;
  targetUserId?: string;
  onClearChat?: () => void;
  onBlockUser?: () => void;
  isBlocked?: boolean;
  isBlockedByThem?: boolean;
  onUnblockUser?: () => void;
  onSearchInChat?: () => void;
  isMuted?: boolean;
  onMuteChange?: (isMuted: boolean) => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  user,
  targetUserId,
  onClearChat,
  onBlockUser,
  isBlocked = false,
  isBlockedByThem = false,
  onUnblockUser,
  onSearchInChat,
  isMuted: controlledIsMuted,
  onMuteChange,
}) => {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { startCall } = useCall();
  const { activeSession, openLiveTracking } = useMeetSafe();
  const [isActionsSheetVisible, setActionsSheetVisible] = useState(false);
  const [internalIsMuted, setInternalIsMuted] = useState(false);

  const isMuted = controlledIsMuted !== undefined ? controlledIsMuted : internalIsMuted;
  const handleMuteChange = (muted: boolean) => {
    setInternalIsMuted(muted);
    onMuteChange?.(muted);
  };

  const effectiveUserId = user?.mobileNumber || user?.id || targetUserId;
  const effectiveUserName = user?.name || effectiveUserId;

  useEffect(() => {
    if (!effectiveUserId) return;
    const localMuted = chatMuteApi.isChatMutedLocally(effectiveUserId);
    handleMuteChange(localMuted);
    chatMuteApi.getMuteStatus(effectiveUserId).then((res) => {
      handleMuteChange(res.isMuted);
    }).catch(() => {});
  }, [effectiveUserId]);

  const isMeetSafeActiveWithUser = Boolean(
    activeSession &&
      user?.id &&
      ((activeSession.userId || '').replace(/\D/g, '').slice(-10) ===
        user.id.replace(/\D/g, '').slice(-10) ||
        (activeSession.trustedFriendId || '').replace(/\D/g, '').slice(-10) ===
          user.id.replace(/\D/g, '').slice(-10))
  );

  const handleProfilePress = () => {
    if (!user) return;
    Alert.alert(
      user.name || 'Contact Info',
      `Status: ${user.isOnline ? 'Online' : 'Offline'}`
    );
  };

  // Contacts' photos arrive as base64 `profileImage` (the chat list uses the same field).
  const headerImageUri = user?.profileImage
    ? user.profileImage.startsWith('data:')
      ? user.profileImage
      : `data:image/jpeg;base64,${user.profileImage}`
    : user?.avatar || null;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.profileRow}
        onPress={handleProfilePress}
        activeOpacity={0.75}
      >
        <Avatar
          imageUri={headerImageUri}
          name={user?.name}
          size={40}
          isOnline={user?.isOnline}
        />

        <View style={styles.nameBlock}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail">
              {user?.name || 'Chat'}
            </Text>
            {isMuted && (
              <Ionicons
                name="notifications-off-outline"
                size={14}
                color={theme.isDark ? '#9CA3AF' : '#6B7280'}
                style={{ marginTop: 1 }}
              />
            )}
          </View>
          <View style={styles.statusRow}>
            {user?.isOnline && <View style={styles.onlineDot} />}
            <Text
              style={[
                styles.statusText,
                { color: user?.isOnline ? '#14B8A6' : theme.colors.textSecondary },
              ]}
            >
              {user?.isOnline ? 'Online' : 'Tap for contact info'}
            </Text>
            {isMeetSafeActiveWithUser && !isBlocked && (
              <TouchableOpacity
                style={styles.meetSafeActiveChip}
                onPress={openLiveTracking}
                activeOpacity={0.7}
              >
                <Ionicons name="shield-checkmark" size={10} color="#14B8A6" />
                <Text style={styles.meetSafeActiveChipText}>Meet Safe</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </TouchableOpacity>

      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={[styles.callButton, isBlocked && { opacity: 0.35 }]}
          disabled={isBlocked}
          onPress={() => {
            if (isBlocked) {
              Alert.alert(
                'Cannot Place Call',
                isBlockedByThem
                  ? 'This user has blocked you.'
                  : 'You blocked this contact. Unblock to place calls.'
              );
              return;
            }
            if (effectiveUserId) {
              startCall(effectiveUserId, effectiveUserName, 'VIDEO');
            }
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          accessibilityLabel="Video Call"
          accessibilityRole="button"
        >
          <Ionicons name="videocam" size={19} color={isBlocked ? '#9CA3AF' : '#5465F0'} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.callButton, isBlocked && { opacity: 0.35 }]}
          disabled={isBlocked}
          onPress={() => {
            if (isBlocked) {
              Alert.alert(
                'Cannot Place Call',
                isBlockedByThem
                  ? 'This user has blocked you.'
                  : 'You blocked this contact. Unblock to place calls.'
              );
              return;
            }
            if (effectiveUserId) {
              startCall(effectiveUserId, effectiveUserName, 'VOICE');
            }
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          accessibilityLabel="Voice Call"
          accessibilityRole="button"
        >
          <Ionicons name="call" size={17} color={isBlocked ? '#9CA3AF' : '#5465F0'} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.moreButton}
          onPress={() => setActionsSheetVisible(true)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          accessibilityLabel="Chat options"
          accessibilityRole="button"
        >
          <Ionicons name="ellipsis-vertical" size={20} color={theme.colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ChatActionsSheet
        visible={isActionsSheetVisible}
        onClose={() => setActionsSheetVisible(false)}
        user={user}
        onClearChat={onClearChat}
        onSearchInChat={onSearchInChat}
        onBlockUser={onBlockUser}
        isBlocked={isBlocked}
        isBlockedByThem={isBlockedByThem}
        onUnblockUser={onUnblockUser}
        isMuted={isMuted}
        onMuteChange={handleMuteChange}
        onViewContact={handleProfilePress}
      />
    </View>
  );
};

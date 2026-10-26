import React, { useState } from 'react';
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
import { useTheme, useThemedStyles } from '@/theme';
import { User } from '@/types/chat';
import { ChatActionsSheet } from '../ChatActionsSheet/ChatActionsSheet';
import { createStyles } from './ChatHeader.styles';

export interface ChatHeaderProps {
  user: User | null;
  onClearChat?: () => void;
  onBlockUser?: () => void;
  isBlocked?: boolean;
  onUnblockUser?: () => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  user,
  onClearChat,
  onBlockUser,
  isBlocked,
  onUnblockUser,
}) => {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { startCall } = useCall();
  const { activeSession, openLiveTracking } = useMeetSafe();
  const [isActionsSheetVisible, setActionsSheetVisible] = useState(false);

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
      `Number / ID: ${user.id || 'N/A'}\nStatus: ${user.isOnline ? 'Online' : 'Offline'}`
    );
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.back()}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.7}
        accessibilityLabel="Go back"
        accessibilityRole="button"
      >
        <Ionicons name="arrow-back" size={24} color={theme.colors.textPrimary} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.profileRow}
        onPress={handleProfilePress}
        activeOpacity={0.75}
      >
        <Avatar
          uri={user?.avatar}
          name={user?.name}
          size={38}
          isOnline={user?.isOnline}
          showStatus
        />

        <View style={styles.nameBlock}>
          <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail">
            {user?.name || 'Chat'}
          </Text>
          <View style={styles.statusRow}>
            <StatusIndicator isOnline={!!user?.isOnline} showText size={7} />
            {isMeetSafeActiveWithUser && (
              <TouchableOpacity
                style={styles.meetSafeActiveChip}
                onPress={openLiveTracking}
                activeOpacity={0.7}
              >
                <Ionicons name="shield-checkmark" size={10} color="#10B981" />
                <Text style={styles.meetSafeActiveChipText}>Meet Safe</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </TouchableOpacity>

      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={styles.callButton}
          onPress={() => {
            if (user?.id) {
              startCall(user.id, user.name, 'VIDEO');
            }
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          accessibilityLabel="Video Call"
          accessibilityRole="button"
        >
          <Ionicons name="videocam" size={21} color="#2575E6" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.callButton}
          onPress={() => {
            if (user?.id) {
              startCall(user.id, user.name, 'VOICE');
            }
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          accessibilityLabel="Voice Call"
          accessibilityRole="button"
        >
          <Ionicons name="call" size={19} color="#2575E6" />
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
        onBlockUser={onBlockUser}
        isBlocked={isBlocked}
        onUnblockUser={onUnblockUser}
      />
    </View>
  );
};

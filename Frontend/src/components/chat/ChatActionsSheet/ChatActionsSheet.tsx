import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { BottomSheet, BottomSheetOption } from '@/components/common';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { connectionApi } from '@/services/connection/connectionApi';
import { User } from '@/types/chat';

export interface ChatActionsSheetProps {
  visible: boolean;
  onClose: () => void;
  user: User | null;
  onClearChat?: () => void;
  onSearchInChat?: () => void;
  onBlockUser?: () => void;
  isBlocked?: boolean;
  onUnblockUser?: () => void;
}

export const ChatActionsSheet: React.FC<ChatActionsSheetProps> = ({
  visible,
  onClose,
  user,
  onClearChat,
  onSearchInChat,
  onBlockUser,
  isBlocked = false,
  onUnblockUser,
}) => {
  const router = useRouter();
  const { activeSession, openStartModal, openLiveTracking } = useMeetSafe();
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showConfirmBlock, setShowConfirmBlock] = useState(false);
  const [showConfirmUnblock, setShowConfirmUnblock] = useState(false);

  const isMeetSafeActiveWithUser = Boolean(
    activeSession &&
      user?.id &&
      ((activeSession.userId || '').replace(/\D/g, '').slice(-10) ===
        user.id.replace(/\D/g, '').slice(-10) ||
        (activeSession.trustedFriendId || '').replace(/\D/g, '').slice(-10) ===
          user.id.replace(/\D/g, '').slice(-10))
  );

  const handleMeetSafe = () => {
    onClose();
    if (!user?.id) return;
    if (isMeetSafeActiveWithUser) {
      openLiveTracking();
    } else {
      openStartModal({
        id: user.id,
        name: user.name || 'Friend',
        avatar: user.avatar,
      });
    }
  };

  const handleSearch = () => {
    onClose();
    if (onSearchInChat) {
      onSearchInChat();
    } else {
      Alert.alert('Search', 'Search feature in this conversation coming soon.');
    }
  };

  const handleMute = () => {
    onClose();
    Alert.alert(
      'Mute Notifications',
      `Notifications from ${user?.name || 'this contact'} have been muted.`
    );
  };

  const handleClear = () => {
    setShowConfirmClear(true);
  };

  const confirmClearExecution = () => {
    setShowConfirmClear(false);
    onClose();
    onClearChat?.();
  };

  const confirmBlockExecution = async () => {
    setShowConfirmBlock(false);
    onClose();
    const target = (user?.mobileNumber || user?.id || '').trim();
    if (!target) return;

    try {
      await connectionApi.blockUser(target);
      Alert.alert(
        'Blocked',
        `${user?.name || 'User'} has been blocked and will no longer be able to message you.`
      );
      if (onBlockUser) {
        onBlockUser();
      } else {
        router.back();
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to block user. Please check your connection and try again.';
      Alert.alert('Error', msg);
    }
  };

  const confirmUnblockExecution = async () => {
    setShowConfirmUnblock(false);
    onClose();
    const target = (user?.mobileNumber || user?.id || '').trim();
    if (!target) return;

    try {
      await connectionApi.unblockUser(target);
      Alert.alert(
        'Unblocked',
        `${user?.name || 'Contact'} has been unblocked.`
      );
      onUnblockUser?.();
    } catch (err: any) {
      const msg = err?.message || 'Unable to unblock contact. Please check your connection and try again.';
      Alert.alert('Error', msg);
    }
  };

  const options: BottomSheetOption[] = [
    {
      label: isMeetSafeActiveWithUser ? 'View Live Meet Safe' : 'Start Meet Safe session',
      icon: isMeetSafeActiveWithUser ? 'shield-checkmark' : 'shield-checkmark-outline',
      color: '#10B981',
      onPress: handleMeetSafe,
    },
    {
      label: 'Search in chat',
      icon: 'search-outline',
      color: '#3B82F6',
      onPress: handleSearch,
    },
    {
      label: 'Mute notifications',
      icon: 'notifications-off-outline',
      color: '#F59E0B',
      onPress: handleMute,
    },
    {
      label: 'Clear chat history',
      icon: 'trash-outline',
      destructive: true,
      onPress: handleClear,
    },
    isBlocked
      ? {
          label: 'Unblock',
          icon: 'lock-open-outline',
          color: '#10B981',
          onPress: () => setShowConfirmUnblock(true),
        }
      : {
          label: 'Block',
          icon: 'ban-outline',
          destructive: true,
          onPress: () => setShowConfirmBlock(true),
        },
  ];

  return (
    <>
      <BottomSheet
        visible={visible && !showConfirmClear && !showConfirmBlock && !showConfirmUnblock}
        onClose={onClose}
        title="Chat Options"
        options={options}
      />

      {/* Confirmation Bottom Sheet - Clear History */}
      <BottomSheet
        visible={showConfirmClear}
        onClose={() => setShowConfirmClear(false)}
        title="Clear Chat History?"
        subtitle="All messages in this conversation will be permanently removed from your device. This cannot be undone."
        options={[
          {
            label: 'Clear all messages',
            icon: 'trash-outline',
            destructive: true,
            onPress: confirmClearExecution,
          },
          {
            label: 'Cancel',
            onPress: () => setShowConfirmClear(false),
          },
        ]}
      />

      {/* Confirmation Bottom Sheet - Block User */}
      <BottomSheet
        visible={showConfirmBlock}
        onClose={() => setShowConfirmBlock(false)}
        title="Block Contact?"
        subtitle="Blocked contacts will no longer be able to send you messages or start calls with you. This conversation will be removed from your friends list."
        options={[
          {
            label: 'Block',
            icon: 'ban-outline',
            destructive: true,
            onPress: confirmBlockExecution,
          },
          {
            label: 'Cancel',
            onPress: () => setShowConfirmBlock(false),
          },
        ]}
      />

      {/* Confirmation Bottom Sheet - Unblock User */}
      <BottomSheet
        visible={showConfirmUnblock}
        onClose={() => setShowConfirmUnblock(false)}
        title="Unblock Contact?"
        subtitle="Unblocking will allow this contact to send you messages and start calls with you."
        options={[
          {
            label: 'Unblock',
            icon: 'lock-open-outline',
            color: '#10B981',
            onPress: confirmUnblockExecution,
          },
          {
            label: 'Cancel',
            onPress: () => setShowConfirmUnblock(false),
          },
        ]}
      />
    </>
  );
};

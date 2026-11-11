import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { BottomSheet, BottomSheetOption } from '@/components/common';
import { MuteDurationModal } from '@/components/chat/MuteDurationModal/MuteDurationModal';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { chatMuteApi, MuteDuration } from '@/services/chat/chatMuteApi';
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
  isBlockedByThem?: boolean;
  onUnblockUser?: () => void;
  isMuted?: boolean;
  onMuteChange?: (isMuted: boolean) => void;
}

export const ChatActionsSheet: React.FC<ChatActionsSheetProps> = ({
  visible,
  onClose,
  user,
  onClearChat,
  onSearchInChat,
  onBlockUser,
  isBlocked = false,
  isBlockedByThem = false,
  onUnblockUser,
  isMuted = false,
  onMuteChange,
}) => {
  const router = useRouter();
  const { activeSession, openStartModal, openLiveTracking } = useMeetSafe();
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showConfirmBlock, setShowConfirmBlock] = useState(false);
  const [showConfirmUnblock, setShowConfirmUnblock] = useState(false);
  const [showConfirmUnmute, setShowConfirmUnmute] = useState(false);
  const [showMuteDurationModal, setShowMuteDurationModal] = useState(false);

  const targetId = (user?.mobileNumber || user?.id || '').trim();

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

  const handleMutePress = () => {
    onClose();
    setShowMuteDurationModal(true);
  };

  const handleConfirmMute = async (duration: MuteDuration) => {
    setShowMuteDurationModal(false);
    if (!targetId) return;

    try {
      await chatMuteApi.muteChat(targetId, duration);
      onMuteChange?.(true);
      Alert.alert(
        'Muted',
        `Notifications from ${user?.name || 'this contact'} have been muted.`
      );
    } catch {
      Alert.alert('Error', 'Unable to mute notifications. Please check your connection.');
    }
  };

  const confirmUnmuteExecution = async () => {
    setShowConfirmUnmute(false);
    onClose();
    if (!targetId) return;

    try {
      await chatMuteApi.unmuteChat(targetId);
      onMuteChange?.(false);
      Alert.alert(
        'Unmuted',
        `Notifications from ${user?.name || 'this contact'} have been restored.`
      );
    } catch {
      Alert.alert('Error', 'Unable to unmute notifications. Please try again.');
    }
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
    if (!targetId) return;

    try {
      await connectionApi.blockUser(targetId);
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
    if (!targetId) return;

    try {
      await connectionApi.unblockUser(targetId);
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
    isMuted
      ? {
          label: 'Unmute notifications',
          icon: 'notifications-outline',
          color: '#10B981',
          onPress: () => setShowConfirmUnmute(true),
        }
      : {
          label: 'Mute notifications',
          icon: 'notifications-off-outline',
          color: '#F59E0B',
          onPress: handleMutePress,
        },
    {
      label: 'Clear chat history',
      icon: 'trash-outline',
      destructive: true,
      onPress: handleClear,
    },
    isBlockedByThem
      ? {
          label: 'Block',
          icon: 'ban-outline',
          destructive: true,
          onPress: () => setShowConfirmBlock(true),
        }
      : isBlocked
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
        visible={
          visible &&
          !showConfirmClear &&
          !showConfirmBlock &&
          !showConfirmUnblock &&
          !showConfirmUnmute
        }
        onClose={onClose}
        title="Chat Options"
        options={options}
      />

      {/* Mute Duration Selector Modal */}
      <MuteDurationModal
        visible={showMuteDurationModal}
        onClose={() => setShowMuteDurationModal(false)}
        onConfirm={handleConfirmMute}
        targetName={user?.name || 'this contact'}
      />

      {/* Confirmation Bottom Sheet - Unmute Notifications */}
      <BottomSheet
        visible={showConfirmUnmute}
        onClose={() => setShowConfirmUnmute(false)}
        title="Unmute Notifications?"
        subtitle={`Restore notification sounds and alerts for ${user?.name || 'this contact'}?`}
        options={[
          {
            label: 'Unmute',
            icon: 'notifications-outline',
            color: '#10B981',
            onPress: confirmUnmuteExecution,
          },
          {
            label: 'Cancel',
            onPress: () => setShowConfirmUnmute(false),
          },
        ]}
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
        subtitle="Blocked contacts will no longer be able to send you messages or start calls with you."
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

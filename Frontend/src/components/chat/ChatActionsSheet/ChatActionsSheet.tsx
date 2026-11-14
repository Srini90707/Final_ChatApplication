import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MuteDurationModal } from '@/components/chat/MuteDurationModal/MuteDurationModal';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { chatMuteApi, MuteDuration } from '@/services/chat/chatMuteApi';
import { connectionApi } from '@/services/connection/connectionApi';
import { useTheme } from '@/theme';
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
  onViewContact?: () => void;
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
  onViewContact,
}) => {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { activeSession, openStartModal, openLiveTracking } = useMeetSafe();
  const [showMuteDurationModal, setShowMuteDurationModal] = useState(false);

  const targetId = (user?.mobileNumber || user?.id || '').trim();
  const contactName = user?.name || 'this contact';

  const isMeetSafeActiveWithUser = Boolean(
    activeSession &&
      user?.id &&
      ((activeSession.userId || '').replace(/\D/g, '').slice(-10) ===
        user.id.replace(/\D/g, '').slice(-10) ||
        (activeSession.trustedFriendId || '').replace(/\D/g, '').slice(-10) ===
          user.id.replace(/\D/g, '').slice(-10))
  );

  // 1. View Contact
  const handleViewContact = () => {
    onClose();
    if (onViewContact) {
      onViewContact();
    } else {
      Alert.alert(
        contactName,
        `Status: ${user?.isOnline ? 'Online' : 'Offline'}\n${targetId ? `Number: ${targetId}` : ''}`
      );
    }
  };

  // 2. Search in Chat
  const handleSearch = () => {
    onClose();
    onSearchInChat?.();
  };

  // 3. Mute / Unmute
  const handleMuteToggle = async () => {
    onClose();
    if (isMuted) {
      // Unmute in 1 step
      if (!targetId) return;
      try {
        await chatMuteApi.unmuteChat(targetId);
        onMuteChange?.(false);
      } catch {
        Alert.alert('Error', 'Unable to unmute notifications.');
      }
    } else {
      setShowMuteDurationModal(true);
    }
  };

  const handleConfirmMute = async (duration: MuteDuration) => {
    setShowMuteDurationModal(false);
    if (!targetId) return;
    try {
      await chatMuteApi.muteChat(targetId, duration);
      onMuteChange?.(true);
    } catch {
      Alert.alert('Error', 'Unable to mute notifications.');
    }
  };

  // 4. Clear Chat (1 step confirmation matching WhatsApp)
  const handleClearChat = () => {
    onClose();
    Alert.alert(
      'Clear this chat?',
      'Messages will be permanently removed from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear chat',
          style: 'destructive',
          onPress: () => onClearChat?.(),
        },
      ]
    );
  };

  // 5. Block / Unblock (1 step completion without double prompting)
  const handleBlockToggle = () => {
    onClose();
    if (isBlocked) {
      // Unblock in 1 step directly
      if (!targetId) return;
      connectionApi
        .unblockUser(targetId)
        .then(() => onUnblockUser?.())
        .catch((err: any) => {
          Alert.alert('Error', err?.message || 'Unable to unblock contact.');
        });
    } else {
      // Block in 1 single step confirmation
      Alert.alert(
        `Block ${contactName}?`,
        'Blocked contacts will no longer be able to call or send you messages.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Block',
            style: 'destructive',
            onPress: async () => {
              if (!targetId) return;
              try {
                await connectionApi.blockUser(targetId);
                onBlockUser?.();
              } catch (err: any) {
                Alert.alert('Error', err?.message || 'Unable to block contact.');
              }
            },
          },
        ]
      );
    }
  };

  // 6. Meet Safe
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

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View
                style={[
                  styles.dropdownCard,
                  {
                    top: Math.max(insets.top, 0) + (Platform.OS === 'android' ? 8 : 12),
                    backgroundColor: theme.isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: theme.isDark ? '#334155' : 'rgba(0,0,0,0.06)',
                  },
                ]}
              >
                {/* 1. View Contact */}
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={handleViewContact}
                  activeOpacity={0.65}
                >
                  <Text style={[styles.menuItemText, { color: theme.colors.textPrimary }]}>
                    View contact
                  </Text>
                </TouchableOpacity>

                {/* 2. Search */}
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={handleSearch}
                  activeOpacity={0.65}
                >
                  <Text style={[styles.menuItemText, { color: theme.colors.textPrimary }]}>
                    Search
                  </Text>
                </TouchableOpacity>

                {/* 3. Mute / Unmute */}
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={handleMuteToggle}
                  activeOpacity={0.65}
                >
                  <Text style={[styles.menuItemText, { color: theme.colors.textPrimary }]}>
                    {isMuted ? 'Unmute notifications' : 'Mute notifications'}
                  </Text>
                </TouchableOpacity>

                {/* 4. Meet Safe */}
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={handleMeetSafe}
                  activeOpacity={0.65}
                >
                  <Text style={[styles.menuItemText, { color: theme.colors.textPrimary }]}>
                    {isMeetSafeActiveWithUser ? 'View Live Meet Safe' : 'Meet Safe session'}
                  </Text>
                </TouchableOpacity>

                <View
                  style={[
                    styles.menuDivider,
                    { backgroundColor: theme.isDark ? '#334155' : '#F1F5F9' },
                  ]}
                />

                {/* 5. Clear Chat */}
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={handleClearChat}
                  activeOpacity={0.65}
                >
                  <Text style={[styles.menuItemText, { color: theme.colors.textPrimary }]}>
                    Clear chat
                  </Text>
                </TouchableOpacity>

                {/* 6. Block / Unblock (1-step action) */}
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={handleBlockToggle}
                  activeOpacity={0.65}
                >
                  <Text
                    style={[
                      styles.menuItemText,
                      { color: isBlocked ? '#10B981' : '#EF4444' },
                    ]}
                  >
                    {isBlocked ? 'Unblock' : 'Block'}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Mute Duration Selector Modal */}
      <MuteDurationModal
        visible={showMuteDurationModal}
        onClose={() => setShowMuteDurationModal(false)}
        onConfirm={handleConfirmMute}
        targetName={contactName}
      />
    </>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.12)',
  },
  dropdownCard: {
    position: 'absolute',
    right: 8,
    minWidth: 205,
    borderRadius: 12,
    paddingVertical: 6,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 8,
  },
  menuItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  menuItemText: {
    fontSize: 15.5,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  menuDivider: {
    height: 1,
    marginVertical: 4,
    marginHorizontal: 12,
  },
});

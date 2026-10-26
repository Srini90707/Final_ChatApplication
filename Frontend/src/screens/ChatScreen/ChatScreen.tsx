import React, { useEffect, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Edge, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ChatHeader, MessageInput, MessageList } from '@/components/chat';
import { Loading } from '@/components/common';
import { MeetSafeActiveBanner } from '@/components/meetsafe';
import { connectionApi } from '@/services/connection/connectionApi';
import { setActiveChatId } from '@/services/notification/activeChatTracker';
import { useAuth } from '@/hooks/useAuth';
import { useMessages } from '@/hooks/useMessages';
import { useTheme, useThemedStyles } from '@/theme';
import { Message } from '@/types/chat';
import { createStyles } from './ChatScreen.styles';

interface ChatScreenProps {
  userId: string;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({ userId }) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { user: currentUser } = useAuth();
  const currentUserId = currentUser?.mobileNumber || currentUser?.id || 'user-me';

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);

  const checkBlockStatus = React.useCallback(async () => {
    if (!userId) return;
    try {
      const blocked = await connectionApi.getBlockedUsers();
      const targetPhone = userId.replace(/\D/g, '').slice(-10);
      const isBlockedTarget = blocked.some((b) => {
        const bPhone = (b.number || '').replace(/\D/g, '').slice(-10);
        return bPhone === targetPhone;
      });
      setIsBlocked(isBlockedTarget);
    } catch {
      // Non-blocking fallback
    }
  }, [userId]);

  useEffect(() => {
    checkBlockStatus();
  }, [checkBlockStatus]);

  useEffect(() => {
    setActiveChatId(userId);
    return () => {
      setActiveChatId(null);
    };
  }, [userId]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    try {
      const { requireOptionalNativeModule } = require('expo');
      const DevMenu =
        requireOptionalNativeModule('DevMenuPreferences') ||
        requireOptionalNativeModule('ExpoDevMenu') ||
        requireOptionalNativeModule('ExpoDevMenuInternal');
      DevMenu?.setPreferencesAsync?.({ showFloatingActionButton: false });
      DevMenu?.setShowFloatingActionButton?.(false);
    } catch {}
  }, []);

  const {
    partner,
    messages,
    loading,
    error,
    isPartnerTyping,
    sendMessage,
    sendMediaMessage,
    editMessage,
    deleteMessage,
    retryMessage,
    clearConversation,
    refreshMessages,
  } = useMessages(userId, currentUserId);

  const handleUpdateMessage = async (messageId: string, newText: string) => {
    try {
      await editMessage(messageId, newText);
      setEditingMessage(null);
    } catch {
      Alert.alert('Error', 'Failed to update message. Please try again.');
    }
  };

  const handleDeleteMessage = async (message: Message, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE') => {
    try {
      if (editingMessage?.id === message.id) {
        setEditingMessage(null);
      }
      await deleteMessage(message.id, deleteType);
    } catch {
      Alert.alert('Error', 'Failed to delete message. Please try again.');
    }
  };

  const handleUnblock = () => {
    const target = partner?.mobileNumber || partner?.id || userId;
    if (!target) return;
    Alert.alert(
      'Unblock Contact',
      `Are you sure you want to unblock ${partner?.name || 'this contact'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          style: 'default',
          onPress: async () => {
            try {
              await connectionApi.unblockUser(target);
              setIsBlocked(false);
              Alert.alert('Unblocked', `${partner?.name || 'Contact'} has been unblocked.`);
            } catch (err: any) {
              const msg = err?.message || 'Unable to unblock contact. Please try again.';
              Alert.alert('Error', msg);
            }
          },
        },
      ]
    );
  };

  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* 1-to-1 Chat Header */}
      <ChatHeader
        user={partner}
        onClearChat={clearConversation}
        isBlocked={isBlocked}
        onBlockUser={() => setIsBlocked(true)}
        onUnblockUser={() => setIsBlocked(false)}
      />

      {/* Active Safety Session Banner */}
      <MeetSafeActiveBanner chatUserId={userId} />

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        {loading ? (
          <Loading message="Loading conversation..." />
        ) : error ? (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle-outline" size={48} color={theme.colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={refreshMessages}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <MessageList
            messages={messages}
            currentUserId={currentUserId}
            chatPartner={partner}
            isTyping={isPartnerTyping}
            onQuickMessage={sendMessage}
            onRetryMessage={retryMessage}
            onEditMessage={(msg) => setEditingMessage(msg)}
            onDeleteMessage={handleDeleteMessage}
          />
        )}

        {/* Message Input Bar or Blocked Banner with safe inset padding */}
        <View style={{ paddingBottom: isKeyboardVisible ? 4 : Math.max(insets.bottom, 6) }}>
          {isBlocked ? (
            <View style={styles.blockedBanner}>
              <Ionicons name="ban-outline" size={18} color="#EF4444" />
              <Text style={styles.blockedBannerText}>You blocked this contact.</Text>
              <TouchableOpacity
                style={styles.unblockBannerButton}
                onPress={handleUnblock}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Unblock contact"
              >
                <Text style={styles.unblockBannerButtonText}>Unblock</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <MessageInput
              onSendMessage={sendMessage}
              onSendMediaMessage={sendMediaMessage}
              editingMessage={editingMessage}
              onUpdateMessage={handleUpdateMessage}
              onCancelEdit={() => setEditingMessage(null)}
              disabled={loading}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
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
import { ChatHeader, ChatSearchBar, MessageInput, MessageList, MessageListSkeleton } from '@/components/chat';
import { AtmosphericBackground } from '@/components/common';
import { MeetSafeActiveBanner } from '@/components/meetsafe';
import { connectionApi } from '@/services/connection/connectionApi';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import { websocketService } from '@/services/websocket/websocketService';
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
  // Start from the locally known mute state so the "muted" banner is laid out on the first frame
  // instead of popping in after an effect and pushing the conversation down.
  const [isChatMuted, setIsChatMuted] = useState(() => chatMuteApi.isChatMutedLocally(userId));
  const styles = useThemedStyles(createStyles);
  const { user: currentUser } = useAuth();
  const currentUserId = currentUser?.mobileNumber || currentUser?.id || 'user-me';

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [blockStatus, setBlockStatus] = useState<{
    blocked: boolean;
    blockedByMe: boolean;
    blockedByThem: boolean;
  }>({
    blocked: false,
    blockedByMe: false,
    blockedByThem: false,
  });

  // Search in chat state
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  const checkBlockStatus = React.useCallback(async () => {
    if (!userId) return;
    try {
      const res = await connectionApi.getBlockStatus(userId);
      setBlockStatus(res);
    } catch {
      // Non-blocking fallback
      try {
        const blocked = await connectionApi.getBlockedUsers();
        const targetPhone = userId.replace(/\D/g, '').slice(-10);
        const isBlockedTarget = blocked.some((b) => {
          const bPhone = (b.number || '').replace(/\D/g, '').slice(-10);
          return bPhone === targetPhone;
        });
        setBlockStatus({
          blocked: isBlockedTarget,
          blockedByMe: isBlockedTarget,
          blockedByThem: false,
        });
      } catch {}
    }
  }, [userId]);

  useEffect(() => {
    checkBlockStatus();
    const unsub = websocketService.subscribeToConnections(() => {
      checkBlockStatus();
    });
    return () => {
      unsub();
    };
  }, [checkBlockStatus]);

  useEffect(() => {
    setActiveChatId(userId);
    return () => {
      setActiveChatId(null);
    };
  }, [userId]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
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

  const matchingMessageIds = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    return messages
      .filter((m) => !m.isDeleted && m.text && m.text.toLowerCase().includes(q))
      .map((m) => m.id);
  }, [messages, searchQuery]);

  useEffect(() => {
    if (matchingMessageIds.length > 0) {
      setCurrentMatchIndex((prev) => {
        if (prev >= matchingMessageIds.length) return matchingMessageIds.length - 1;
        return prev;
      });
    } else {
      setCurrentMatchIndex(0);
    }
  }, [matchingMessageIds.length]);

  const activeHighlightId = matchingMessageIds[currentMatchIndex];

  const handleNextMatch = () => {
    if (matchingMessageIds.length <= 1) return;
    setCurrentMatchIndex((prev) => (prev + 1) % matchingMessageIds.length);
  };

  const handlePrevMatch = () => {
    if (matchingMessageIds.length <= 1) return;
    setCurrentMatchIndex((prev) =>
      prev - 1 < 0 ? matchingMessageIds.length - 1 : prev - 1
    );
  };

  const handleCloseSearch = () => {
    setIsSearchActive(false);
    setSearchQuery('');
    setCurrentMatchIndex(0);
  };

  const handleUpdateMessage = async (messageId: string, newText: string) => {
    try {
      await editMessage(messageId, newText);
      setEditingMessage(null);
    } catch {
      Alert.alert('Error', 'Failed to update message. Please try again.');
    }
  };

  // Stable handlers: passed to every message bubble, so they must not change identity per render.
  const handleStartEdit = React.useCallback((msg: Message) => setEditingMessage(msg), []);

  const handleDeleteMessage = React.useCallback(
    async (message: Message, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE') => {
      try {
        setEditingMessage((current) => (current?.id === message.id ? null : current));
        await deleteMessage(message.id, deleteType);
      } catch {
        Alert.alert('Error', 'Failed to delete message. Please try again.');
      }
    },
    [deleteMessage]
  );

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
              setBlockStatus({ blocked: false, blockedByMe: false, blockedByThem: false });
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
      {/* Diffuse Watercolor Ambient Background */}
      <AtmosphericBackground />

      {/* 1-to-1 Chat Header or Search Bar */}
      {isSearchActive ? (
        <ChatSearchBar
          query={searchQuery}
          onChangeQuery={setSearchQuery}
          onClose={handleCloseSearch}
          matchCount={matchingMessageIds.length}
          currentMatchIndex={currentMatchIndex}
          onNextMatch={handleNextMatch}
          onPrevMatch={handlePrevMatch}
        />
      ) : (
        <ChatHeader
          user={partner}
          targetUserId={userId}
          onClearChat={clearConversation}
          onSearchInChat={() => setIsSearchActive(true)}
          isBlocked={blockStatus.blocked}
          isBlockedByThem={blockStatus.blockedByThem}
          onBlockUser={() => setBlockStatus({ blocked: true, blockedByMe: true, blockedByThem: false })}
          onUnblockUser={() => setBlockStatus({ blocked: false, blockedByMe: false, blockedByThem: false })}
          isMuted={isChatMuted}
          onMuteChange={setIsChatMuted}
        />
      )}

      {/* Muted Notifications Banner */}
      {isChatMuted && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingVertical: 8,
            backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.14)' : '#FEF3C7',
            borderBottomWidth: 1,
            borderBottomColor: theme.isDark ? 'rgba(245, 158, 11, 0.25)' : '#FDE68A',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons
              name="notifications-off"
              size={15}
              color={theme.isDark ? '#FBBF24' : '#B45309'}
            />
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '500',
                color: theme.isDark ? '#FDE68A' : '#92400E',
              }}
            >
              Notifications are muted for this chat
            </Text>
          </View>
          <TouchableOpacity
            onPress={async () => {
              const targetId = partner?.mobileNumber || partner?.id || userId;
              if (!targetId) return;
              try {
                await chatMuteApi.unmuteChat(targetId);
                setIsChatMuted(false);
              } catch {
                // Keep current state if unmute fails
              }
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                color: theme.isDark ? '#FBBF24' : '#B45309',
              }}
            >
              Unmute
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Active Safety Session Banner */}
      {!blockStatus.blocked && <MeetSafeActiveBanner chatUserId={userId} />}

      <KeyboardAvoidingView
        style={styles.container}
        // 'padding' on both platforms (Expo guidance). With Android edge-to-edge the window no longer
        // resizes, and 'height' shrank and re-laid out the whole message list on every keyboard
        // show/hide, which made the chat jump and flash.
        behavior="padding"
      >
        {loading ? (
          <MessageListSkeleton />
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
            onEditMessage={handleStartEdit}
            onDeleteMessage={handleDeleteMessage}
            searchQuery={isSearchActive ? searchQuery : undefined}
            activeHighlightId={isSearchActive ? activeHighlightId : undefined}
          />
        )}

        {/* Message Input Bar or Blocked Banner with safe inset padding */}
        <View style={{ paddingBottom: isKeyboardVisible ? 4 : Math.max(insets.bottom, 6) }}>
          {blockStatus.blockedByThem ? (
            <View style={styles.blockedBanner}>
              <Ionicons name="ban-outline" size={18} color="#EF4444" />
              <Text style={styles.blockedBannerText}>This user has blocked you.</Text>
            </View>
          ) : (blockStatus.blockedByMe || blockStatus.blocked) ? (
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

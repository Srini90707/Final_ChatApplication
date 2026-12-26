import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import Ionicons from '@expo/vector-icons/Ionicons';
import { ChatHeader, ChatSearchBar, MessageInput, MessageList, MessageListSkeleton } from '@/components/chat';
import { AtmosphericBackground, ConfirmDialog } from '@/components/common';
import { MeetSafeActiveBanner } from '@/components/meetsafe';
import { connectionApi } from '@/services/connection/connectionApi';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import { websocketService } from '@/services/websocket/websocketService';
import { setActiveChatId } from '@/services/notification/activeChatTracker';
import { useAuth } from '@/hooks/useAuth';
import { useCallActions } from '@/context/CallContext';
import { isCallLogMessage } from '@/utils/callLog';
import { useMessages } from '@/hooks/useMessages';
import { useTypingSender } from '@/hooks/useTypingSender';
import { useTheme, useThemedStyles } from '@/theme';
import { Message } from '@/types/chat';
import { BlockStatusDto } from '@/types/connection';
import { normalizePhone } from '@/utils/messageReconcile';
import { toReplyRef } from '@/utils/replyUtils';
import { createStyles } from './ChatScreen.styles';

interface ChatScreenProps {
  userId: string;
}

const NOT_BLOCKED: BlockStatusDto = { blocked: false, blockedByMe: false, blockedByThem: false };

/**
 * Last known block state per contact (this app session). A re-opened chat renders the correct
 * input / "blocked" banner on its first frame instead of waiting for the status request.
 */
const lastKnownBlockStatus = new Map<string, BlockStatusDto>();

export const ChatScreen: React.FC<ChatScreenProps> = ({ userId }) => {
  const { theme } = useTheme();
  // Start from the locally known mute state so the "muted" banner is laid out on the first frame
  // instead of popping in after an effect and pushing the conversation down.
  const [isChatMuted, setIsChatMuted] = useState(() => chatMuteApi.isChatMutedLocally(userId));
  // Follow later changes too: the persisted mute list finishing loading, a sync, a mute made
  // elsewhere, or a timed mute (8 hours / 1 week) ending while this chat is open.
  useEffect(
    () => chatMuteApi.subscribe(() => setIsChatMuted(chatMuteApi.isChatMutedLocally(userId))),
    [userId]
  );
  const styles = useThemedStyles(createStyles);
  const { user: currentUser } = useAuth();
  const currentUserId = currentUser?.mobileNumber || currentUser?.id || 'user-me';

  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  // Keyed by both users so another account on this device never sees this account's state.
  const contactKey = `${normalizePhone(currentUserId) || currentUserId}|${normalizePhone(userId) || userId}`;
  const [blockStatus, setBlockStatusState] = useState<BlockStatusDto>(
    () => lastKnownBlockStatus.get(contactKey) ?? NOT_BLOCKED
  );
  // Typing indicator to the partner (throttled); never while either side has blocked the other.
  const typingSender = useTypingSender(userId, !blockStatus.blocked && !blockStatus.blockedByThem && !blockStatus.blockedByMe);
  /**
   * Incremented by every block-state change and every status request. A status response is only
   * applied if nothing happened after its request started, so a slow or pre-commit read can never
   * undo a block/unblock the user just made (that race made the state flip back).
   */
  const blockStateSeqRef = useRef(0);

  const applyBlockStatus = React.useCallback(
    (next: BlockStatusDto) => {
      lastKnownBlockStatus.set(contactKey, next);
      setBlockStatusState((prev) =>
        prev.blocked === next.blocked &&
        prev.blockedByMe === next.blockedByMe &&
        prev.blockedByThem === next.blockedByThem
          ? prev
          : next
      );
    },
    [contactKey]
  );

  /** Authoritative change (user action or server event): supersedes in-flight status requests. */
  const setBlockStatus = React.useCallback(
    (next: BlockStatusDto) => {
      blockStateSeqRef.current += 1;
      applyBlockStatus(next);
    },
    [applyBlockStatus]
  );

  // Search in chat state
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  const checkBlockStatus = React.useCallback(async () => {
    if (!userId) return;
    const seq = ++blockStateSeqRef.current;
    try {
      const res = await connectionApi.getBlockStatus(userId);
      if (seq === blockStateSeqRef.current) applyBlockStatus(res);
    } catch {
      // Non-blocking fallback
      try {
        const blocked = await connectionApi.getBlockedUsers();
        if (seq !== blockStateSeqRef.current) return;
        const targetPhone = normalizePhone(userId);
        const isBlockedTarget = blocked.some((b) => normalizePhone(b.number) === targetPhone);
        applyBlockStatus({
          blocked: isBlockedTarget,
          blockedByMe: isBlockedTarget,
          blockedByThem: false,
        });
      } catch {}
    }
  }, [userId, applyBlockStatus]);

  useEffect(() => {
    checkBlockStatus();
    const me = normalizePhone(currentUserId);
    const partner = normalizePhone(userId);
    const unsub = websocketService.subscribeToConnections((event) => {
      const sender = normalizePhone(event.senderId);
      const receiver = normalizePhone(event.receiverId);
      if (!me || !partner || !sender || !receiver) {
        checkBlockStatus(); // cannot tell who the event is about: ask the server
        return;
      }
      const isThisChat = (sender === me && receiver === partner) || (sender === partner && receiver === me);
      if (!isThisChat) return; // events about other contacts do not affect this chat

      // The event is sent after the server committed the change, so apply it directly instead
      // of a follow-up request.
      if (event.status === 'BLOCKED') {
        const byMe = sender === me;
        setBlockStatus({ blocked: true, blockedByMe: byMe, blockedByThem: !byMe });
      } else if (event.status === 'ACCEPTED') {
        setBlockStatus(NOT_BLOCKED);
      } else {
        checkBlockStatus();
      }
    });
    return () => {
      unsub();
    };
  }, [checkBlockStatus, setBlockStatus, currentUserId, userId]);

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
    reactToMessage,
    retryMessage,
    clearConversation,
    refreshMessages,
  } = useMessages(userId, currentUserId);

  const handleBlockedLocally = React.useCallback(
    () => setBlockStatus({ blocked: true, blockedByMe: true, blockedByThem: false }),
    [setBlockStatus]
  );
  const handleUnblockedLocally = React.useCallback(() => setBlockStatus(NOT_BLOCKED), [setBlockStatus]);

  const handleClearChat = React.useCallback(async () => {
    try {
      await clearConversation();
    } catch {
      Alert.alert('Clear chat failed', 'Could not clear this chat. Please check your connection and try again.');
    }
  }, [clearConversation]);

  const matchingMessageIds = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    return messages
      // Call entries hold call data, not words the user wrote.
      .filter((m) => !m.isDeleted && !isCallLogMessage(m) && m.text && m.text.toLowerCase().includes(q))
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
  const handleStartEdit = React.useCallback((msg: Message) => {
    setReplyingTo(null);
    setEditingMessage(msg);
  }, []);
  const handleReply = React.useCallback((msg: Message) => {
    setEditingMessage(null);
    setReplyingTo(msg);
  }, []);

  // The next message sent (text or attachment) answers the one being replied to.
  const replyRef = useMemo(() => (replyingTo ? toReplyRef(replyingTo) : undefined), [replyingTo]);
  const replyingToBanner = useMemo(() => {
    if (!replyRef) return null;
    const fromMe =
      replyRef.senderId === currentUserId ||
      (normalizePhone(replyRef.senderId).length > 0 &&
        normalizePhone(replyRef.senderId) === normalizePhone(currentUserId));
    return { ref: replyRef, name: fromMe ? 'yourself' : partner?.name || 'them' };
  }, [replyRef, currentUserId, partner?.name]);
  const handleSendText = React.useCallback(
    (text: string) => {
      setReplyingTo(null);
      return sendMessage(text, replyRef);
    },
    [sendMessage, replyRef]
  );
  const handleSendMedia = React.useCallback(
    (params: Parameters<typeof sendMediaMessage>[0]) => {
      setReplyingTo(null);
      return sendMediaMessage({ ...params, replyTo: replyRef });
    },
    [sendMediaMessage, replyRef]
  );

  const handleDeleteMessage = React.useCallback(
    async (message: Message, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE') => {
      try {
        setEditingMessage((current) => (current?.id === message.id ? null : current));
        setReplyingTo((current) => (current?.id === message.id ? null : current));
        await deleteMessage(message.id, deleteType);
      } catch {
        Alert.alert('Error', 'Failed to delete message. Please try again.');
      }
    },
    [deleteMessage]
  );

  const [showUnblockConfirm, setShowUnblockConfirm] = useState(false);

  const handleReactMessage = React.useCallback(
    (message: Message, emoji: string) => {
      reactToMessage(message.id, emoji).catch(() => {
        Alert.alert('Reaction failed', 'Could not add your reaction. Please check your connection and try again.');
      });
    },
    [reactToMessage]
  );

  // Tapping a call entry calls back with the same type, like the header buttons.
  const { startCall } = useCallActions();
  const isCallBlocked = blockStatus.blocked || blockStatus.blockedByMe || blockStatus.blockedByThem;
  const callTargetId = partner?.mobileNumber || partner?.id || userId;
  const callTargetName = partner?.name || callTargetId;
  const handleCallBack = React.useCallback(
    (isVideo: boolean) => {
      if (!callTargetId) return;
      startCall(callTargetId, callTargetName, isVideo ? 'VIDEO' : 'VOICE');
    },
    [startCall, callTargetId, callTargetName]
  );

  const handleUnblock = () => {
    const target = partner?.mobileNumber || partner?.id || userId;
    if (!target) return;
    setShowUnblockConfirm(true);
  };

  const confirmUnblock = () => {
    setShowUnblockConfirm(false);
    const target = partner?.mobileNumber || partner?.id || userId;
    if (!target) return;
    // Optimistic: the chat is usable immediately; restored if the server refuses.
    const previous = blockStatus;
    setBlockStatus(NOT_BLOCKED);
    connectionApi.unblockUser(target).catch((err: any) => {
      setBlockStatus(previous);
      Alert.alert('Error', err?.message || 'Unable to unblock contact. Please try again.');
    });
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
          onClearChat={handleClearChat}
          onSearchInChat={() => setIsSearchActive(true)}
          isBlocked={blockStatus.blocked}
          isBlockedByThem={blockStatus.blockedByThem}
          onBlockUser={handleBlockedLocally}
          onUnblockUser={handleUnblockedLocally}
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
              // Optimistic: the banner goes at once; chatMuteApi re-mutes if the server refuses.
              setIsChatMuted(false);
              try {
                await chatMuteApi.unmuteChat(targetId);
              } catch {
                setIsChatMuted(chatMuteApi.isChatMutedLocally(targetId));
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
            onReactMessage={handleReactMessage}
            onReplyMessage={isCallBlocked ? undefined : handleReply}
            onCallBack={isCallBlocked ? undefined : handleCallBack}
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
              onTextChange={typingSender.onTextChange}
              onSendMessage={handleSendText}
              onSendMediaMessage={handleSendMedia}
              replyingTo={replyingToBanner}
              onCancelReply={() => setReplyingTo(null)}
              editingMessage={editingMessage}
              onUpdateMessage={handleUpdateMessage}
              onCancelEdit={() => setEditingMessage(null)}
              disabled={loading}
            />
          )}
        </View>
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={showUnblockConfirm}
        icon="lock-open-outline"
        title={`Unblock ${partner?.name || 'contact'}?`}
        message="They'll be able to message and call you again."
        confirmText="Unblock"
        onConfirm={confirmUnblock}
        onCancel={() => setShowUnblockConfirm(false)}
      />
    </SafeAreaView>
  );
};

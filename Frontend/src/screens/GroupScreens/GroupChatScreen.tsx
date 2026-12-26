import { packMediaText, withDecryptedText } from '@/services/media/mediaEnvelope';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image as ExpoImage } from 'expo-image';
import { DeleteMessageModal, MessageInput, MuteDurationModal, SendMediaParams } from '@/components/chat';
import { AtmosphericBackground } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { chatApi } from '@/services/chat/chatApi';
import { chatMuteApi, MuteDuration } from '@/services/chat/chatMuteApi';
import { groupApi } from '@/services/group/groupApi';
import { mediaService } from '@/services/media/mediaService';
import { websocketService } from '@/services/websocket/websocketService';
import { useTheme, useThemedStyles } from '@/theme';
import { Message } from '@/types/chat';
import { GroupDto } from '@/types/group';
import { cryptoService } from '@/services/crypto/cryptoService';
import { groupCrypto } from '@/services/crypto/groupCrypto';
import { ApiError } from '@/services/api/apiError';
import { setActiveChatId } from '@/services/notification/activeChatTracker';
import { CACHE_KEYS, cacheStore } from '@/services/storage/cacheStore';
import { formatMessageTime, toEpochMs } from '@/utils/dateUtils';
import { getMessageKey } from '@/utils/messageUtils';
import { haptics } from '@/utils/haptics';
import { dedupeMessages, reconcileServerMessages } from '@/utils/messageReconcile';
import { notifyConversationCleared } from '@/services/chat/conversationEvents';
import { MessageListSkeleton } from '@/components/chat/MessageListSkeleton/MessageListSkeleton';
import { SelectGroupMembersScreen } from './SelectGroupMembersScreen';
import { createStyles } from './GroupChatScreen.styles';
import { toImageUri } from '@/utils/imageUri';

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

/** Number of most recent group messages kept on the device for instant re-open. */
const GROUP_MESSAGE_CACHE_LIMIT = 50;
const last10 = (value?: string) => (value || '').replace(/\D/g, '').slice(-10);

interface GroupMessageRowProps {
  item: Message;
  isOutgoing: boolean;
  senderName: string;
  styles: ReturnType<typeof createStyles>;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
}

/**
 * One group message bubble. Memoized: with stable keys a row only re-renders when its own message
 * changes, instead of every row re-rendering on each new message, status change or keystroke.
 */
const GroupMessageRow = React.memo(function GroupMessageRow({
  item,
  isOutgoing,
  senderName,
  styles,
  onEdit,
  onDelete,
}: GroupMessageRowProps) {
  const { theme } = useTheme();
  const isDeleted = !!item.isDeleted || item.status === 'deleted';

  const handleLongPress = () => {
    if (isDeleted || item.status === 'sending' || item.status === 'failed') return;
    haptics.medium();

    if (isOutgoing && !!item.text) {
      Alert.alert(
        'Message Options',
        item.text.length > 50 ? `${item.text.slice(0, 50)}...` : item.text,
        [
          { text: 'Edit', onPress: () => onEdit(item) },
          { text: 'Delete', style: 'destructive', onPress: () => onDelete(item) },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } else {
      onDelete(item);
    }
  };

  const bubbleInner = (
    <>
      {!isOutgoing && !isDeleted && (
        <Text style={styles.senderName} numberOfLines={1}>
          {senderName}
        </Text>
      )}
      {isDeleted ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4 }}>
          <Ionicons
            name="ban-outline"
            size={15}
            color={isOutgoing ? 'rgba(255, 255, 255, 0.75)' : '#646B8C'}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.messageText,
              { fontStyle: 'italic', opacity: 0.75 },
              isOutgoing ? styles.messageTextOutgoing : styles.messageTextIncoming,
            ]}
          >
            This message was deleted
          </Text>
        </View>
      ) : (
        <Text
          style={[
            styles.messageText,
            isOutgoing ? styles.messageTextOutgoing : styles.messageTextIncoming,
          ]}
        >
          {item.text}
        </Text>
      )}
      <View style={styles.timestampRow}>
        {item.isEdited && !isDeleted && (
          <Text
            style={[
              styles.timestamp,
              { fontStyle: 'italic', marginRight: 4, opacity: 0.8 },
              isOutgoing ? styles.timestampOutgoing : styles.timestampIncoming,
            ]}
          >
            edited •
          </Text>
        )}
        <Text
          style={[
            styles.timestamp,
            isOutgoing ? styles.timestampOutgoing : styles.timestampIncoming,
          ]}
        >
          {/* Server timestamps are UTC without a suffix: parse them as UTC, like 1:1 chats. */}
          {formatMessageTime(item.timestamp)}
        </Text>
      </View>
    </>
  );

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onLongPress={handleLongPress}
      delayLongPress={300}
      style={[styles.messageRow, isOutgoing ? styles.messageRowOutgoing : styles.messageRowIncoming]}
    >
      {isOutgoing ? (
        <LinearGradient
          colors={theme.colors.sentBubbleGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.bubble, styles.bubbleOutgoing]}
        >
          {bubbleInner}
        </LinearGradient>
      ) : (
        <View style={[styles.bubble, styles.bubbleIncoming]}>{bubbleInner}</View>
      )}
    </TouchableOpacity>
  );
});

export interface GroupChatScreenProps {
  groupId: string;
}

export const GroupChatScreen: React.FC<GroupChatScreenProps> = ({ groupId }) => {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const { user: currentUser } = useAuth();
  const currentUserId = currentUser?.mobileNumber || currentUser?.id || '';

  const messagesCacheKey = CACHE_KEYS.messages(`group-${groupId}`);
  const groupCacheKey = CACHE_KEYS.groupDetails(groupId);

  // Render the last known group and messages on the first frame; the server refresh merges in.
  const [group, setGroup] = useState<GroupDto | null>(
    () => cacheStore.peek<GroupDto>(groupCacheKey) ?? null
  );
  const [messages, setMessages] = useState<Message[]>(() => {
    const cached = cacheStore.peek<Message[]>(messagesCacheKey);
    return Array.isArray(cached) ? cached : [];
  });
  const [loading, setLoading] = useState(() => {
    const cached = cacheStore.peek<Message[]>(messagesCacheKey);
    return !(Array.isArray(cached) && cached.length > 0);
  });
  const hasServerDataRef = useRef(false);
  /** Bumped by "Clear chat": history responses that predate the clear are discarded. */
  const historyGenerationRef = useRef(0);
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showAddMembersModal, setShowAddMembersModal] = useState(false);
  const [showGroupMenu, setShowGroupMenu] = useState(false);
  const [showMuteModal, setShowMuteModal] = useState(false);
  // Group mutes are stored under the group id: the id the server checks before sending a group
  // push, and the chatId of group pushes.
  const [isGroupMuted, setIsGroupMuted] = useState(() => chatMuteApi.isChatMutedLocally(groupId));
  useEffect(() => {
    const refresh = () => setIsGroupMuted(chatMuteApi.isChatMutedLocally(groupId));
    const unsubscribe = chatMuteApi.subscribe(refresh);
    chatMuteApi.ready().then(refresh).catch(() => {});
    chatMuteApi.getMuteStatus(groupId).then((res) => setIsGroupMuted(res.isMuted)).catch(() => {});
    return unsubscribe;
  }, [groupId]);

  const handleConfirmMute = async (duration: MuteDuration) => {
    setShowMuteModal(false);
    // Optimistic: shown as muted at once; chatMuteApi restores the state if the server refuses.
    setIsGroupMuted(true);
    try {
      await chatMuteApi.muteChat(groupId, duration);
    } catch {
      setIsGroupMuted(chatMuteApi.isChatMutedLocally(groupId));
      Alert.alert('Error', 'Unable to mute notifications. Please check your connection and try again.');
    }
  };

  const handleUnmute = async () => {
    setIsGroupMuted(false);
    try {
      await chatMuteApi.unmuteChat(groupId);
    } catch {
      setIsGroupMuted(chatMuteApi.isChatMutedLocally(groupId));
      Alert.alert('Error', 'Unable to unmute notifications. Please check your connection and try again.');
    }
  };
  const [deleteTargetMessage, setDeleteTargetMessage] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const insets = useSafeAreaInsets();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);


  const flatListRef = useRef<FlatList<Message>>(null);

  // Inverted list: offset 0 is the newest message (bottom of the screen).
  const scrollToLatest = useCallback((animated: boolean) => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated });
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setIsKeyboardVisible(true);
      setTimeout(() => scrollToLatest(true), 50);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToLatest]);

  // 1. Fetch group details and messages. Details and messages load independently so one slow
  //    request does not hold back the other, and cached content stays on screen meanwhile.
  const loadGroupData = useCallback(async () => {
    const detailsTask = groupApi
      .getGroupById(groupId)
      .then((groupDetails) => {
        if (groupDetails) {
          setGroup(groupDetails);
          cacheStore.set(groupCacheKey, groupDetails);
        }
      })
      .catch((err) => console.warn('[GroupChatScreen] Error loading group:', err));

    const generation = historyGenerationRef.current;
    try {
      const messagePage = await groupApi.getGroupMessages(groupId, 0, 50);
      if (generation !== historyGenerationRef.current) return; // snapshot predates "Clear chat"
      const serverMessages = (messagePage?.content || []).slice().reverse();
      hasServerDataRef.current = true;
      setMessages((prev) => reconcileServerMessages(prev, serverMessages));
    } catch (err: any) {
      console.warn('[GroupChatScreen] Error loading messages:', err);
    } finally {
      setLoading(false);
    }
    await detailsTask;
  }, [groupId, groupCacheKey]);

  useEffect(() => {
    // Disk cache (when not already in memory) shows instantly; it never overrides server data.
    let active = true;
    if (cacheStore.peek<Message[]>(messagesCacheKey) === undefined) {
      cacheStore
        .get<Message[]>(messagesCacheKey)
        .then((cached) => {
          if (!active || hasServerDataRef.current || !Array.isArray(cached) || cached.length === 0) return;
          setMessages((prev) => (prev.length === 0 ? cached : prev));
          setLoading(false);
        })
        .catch(() => {});
    }
    if (cacheStore.peek<GroupDto>(groupCacheKey) === undefined) {
      cacheStore
        .get<GroupDto>(groupCacheKey)
        .then((cached) => {
          if (active && cached) setGroup((prev) => prev ?? cached);
        })
        .catch(() => {});
    }
    loadGroupData();
    return () => {
      active = false;
    };
  }, [loadGroupData, messagesCacheKey, groupCacheKey]);

  // Persist the latest confirmed messages for instant re-open (debounced inside cacheStore).
  useEffect(() => {
    if (!hasServerDataRef.current) return;
    cacheStore.set(
      messagesCacheKey,
      messages
        .filter((m) => m.status !== 'sending' && m.status !== 'failed')
        .slice(-GROUP_MESSAGE_CACHE_LIMIT)
    );
  }, [messages, messagesCacheKey]);

  useEffect(() => {
    setActiveChatId(groupId);
    return () => {
      setActiveChatId(null);
    };
  }, [groupId]);

  // Load this group's end-to-end keys (and create a new one if the members changed) while the
  // chat opens, so the first message is sent without waiting for it.
  useEffect(() => {
    if (groupId) void groupCrypto.prepare(groupId);
  }, [groupId]);

  // 2. Real-time message subscriptions: /topic/group.{groupId} and general queue
  useEffect(() => {
    // Ensure WebSocket is connected for active user
    if (currentUserId) {
      websocketService.connect(currentUserId);
    }

    let active = true;
    const appendMessage = (incoming: Message) => {
      if (incoming.groupId !== groupId) return;
      if (cryptoService.isEncrypted(incoming.text)) {
        // Normally already decrypted by the socket layer; otherwise decrypt (cached) first.
        void groupCrypto.decrypt(incoming.text || '', groupId).then((clearText) => {
          if (active) applyIncoming(withDecryptedText(incoming, clearText));
        });
        return;
      }
      applyIncoming(withDecryptedText(incoming, incoming.text));
    };

    const applyIncoming = (normalizedIncoming: Message) => {

      const incomingSenderDigits = last10(normalizedIncoming.senderId);
      const incomingMs = toEpochMs(normalizedIncoming.timestamp);

      setMessages((prev) => {
        // Dedup by message id or identical sender/text within a 5-second window
        const exists = prev.some((m) => {
          if (m.id === normalizedIncoming.id) return true;
          const sameSender = last10(m.senderId) === incomingSenderDigits && incomingSenderDigits.length > 0;
          const sameText = m.text === normalizedIncoming.text;
          const timeDiff = Math.abs(toEpochMs(m.timestamp) - incomingMs);
          return sameSender && sameText && timeDiff < 5000;
        });

        if (exists) {
          // If message exists by id, update it (handles edits and real-time status updates).
          // The row key (clientMessageId) is always preserved so the bubble is never remounted.
          let changed = false;
          const next = prev.map((m) => {
            if (m.id === normalizedIncoming.id) {
              changed = true;
              return {
                ...m,
                ...normalizedIncoming,
                clientMessageId: m.clientMessageId ?? normalizedIncoming.clientMessageId,
              };
            }
            if (last10(m.senderId) === incomingSenderDigits && m.text === normalizedIncoming.text && m.id !== normalizedIncoming.id && m.status === 'sending') {
              changed = true;
              return { ...m, id: normalizedIncoming.id, status: 'sent' as const };
            }
            return m;
          });
          return changed ? next : prev;
        }
        // An edit or delete of a message this list does not hold (e.g. one removed by
        // "Clear chat") must not bring it back.
        if (normalizedIncoming.isEdited || normalizedIncoming.isDeleted || normalizedIncoming.deleteType) {
          return prev;
        }
        return [...prev, normalizedIncoming];
      });
    };

    // Listen to group room topic
    const unsubGroup = websocketService.subscribeToGroup(groupId, appendMessage);

    // Listen to personal queue (messages forwarded directly by broker to members)
    const unsubGeneral = websocketService.onMessage(appendMessage);

    return () => {
      active = false;
      unsubGroup();
      unsubGeneral();
    };
  }, [groupId, currentUserId]);

  // Map of userId to member name for displaying above chat bubbles
  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>();
    group?.members?.forEach((m) => {
      const cleanId = m.userId.replace(/\D/g, '').slice(-10);
      map.set(m.userId, m.name || m.userId);
      map.set(cleanId, m.name || m.userId);
    });
    return map;
  }, [group]);

  const myDigits = last10(currentUserId);
  const invertedMessages = useMemo(() => messages.slice().reverse(), [messages]);

  const handleEditFromRow = useCallback((message: Message) => setEditingMessage(message), []);
  const handleDeleteFromRow = useCallback((message: Message) => setDeleteTargetMessage(message), []);

  const renderMessage = useCallback(
    ({ item }: { item: Message }) => (
      <GroupMessageRow
        item={item}
        isOutgoing={myDigits.length > 0 && last10(item.senderId) === myDigits}
        senderName={memberNameMap.get(item.senderId) || memberNameMap.get(last10(item.senderId)) || item.senderId}
        styles={styles}
        onEdit={handleEditFromRow}
        onDelete={handleDeleteFromRow}
      />
    ),
    [myDigits, memberNameMap, styles, handleEditFromRow, handleDeleteFromRow]
  );

  const isAdmin = useMemo(() => {
    const myCleanId = currentUserId.replace(/\D/g, '').slice(-10);
    return group?.members?.some(
      (m) =>
        m.role === 'ADMIN' &&
        (m.userId === currentUserId || m.userId.replace(/\D/g, '').slice(-10) === myCleanId)
    );
  }, [group, currentUserId]);

  /**
   * "Clear chat" for the current user only: the list empties immediately and the server hides
   * every current group message from this user (other members keep theirs), so the chat stays
   * cleared after refreshes and restarts. On failure the messages are restored.
   */
  const handleClearChat = async () => {
    const snapshot = messagesRef.current;
    historyGenerationRef.current += 1;
    setMessages([]);
    try {
      await groupApi.clearGroupChat(groupId);
    } catch (err) {
      console.warn('[GroupChatScreen] Failed to clear chat:', err);
      setMessages((prev) => (prev.length === 0 ? snapshot : dedupeMessages([...snapshot, ...prev])));
      Alert.alert('Clear chat failed', 'Could not clear this chat. Please check your connection and try again.');
      return;
    }
    // Requests started while the clear was in flight may still carry the old history.
    historyGenerationRef.current += 1;
    hasServerDataRef.current = true;
    cacheStore.set(
      messagesCacheKey,
      messagesRef.current.filter((m) => m.status !== 'sending' && m.status !== 'failed')
    );
    notifyConversationCleared({ groupId });
  };

  const handleSendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg: Message = {
      id: localId,
      clientMessageId: localId,
      chatId: `group-${groupId}`,
      groupId,
      senderId: currentUserId,
      text: trimmed,
      timestamp: new Date().toISOString(),
      status: 'sending',
    };

    // 1. Instantly render outgoing bubble
    setMessages((prev) => [...prev, optimisticMsg]);
    scrollToLatest(true);

    // Last ciphertext produced for this message: reused by the socket fallback below.
    let lastCipherText: string | null = null;
    try {
      // 2. Post to backend REST API: persists encrypted ciphertext to PostgreSQL & dispatches WebSocket broadcasts.
      // Encrypted with the group's current key; if the members changed meanwhile the key is
      // refreshed and the message re-sent automatically.
      // The REST call saves the message and the server broadcasts it to the group. (It was also
      // re-sent over STOMP with the new server id, which the server could not recognise as a
      // duplicate: every group message was stored, broadcast and pushed twice.)
      const saved = await groupCrypto.sendEncrypted(groupId, trimmed, (cipherText) => {
        lastCipherText = cipherText;
        return chatApi.postMessage({ ...optimisticMsg, text: cipherText });
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === localId ? { ...m, id: saved?.id || m.id, status: 'sent' } : m
        )
      );
    } catch (err) {
      console.error('[GroupChatScreen] Failed to send group message via API:', err);
      // Fallback over the live socket, only for network failures with an already encrypted text
      // (a key conflict or a failure to get the key would be refused by the server anyway). The
      // server de-duplicates on clientMessageId, so this is safe even when the REST request
      // actually reached the server before failing.
      const cipherText: string | null = lastCipherText;
      const networkFailure = !ApiError.isApiError(err) || !err.statusCode || err.statusCode === 408;
      let deliveredViaSocket = false;
      if (cipherText && networkFailure && websocketService.getConnectionStatus()) {
        try {
          websocketService.sendMessage({ ...optimisticMsg, text: cipherText });
          deliveredViaSocket = true;
        } catch {}
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === localId ? { ...m, status: deliveredViaSocket ? 'sent' : 'failed' } : m))
      );
    }
  };

  const handleSendMediaMessage = async (params: SendMediaParams) => {
    if (!groupId) return;

    const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const caption = (params.caption || '').trim();
    const optimisticMsg: Message = {
      id: localId,
      clientMessageId: localId,
      chatId: `group-${groupId}`,
      groupId,
      senderId: currentUserId,
      text: caption,
      timestamp: new Date().toISOString(),
      status: 'sending',
      messageType: params.messageType,
      attachmentUrl: params.uri,
      attachmentName: params.name,
      attachmentSize: params.size,
      // The sender's bubble keeps showing the device file: no download/decrypt of our own upload.
      localUri: params.uri,
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    scrollToLatest(true);

    try {
      const uploaded = await mediaService.uploadFile(params.uri, params.name, params.mimeType, {
        size: params.size,
      });
      // An encrypted attachment's key travels inside the encrypted text, next to the caption.
      const wireText = uploaded.mediaKey ? packMediaText(caption, uploaded.mediaKey, uploaded.mediaMime) : caption;

      const { localUri: _localUri, ...wireMessage } = optimisticMsg;
      const saved = await groupCrypto.sendEncrypted(groupId, wireText, (encryptedCaption) =>
        chatApi.postMessage({
          ...wireMessage,
          text: encryptedCaption,
          messageType: uploaded.messageType || params.messageType,
          attachmentUrl: uploaded.fileUrl,
          attachmentName: uploaded.fileName || params.name,
          attachmentSize: uploaded.fileSize || params.size,
        })
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === localId
            ? {
                ...m,
                id: saved?.id || m.id,
                status: 'sent',
                attachmentUrl: uploaded.fileUrl,
                messageType: uploaded.messageType || params.messageType,
                mediaKey: uploaded.mediaKey,
                mediaMime: uploaded.mediaMime,
              }
            : m
        )
      );
    } catch (err) {
      console.error('[GroupChatScreen] Failed to upload/send media:', err);
      setMessages((prev) =>
        prev.map((m) => (m.id === localId ? { ...m, status: 'failed' } : m))
      );
    }
  };


  const handleUpdateMessage = async (messageId: string, newText: string) => {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const original = messagesRef.current.find((m) => m.id === messageId);
    try {
      // Optimistic update
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, text: trimmed, isEdited: true, updatedAt: new Date().toISOString() }
            : m
        )
      );
      setEditingMessage(null);
      // Keep an encrypted attachment's key when only its caption changes.
      const wireText = original?.mediaKey ? packMediaText(trimmed, original.mediaKey, original.mediaMime) : trimmed;
      await groupCrypto.sendEncrypted(groupId, wireText, (encryptedText) =>
        chatApi.updateMessage(messageId, encryptedText)
      );
    } catch {
      // The server kept the old text: show it again instead of an edit nobody else sees.
      if (original) {
        setMessages((prev) => prev.map((m) => (m.id === messageId ? original : m)));
      }
      Alert.alert('Error', 'Failed to update message. Please try again.');
    }
  };

  const handleDeleteMessage = async (message: Message, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE') => {
    const snapshot = messagesRef.current;
    const originalIndex = snapshot.findIndex((m) => m.id === message.id);
    const original = snapshot[originalIndex];
    try {
      if (editingMessage?.id === message.id) {
        setEditingMessage(null);
      }
      if (deleteType === 'FOR_ME') {
        setMessages((prev) => prev.filter((m) => m.id !== message.id));
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === message.id
              ? {
                  ...m,
                  text: 'This message was deleted',
                  status: 'deleted',
                  isDeleted: true,
                  attachmentUrl: undefined,
                  updatedAt: new Date().toISOString(),
                }
              : m
          )
        );
      }
      await chatApi.deleteMessage(message.id, deleteType);
    } catch {
      // Not deleted on the server: put the message back where it was.
      if (original) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === original.id)) {
            return prev.map((m) => (m.id === original.id ? original : m));
          }
          const next = [...prev];
          next.splice(Math.min(Math.max(originalIndex, 0), next.length), 0, original);
          return next;
        });
      }
      Alert.alert('Error', 'Failed to delete message. Please try again.');
    }
  };

  const handleLeaveGroup = () => {
    Alert.alert(
      'Leave Group',
      'Are you sure you want to leave this group?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            // Optimistic: leave the screen at once; the request finishes in the background.
            setShowInfoModal(false);
            router.replace('/(main)' as any);
            try {
              await groupApi.removeMember(groupId, currentUserId);
            } catch (err: any) {
              Alert.alert('Could not leave group', err?.response?.data?.message || 'You are still a member. Please try again.');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Diffuse Watercolor Ambient Background */}
      <AtmosphericBackground />

      {/* Group Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="arrow-back" size={20} color="#2A2F4F" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerProfile}
          onPress={() => setShowInfoModal(true)}
          activeOpacity={0.8}
        >
          <View style={styles.headerAvatar}>
            <Ionicons name="people" size={20} color="#4F5FE6" />
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {group?.name || 'Group Chat'}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {group ? `${group.memberCount} members` : 'Connecting...'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerActionBtn}
          onPress={() => setShowGroupMenu(true)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="ellipsis-vertical" size={20} color={theme.colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Messages View */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        // 'padding' on both platforms (Expo guidance): with Android edge-to-edge, 'height' re-laid
        // out the whole list on every keyboard show/hide, which made the chat jump.
        behavior="padding"
      >
        {loading ? (
          <MessageListSkeleton />
        ) : (
          <FlatList
            ref={flatListRef}
            // Inverted: newest message first, drawn at the bottom. Opens at the latest message with
            // no scroll-to-end jump, and older rows render lazily while scrolling up.
            inverted
            data={invertedMessages}
            keyExtractor={getMessageKey}
            renderItem={renderMessage}
            extraData={memberNameMap}
            contentContainerStyle={styles.messagesContainer}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            initialNumToRender={15}
            maxToRenderPerBatch={10}
            windowSize={11}
          />
        )}

        {/* Message Input Bar */}
        <View style={{ paddingBottom: isKeyboardVisible ? 4 : Math.max(insets.bottom, 6) }}>
          <MessageInput
            onSendMessage={handleSendMessage}
            onSendMediaMessage={handleSendMediaMessage}
            disabled={loading}
            editingMessage={editingMessage}
            onCancelEdit={() => setEditingMessage(null)}
            onUpdateMessage={handleUpdateMessage}
          />
        </View>
      </KeyboardAvoidingView>

      {/* Group Info Modal */}
      <Modal
        visible={showInfoModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowInfoModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Group Info</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowInfoModal(false)}
              >
                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Virtualized: in a large group only the visible members (and their photos) are
                rendered; the rest load as the list is scrolled. */}
            <FlatList
              data={group?.members ?? []}
              keyExtractor={(member) => member.id}
              showsVerticalScrollIndicator={false}
              initialNumToRender={12}
              maxToRenderPerBatch={10}
              windowSize={5}
              removeClippedSubviews
              ListHeaderComponent={
            <>
              {/* Group Profile Card */}
              <View style={styles.groupProfileCard}>
                <View style={styles.modalGroupAvatar}>
                  <Ionicons name="people" size={38} color="#4F5FE6" />
                </View>
                <Text style={styles.modalGroupName}>{group?.name}</Text>
                {group?.description ? (
                  <Text style={styles.modalGroupDesc}>{group.description}</Text>
                ) : null}
              </View>

              {/* Add Member button (visible to Admins) */}
              {isAdmin && (
                <TouchableOpacity
                  style={styles.addMemberBtn}
                  onPress={() => {
                    setShowInfoModal(false);
                    setShowAddMembersModal(true);
                  }}
                  activeOpacity={0.7}
                >
                  <View style={styles.addMemberIconCircle}>
                    <Ionicons name="person-add" size={18} color="#5465F0" />
                  </View>
                  <Text style={styles.addMemberText}>Add Participants</Text>
                </TouchableOpacity>
              )}

              {/* Member List */}
              <Text style={styles.modalSectionTitle}>
                {group?.members?.length || 0} Participants
              </Text>
            </>
              }
              renderItem={({ item: member }) => (
                <View style={styles.memberRow}>
                  {member.profileImage ? (
                    // expo-image: memory/disk cached, so reopening Group Info does not refetch.
                    <ExpoImage
                      source={{ uri: toImageUri(member.profileImage) }}
                      style={[styles.memberAvatar, { borderRadius: 20 }]}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      recyclingKey={member.id}
                      transition={0}
                    />
                  ) : (
                    <View style={styles.memberAvatar}>
                      <Text style={styles.memberAvatarText}>{getInitials(member.name)}</Text>
                    </View>
                  )}
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {member.name || 'Member'}
                    </Text>
                  </View>
                  {member.role === 'ADMIN' && (
                    <View style={styles.adminBadge}>
                      <Text style={styles.adminBadgeText}>Group Admin</Text>
                    </View>
                  )}
                </View>
              )}
              ListFooterComponent={
              /* Leave Group Action */
              <TouchableOpacity
                style={styles.leaveGroupBtn}
                onPress={handleLeaveGroup}
                activeOpacity={0.8}
              >
                <Ionicons name="log-out-outline" size={20} color="#EF4444" />
                <Text style={styles.leaveGroupText}>Leave Group</Text>
              </TouchableOpacity>
              }
            />
          </View>
        </View>
      </Modal>

      {/* Add Members Picker Modal (Enforces only accepted candidates) */}
      <Modal
        visible={showAddMembersModal}
        animationType="slide"
        onRequestClose={() => setShowAddMembersModal(false)}
      >
        <SelectGroupMembersScreen
          existingGroupId={groupId}
          onMembersAdded={() => {
            setShowAddMembersModal(false);
            loadGroupData();
          }}
        />
      </Modal>

      {/* WhatsApp-style 3-dots Dropdown Menu */}
      <Modal
        visible={showGroupMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowGroupMenu(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowGroupMenu(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.12)' }}>
            <TouchableWithoutFeedback>
              <View
                style={{
                  position: 'absolute',
                  top: Math.max(insets.top, 0) + (Platform.OS === 'android' ? 8 : 12),
                  right: 8,
                  minWidth: 205,
                  borderRadius: 12,
                  paddingVertical: 6,
                  backgroundColor: theme.colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: theme.isDark ? theme.colors.border : 'rgba(0,0,0,0.06)',
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: theme.isDark ? 0.4 : 0.16,
                  shadowRadius: 12,
                  elevation: 8,
                }}
              >
                <TouchableOpacity
                  style={{ paddingVertical: 12, paddingHorizontal: 16 }}
                  onPress={() => {
                    setShowGroupMenu(false);
                    setShowInfoModal(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={{ fontSize: 15, fontWeight: '500', color: theme.colors.textPrimary }}>
                    Group info
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ paddingVertical: 12, paddingHorizontal: 16 }}
                  onPress={() => {
                    setShowGroupMenu(false);
                    if (isGroupMuted) {
                      void handleUnmute();
                    } else {
                      setShowMuteModal(true);
                    }
                  }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                >
                  <Text style={{ fontSize: 15, fontWeight: '500', color: theme.colors.textPrimary }}>
                    {isGroupMuted ? 'Unmute notifications' : 'Mute notifications'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ paddingVertical: 12, paddingHorizontal: 16 }}
                  onPress={() => {
                    setShowGroupMenu(false);
                    Alert.alert(
                      'Clear this chat?',
                      'All messages will be removed for you. Other members will still see them.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Clear chat', style: 'destructive', onPress: () => void handleClearChat() },
                      ]
                    );
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={{ fontSize: 15, fontWeight: '500', color: theme.colors.textPrimary }}>
                    Clear chat
                  </Text>
                </TouchableOpacity>

                <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 4, marginHorizontal: 12 }} />

                <TouchableOpacity
                  style={{ paddingVertical: 12, paddingHorizontal: 16 }}
                  onPress={() => {
                    setShowGroupMenu(false);
                    handleLeaveGroup();
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={{ fontSize: 15, fontWeight: '500', color: theme.colors.danger }}>
                    Exit group
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <MuteDurationModal
        visible={showMuteModal}
        onClose={() => setShowMuteModal(false)}
        onConfirm={handleConfirmMute}
        targetName={group?.name || 'this group'}
      />

      {/* WhatsApp-style Aligned Delete Message Dialog */}
      <DeleteMessageModal
        visible={!!deleteTargetMessage}
        onClose={() => setDeleteTargetMessage(null)}
        canDeleteForEveryone={
          deleteTargetMessage
            ? ((deleteTargetMessage.senderId || '').replace(/\D/g, '').slice(-10) === currentUserId.replace(/\D/g, '').slice(-10))
            : false
        }
        onDeleteForEveryone={() => {
          if (deleteTargetMessage) {
            handleDeleteMessage(deleteTargetMessage, 'FOR_EVERYONE');
            setDeleteTargetMessage(null);
          }
        }}
        onDeleteForMe={() => {
          if (deleteTargetMessage) {
            handleDeleteMessage(deleteTargetMessage, 'FOR_ME');
            setDeleteTargetMessage(null);
          }
        }}
      />
    </SafeAreaView>
  );
};

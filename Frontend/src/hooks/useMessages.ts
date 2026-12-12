import { useCallback, useEffect, useState } from 'react';
import { chatService } from '@/services/chat/chatService';
import { storageService } from '@/services/storage/storageService';
import { mediaService } from '@/services/media/mediaService';
import { getChatRoomId, getFullChatRoomId, websocketService } from '@/services/websocket/websocketService';
import { Message, MessageType, User } from '@/types/chat';

// Helper to normalize phone numbers (matches last 10 digits regardless of +91, 91, or spaces)
const normalizePhone = (val?: string) => (val || '').replace(/\D/g, '').slice(-10);

const isChatMatch = (
  sender: string,
  receiver: string | undefined,
  partnerId: string,
  currentId?: string
) => {
  const normSender = normalizePhone(sender);
  const normReceiver = normalizePhone(receiver);
  const normPartner = normalizePhone(partnerId);

  // If this message involves the active chat partner (as sender or receiver), it belongs to this chat!
  if (normSender === normPartner || normReceiver === normPartner) {
    return true;
  }

  const normCurrent = normalizePhone(currentId);
  return (
    (normSender === normPartner && normReceiver === normCurrent) ||
    (normSender === normCurrent && normReceiver === normPartner)
  );
};

const dedupeMessages = (list: Message[]): Message[] => {
  const result: Message[] = [];
  const seenIds = new Set<string>();
  const seenClientIds = new Set<string>();

  for (const m of list) {
    if (m.clientMessageId && seenClientIds.has(m.clientMessageId)) {
      continue;
    }
    if (m.id && seenIds.has(m.id)) {
      continue;
    }
    if (m.clientMessageId) seenClientIds.add(m.clientMessageId);
    if (m.id) seenIds.add(m.id);
    result.push(m);
  }
  return result;
};

export function useMessages(userId: string, currentUserId: string = 'user-me') {
  const [partner, setPartner] = useState<User | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPartnerTyping, setIsPartnerTyping] = useState(false);

  const loadData = useCallback(async () => {
    if (!userId) return;

    try {
      const [fetchedUser, fetchedMessages] = await Promise.all([
        chatService.getUserById(userId),
        chatService.getMessages(userId),
      ]);

      setPartner(fetchedUser);
      setMessages(dedupeMessages(fetchedMessages || []));
      setError(null);

      await chatService.markMessagesAsRead(userId);
    } catch {
      setError('Unable to load chat conversation.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;

    // Hydrate cached messages immediately (0ms) while fetching fresh messages in background
    const msgCacheKey = `chat_messages_cache_${userId}`;
    storageService
      .getItem(msgCacheKey)
      .then((cached) => {
        if (!isMounted || !cached) return;
        const parsed = JSON.parse(cached) as Message[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(dedupeMessages(parsed));
          setLoading(false);
        }
      })
      .catch(() => {});

    Promise.all([chatService.getUserById(userId), chatService.getMessages(userId)])
      .then(([fetchedUser, fetchedMessages]) => {
        if (isMounted) {
          const deduped = dedupeMessages(fetchedMessages || []);
          setPartner(fetchedUser);
          setMessages(deduped);
          setError(null);
          setLoading(false);
          storageService.setItem(msgCacheKey, JSON.stringify(deduped.slice(-50))).catch(() => {});
        }
        return chatService.markMessagesAsRead(userId);
      })
      .catch(() => {
        if (isMounted) {
          setError('Unable to load chat conversation.');
          setLoading(false);
        }
      });

    // Ensure WebSocket connection is actively maintained for current user
    if (currentUserId && currentUserId !== 'user-me') {
      websocketService.connect(currentUserId);
    }

    const roomId = getChatRoomId(userId, currentUserId);
    const altRoomId = getFullChatRoomId(userId, currentUserId);

    // 1a. Listen to Room topic (/topic/chat.{roomId} and /topic/chat.{altRoomId})
    const handleIncoming = (msg: Message) => {
      if (!isMounted) return;
      if (msg.deleteType === 'FOR_ME' || msg.status === 'deleted_for_me') {
        setMessages((prev) => prev.filter((m) => m.id !== msg.id));
        return;
      }
      setMessages((prev) => {
        const isOwnEcho = normalizePhone(msg.senderId) === normalizePhone(currentUserId);
        const idx = prev.findIndex(
          (m) =>
            m.id === msg.id ||
            (Boolean(m.clientMessageId) && Boolean(msg.clientMessageId) && m.clientMessageId === msg.clientMessageId) ||
            (isOwnEcho &&
              (m.status === 'sending' || m.id.startsWith('temp-') || m.id.startsWith('local-')) &&
              m.messageType === msg.messageType &&
              (m.text === msg.text || m.messageType !== 'text'))
        );
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = msg;
          return copy;
        }
        return [...prev, msg];
      });

      if (normalizePhone(msg.senderId) === normalizePhone(userId)) {
        chatService.markMessagesAsRead(userId);
      }
    };

    // 1a. Listen to Room topic (/topic/chat.{roomId})
    const unsubRoom = chatService.subscribeToRoom(roomId, (msg) => {
      handleIncoming(msg);
    }, altRoomId);

    // 1b. Listen to User queue (/user/queue/messages)
    const unsubMsg = chatService.subscribeToMessages((msg) => {
      if (isChatMatch(msg.senderId, msg.receiverId, userId, currentUserId)) {
        handleIncoming(msg);
      }
    });

    // 2. Real-time background sync interval (keeps open chat updated every 2 seconds)
    const pollInterval = setInterval(async () => {
      if (!isMounted) return;
      try {
        const fresh = await chatService.getMessages(userId);
        if (!isMounted || !Array.isArray(fresh)) return;

        setMessages((prev) => {
          const prevIds = new Set(prev.map((m) => m.id));
          const freshIds = new Set(fresh.map((m) => m.id));

          // If no change and same length, avoid re-render
          if (prev.length === fresh.length && fresh.every((m) => prevIds.has(m.id))) {
            return prev;
          }

          // Keep all fresh server messages + any optimistic in-flight sending/failed messages
          const inFlight = prev.filter(
            (m) => (m.status === 'sending' || m.status === 'failed') && !freshIds.has(m.id)
          );

          return [...fresh, ...inFlight].sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
        });
      } catch {
        // Silently ignore background polling errors
      }
    }, 2000);

    // 3. Typing indicator listener
    const unsubTyping = chatService.subscribeToTyping(({ userId: typingUserId, isTyping }) => {
      if (!isMounted) return;
      if (normalizePhone(typingUserId) === normalizePhone(userId)) {
        setIsPartnerTyping(isTyping);
      }
    });

    // 4. Message status receipt listener
    const unsubStatus = chatService.subscribeToMessageStatus(({ messageId, status }) => {
      if (!isMounted) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, status } : m))
      );
    });

    // 5. Partner presence status listener
    const unsubPresence = chatService.subscribeToStatus(({ userId: presenceUserId, isOnline }) => {
      if (!isMounted) return;
      if (normalizePhone(presenceUserId) === normalizePhone(userId)) {
        setPartner((prev) => (prev ? { ...prev, isOnline } : null));
      }
    });

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
      unsubRoom();
      unsubMsg();
      unsubTyping();
      unsubStatus();
      unsubPresence();
      chatService.clearPendingSimulations();
    };
  }, [userId, currentUserId]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!userId || !trimmed) return;

      const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMsg: Message = {
        id: localId,
        chatId: `chat-${userId}`,
        senderId: currentUserId,
        receiverId: userId,
        text: trimmed,
        timestamp: new Date().toISOString(),
        status: 'sending',
      };

      // Optimistic update: instantly render message bubble on screen
      setMessages((prev) => [...prev, optimisticMsg]);

      try {
        const sent = await chatService.sendMessage({
          receiverId: userId,
          text: trimmed,
          senderId: currentUserId,
          clientMessageId: localId,
        });

        // Update status to 'sent' once backend confirms
        setMessages((prev) =>
          prev.map((m) =>
            m.id === localId ? { ...m, id: sent.id || m.id, status: 'sent' } : m
          )
        );
      } catch {
        setMessages((prev) =>
          prev.map((m) => (m.id === localId ? { ...m, status: 'failed' } : m))
        );
      }
    },
    [userId, currentUserId]
  );

  const sendMediaMessage = useCallback(
    async (params: {
      uri: string;
      name: string;
      mimeType?: string;
      size?: number;
      messageType: MessageType;
      caption?: string;
    }) => {
      if (!userId) return;

      const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMsg: Message = {
        id: localId,
        chatId: `chat-${userId}`,
        senderId: currentUserId,
        receiverId: userId,
        text: (params.caption || '').trim(),
        timestamp: new Date().toISOString(),
        status: 'sending',
        messageType: params.messageType,
        attachmentUrl: params.uri,
        attachmentName: params.name,
        attachmentSize: params.size,
      };

      // Optimistic update: render message with local media preview immediately
      setMessages((prev) => [...prev, optimisticMsg]);

      try {
        // Upload media file to server
        const uploaded = await mediaService.uploadFile(params.uri, params.name, params.mimeType);

        // Send via chatService / WebSocket / REST
        const sent = await chatService.sendMessage({
          receiverId: userId,
          text: (params.caption || '').trim(),
          senderId: currentUserId,
          clientMessageId: localId,
          messageType: uploaded.messageType || params.messageType,
          attachmentUrl: uploaded.fileUrl,
          attachmentName: uploaded.fileName || params.name,
          attachmentSize: uploaded.fileSize || params.size,
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === localId
              ? {
                  ...m,
                  id: sent.id || m.id,
                  status: 'sent',
                  timestamp: sent.timestamp || m.timestamp,
                  attachmentUrl: sent.attachmentUrl || uploaded.fileUrl,
                  messageType: sent.messageType || uploaded.messageType || params.messageType,
                }
              : m
          )
        );
      } catch (err) {
        console.error('Failed to send media message:', err);
        setMessages((prev) =>
          prev.map((m) => (m.id === localId ? { ...m, status: 'failed' } : m))
        );
      }
    },
    [userId, currentUserId]
  );

  const retryMessage = useCallback(
    async (failedMessage: Message) => {
      if (!userId) return;
      try {
        setMessages((prev) =>
          prev.map((m) => (m.id === failedMessage.id ? { ...m, status: 'sending' } : m))
        );

        let finalUrl = failedMessage.attachmentUrl;
        let finalName = failedMessage.attachmentName;
        let finalSize = failedMessage.attachmentSize;
        let finalType = failedMessage.messageType;

        // If it's a media message whose upload failed previously
        if (
          failedMessage.attachmentUrl &&
          (failedMessage.attachmentUrl.startsWith('file:') ||
            failedMessage.attachmentUrl.startsWith('content:') ||
            failedMessage.attachmentUrl.startsWith('ph:'))
        ) {
          const uploaded = await mediaService.uploadFile(
            failedMessage.attachmentUrl,
            failedMessage.attachmentName || `photo_${Date.now()}.jpg`
          );
          finalUrl = uploaded.fileUrl;
          finalName = uploaded.fileName;
          finalSize = uploaded.fileSize;
          finalType = uploaded.messageType || finalType;
        }

        const sent = await chatService.retrySendMessage({
          ...failedMessage,
          attachmentUrl: finalUrl,
          attachmentName: finalName,
          attachmentSize: finalSize,
          messageType: finalType,
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === failedMessage.id
              ? {
                  ...m,
                  id: sent.id || m.id,
                  status: 'sent',
                  timestamp: sent.timestamp || m.timestamp,
                  attachmentUrl: sent.attachmentUrl || finalUrl,
                  messageType: sent.messageType || finalType,
                }
              : m
          )
        );
      } catch (err) {
        console.error('Failed to retry message:', err);
        setMessages((prev) =>
          prev.map((m) => (m.id === failedMessage.id ? { ...m, status: 'failed' } : m))
        );
      }
    },
    [userId]
  );

  const editMessage = useCallback(
    async (messageId: string, newText: string) => {
      const trimmed = newText.trim();
      if (!messageId || !trimmed) return;

      const previousMessages = [...messages];
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, text: trimmed, isEdited: true, updatedAt: new Date().toISOString() }
            : m
        )
      );

      try {
        const updated = await chatService.editMessage(messageId, trimmed, userId, false);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, ...updated, text: trimmed, isEdited: true } : m
          )
        );
      } catch (err) {
        setMessages(previousMessages);
        throw err;
      }
    },
    [messages]
  );

  const deleteMessage = useCallback(
    async (messageId: string, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE') => {
      if (!messageId) return;

      const previousMessages = [...messages];
      if (deleteType === 'FOR_ME') {
        // "Delete for Me": optimistic removal
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
      } else {
        // "Delete for Everyone": optimistic tombstone update
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  text: 'This message was deleted',
                  isDeleted: true,
                  attachmentUrl: undefined,
                  attachmentName: undefined,
                  attachmentSize: undefined,
                  updatedAt: new Date().toISOString(),
                }
              : m
          )
        );
      }

      try {
        const deleted = await chatService.deleteMessage(messageId, deleteType);
        if (deleteType === 'FOR_ME') {
          setMessages((prev) => prev.filter((m) => m.id !== messageId));
        } else {
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, ...deleted, isDeleted: true } : m))
          );
        }
      } catch (err) {
        setMessages(previousMessages);
        throw err;
      }
    },
    [messages]
  );

  const clearConversation = useCallback(async () => {
    if (!userId) return;
    await chatService.clearChat(userId);
    setMessages([]);
  }, [userId]);

  return {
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
    refreshMessages: loadData,
  };
}

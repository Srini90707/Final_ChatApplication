import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { chatService } from '@/services/chat/chatService';
import { CACHE_KEYS, cacheStore } from '@/services/storage/cacheStore';
import { notifyConversationCleared } from '@/services/chat/conversationEvents';
import { cryptoService } from '@/services/crypto/cryptoService';
import { ReplyRef } from '@/services/media/mediaEnvelope';
import { mediaService } from '@/services/media/mediaService';
import { getChatRoomId, getFullChatRoomId, websocketService } from '@/services/websocket/websocketService';
import { Message, MessageType, User } from '@/types/chat';
import {
  applyIncomingMessage,
  dedupeMessages,
  normalizePhone,
  reconcileServerMessages,
} from '@/utils/messageReconcile';

/** Number of most recent messages persisted for instant chat open. */
const MESSAGE_CACHE_LIMIT = 50;
/** Partner "typing" is cleared after this long without a refresh (sender refreshes every 3 s). */
const TYPING_EXPIRY_MS = 6_000;
/**
 * Safety-net refresh intervals. Real-time delivery is via WebSocket; these only cover frames lost
 * while the socket was down. The previous implementation re-downloaded and re-decrypted the full
 * history every 2 s regardless, which was the main source of lag and list flicker.
 */
const SAFETY_SYNC_CONNECTED_MS = 30_000;
const SAFETY_SYNC_DISCONNECTED_MS = 5_000;
/** Coalesces bursts of incoming messages into a single read-receipt request. */
const READ_RECEIPT_DEBOUNCE_MS = 600;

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

/** Partner details from the cached conversation list, so the header renders on the first frame. */
const findCachedPartner = (userId: string): User | null => {
  const conversations = cacheStore.peek<User[]>(CACHE_KEYS.conversations);
  if (!Array.isArray(conversations)) return null;
  const target = normalizePhone(userId);
  return (
    conversations.find(
      (u) => !u.isGroup && (u.id === userId || (target.length > 0 && normalizePhone(u.mobileNumber || u.id) === target))
    ) ?? null
  );
};

/**
 * Applies a freshly fetched profile without replacing the header's object when nothing visible
 * changed. Live presence (from the socket) is kept: the profile endpoint has no presence data.
 */
const mergePartner = (prev: User | null, fetched: User): User => {
  if (!prev) return fetched;
  const next: User = {
    ...prev,
    id: prev.id || fetched.id,
    name: fetched.name || prev.name,
    mobileNumber: fetched.mobileNumber || prev.mobileNumber,
    profileImage: fetched.profileImage ?? prev.profileImage,
    avatar: fetched.avatar ?? prev.avatar,
  };
  return next.name === prev.name &&
    next.mobileNumber === prev.mobileNumber &&
    next.profileImage === prev.profileImage &&
    next.avatar === prev.avatar &&
    next.id === prev.id
    ? prev
    : next;
};

/** Marks every message I sent in this chat as read (after the partner's read receipt). */
const markOwnMessagesRead = (list: Message[], currentUserId: string): Message[] => {
  const me = normalizePhone(currentUserId);
  let changed = false;
  const next = list.map((m) => {
    if (
      (m.status === 'sent' || m.status === 'delivered') &&
      (m.senderId === currentUserId || (me.length > 0 && normalizePhone(m.senderId) === me))
    ) {
      changed = true;
      return { ...m, status: 'read' as const };
    }
    return m;
  });
  return changed ? next : list;
};

/**
 * Undoes an optimistic edit or delete of one message: puts back its version from before, leaving
 * every other message as it is now (a full snapshot restore dropped messages received meanwhile).
 */
const restoreMessage = (list: Message[], original: Message, index: number): Message[] => {
  const at = list.findIndex((m) => m.id === original.id);
  if (at !== -1) {
    if (list[at] === original) return list;
    const copy = list.slice();
    copy[at] = original;
    return copy;
  }
  // Removed ("delete for me"): back where it was, by its place among the older messages.
  const copy = list.slice();
  copy.splice(Math.min(index, copy.length), 0, original);
  return copy;
};

/** Device-local files may be gone on the next launch, so client-only fields are never persisted. */
const toCacheable = (m: Message): Message => {
  if (m.localUri === undefined && m.uploadProgress === undefined) return m;
  const { localUri: _localUri, uploadProgress: _progress, ...rest } = m;
  return rest;
};

const cacheableMessages = (list: Message[]) =>
  list
    .filter((m) => m.status !== 'sending' && m.status !== 'failed')
    .slice(-MESSAGE_CACHE_LIMIT)
    .map(toCacheable);

const isDeviceUri = (uri?: string) =>
  !!uri && (uri.startsWith('file:') || uri.startsWith('content:') || uri.startsWith('ph:'));

export function useMessages(userId: string, currentUserId: string = 'user-me') {
  const cacheKey = CACHE_KEYS.messages(userId);

  // Render cached data synchronously on the first frame when it is already in memory.
  const [partner, setPartner] = useState<User | null>(() => (userId ? findCachedPartner(userId) : null));
  const [messages, setMessages] = useState<Message[]>(() => {
    const cached = userId ? cacheStore.peek<Message[]>(cacheKey) : undefined;
    return Array.isArray(cached) ? dedupeMessages(cached) : [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    const cached = userId ? cacheStore.peek<Message[]>(cacheKey) : undefined;
    return !(Array.isArray(cached) && cached.length > 0);
  });
  const [error, setError] = useState<string | null>(null);
  const [isPartnerTyping, setIsPartnerTyping] = useState(false);

  /** Set once server data has been applied, so a slow cache read can never overwrite it. */
  const hasServerDataRef = useRef(false);
  /** True once state reflects cache or server data, so we never persist the initial empty list. */
  const hydratedRef = useRef(loading === false);
  /** Latest messages, for rollback in edit/delete without making those callbacks unstable. */
  const messagesRef = useRef(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const syncInFlightRef = useRef<Promise<void> | null>(null);
  /**
   * Bumped by "Clear chat". A history request that started before (or while) the chat was being
   * cleared carries the old messages, so its result is discarded instead of re-filling the list.
   */
  const historyGenerationRef = useRef(0);
  const readReceiptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  const scheduleMarkAsRead = useCallback(() => {
    if (!userId) return;
    if (readReceiptTimerRef.current) clearTimeout(readReceiptTimerRef.current);
    readReceiptTimerRef.current = setTimeout(() => {
      readReceiptTimerRef.current = null;
      chatService.markMessagesAsRead(userId).catch(() => {});
    }, READ_RECEIPT_DEBOUNCE_MS);
  }, [userId]);

  /**
   * Fetches the latest history and merges it in. Concurrent calls share one request.
   * `withPartner` also refreshes the partner profile (initial load / manual refresh).
   */
  const syncFromServer = useCallback(
    (options: { withPartner?: boolean; surfaceErrors?: boolean } = {}): Promise<void> => {
      if (!userId) return Promise.resolve();
      if (syncInFlightRef.current) return syncInFlightRef.current;

      // The partner profile loads independently: messages must not wait for it.
      if (options.withPartner) {
        chatService
          .getUserById(userId)
          .then((fetchedUser) => {
            if (isMountedRef.current && fetchedUser) {
              setPartner((prev) => mergePartner(prev, fetchedUser));
            }
          })
          .catch(() => {});
      }

      const generation = historyGenerationRef.current;
      const run: Promise<void> = (async () => {
        try {
          const fetchedMessages = await chatService.getMessages(userId);
          if (!isMountedRef.current) return;
          if (generation !== historyGenerationRef.current) {
            setLoading(false);
            return; // Snapshot predates a "Clear chat"
          }

          if (Array.isArray(fetchedMessages)) {
            hasServerDataRef.current = true;
            hydratedRef.current = true;
            setMessages((prev) => reconcileServerMessages(prev, fetchedMessages));
          }
          setError(null);
          setLoading(false);
        } catch {
          if (!isMountedRef.current) return;
          // Keep showing cached/previous messages; only surface an error if there is nothing to show.
          if (options.surfaceErrors && messagesRef.current.length === 0) {
            setError('Unable to load chat conversation.');
          }
          setLoading(false);
        }
      })().finally(() => {
        if (syncInFlightRef.current === run) syncInFlightRef.current = null;
      });

      syncInFlightRef.current = run;
      return run;
    },
    [userId]
  );

  const loadData = useCallback(async () => {
    setError(null);
    await syncFromServer({ withPartner: true, surfaceErrors: true });
    chatService.markMessagesAsRead(userId).catch(() => {});
  }, [syncFromServer, userId]);

  // Persist the most recent messages (debounced inside cacheStore).
  useEffect(() => {
    if (!userId || !hydratedRef.current) return;
    cacheStore.set(cacheKey, cacheableMessages(messages));
  }, [messages, cacheKey, userId]);

  useEffect(() => {
    if (!userId) return;
    isMountedRef.current = true;
    let active = true;

    // 1. Cache (disk) hydration when it was not already in memory. Never overrides server data.
    if (!hydratedRef.current) {
      cacheStore
        .get<Message[]>(cacheKey)
        .then((cached) => {
          if (!active || hasServerDataRef.current || !Array.isArray(cached) || cached.length === 0) return;
          hydratedRef.current = true;
          setMessages((prev) => (prev.length === 0 ? dedupeMessages(cached) : prev));
          setLoading(false);
        })
        .catch(() => {});
    }

    // Warm the encryption keys now, so the first send does not wait on a key lookup.
    cryptoService.prefetchConversationKeys(userId);

    // 2. Initial server load
    syncFromServer({ withPartner: true, surfaceErrors: true }).then(() => {
      if (active) chatService.markMessagesAsRead(userId).catch(() => {});
    });

    // Ensure WebSocket connection is actively maintained for current user
    if (currentUserId && currentUserId !== 'user-me') {
      websocketService.connect(currentUserId);
    }

    const roomId = getChatRoomId(userId, currentUserId);
    const altRoomId = getFullChatRoomId(userId, currentUserId);

    const handleIncoming = (msg: Message) => {
      if (!active) return;
      setMessages((prev) => applyIncomingMessage(prev, msg, currentUserId));
      if (normalizePhone(msg.senderId) === normalizePhone(userId)) {
        scheduleMarkAsRead();
      }
    };

    // 3a. Room topic (/topic/chat.{roomId} and /topic/chat.{altRoomId})
    const unsubRoom = chatService.subscribeToRoom(roomId, handleIncoming, altRoomId);

    // 3b. User queue (/user/queue/messages)
    const unsubMsg = chatService.subscribeToMessages((msg) => {
      // Group messages reach every listener too: one the partner posts in a shared group is not
      // part of this 1:1 chat, though its sender matches.
      if (msg.groupId) return;
      if (isChatMatch(msg.senderId, msg.receiverId, userId, currentUserId)) {
        handleIncoming(msg);
      }
    });

    // 4. Catch up immediately whenever the socket (re)connects or the app returns to foreground.
    const unsubConnection = websocketService.onConnectionChange((connected) => {
      if (connected && active) {
        syncFromServer();
        scheduleSafetySync();
      }
    });
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && active) {
        syncFromServer();
        scheduleSafetySync();
      }
    });

    // 5. Adaptive safety-net sync (slow while the socket is healthy, faster while it is down).
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    function scheduleSafetySync() {
      if (safetyTimer) clearTimeout(safetyTimer);
      const delay = websocketService.getConnectionStatus() ? SAFETY_SYNC_CONNECTED_MS : SAFETY_SYNC_DISCONNECTED_MS;
      safetyTimer = setTimeout(() => {
        if (!active) return;
        if (AppState.currentState === 'active') {
          syncFromServer();
        }
        scheduleSafetySync();
      }, delay);
    }
    scheduleSafetySync();

    // 6. Typing indicator listener
    // "typing" is refreshed every few seconds while the partner types, so it expires on its own
    // if the "stopped" event never arrives (their app closed or lost network mid-sentence).
    let typingExpiry: ReturnType<typeof setTimeout> | null = null;
    const unsubTyping = chatService.subscribeToTyping(({ userId: typingUserId, isTyping }) => {
      if (!active) return;
      if (normalizePhone(typingUserId) === normalizePhone(userId)) {
        if (typingExpiry) clearTimeout(typingExpiry);
        typingExpiry = isTyping
          ? setTimeout(() => {
              if (active) setIsPartnerTyping(false);
            }, TYPING_EXPIRY_MS)
          : null;
        setIsPartnerTyping(isTyping);
      }
    });

    // 7. Message status receipt listener
    const unsubStatus = chatService.subscribeToMessageStatus(({ messageId, status }) => {
      if (!active) return;
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === messageId);
        if (idx === -1 || prev[idx].status === status) return prev;
        const copy = prev.slice();
        copy[idx] = { ...prev[idx], status };
        return copy;
      });
    });

    // 7b. Read receipts: the partner read my messages, so show blue ticks immediately.
    const unsubReadReceipt = websocketService.onReadReceipt(({ readerId }) => {
      if (!active || normalizePhone(readerId) !== normalizePhone(userId)) return;
      setMessages((prev) => markOwnMessagesRead(prev, currentUserId));
    });

    // 8. Partner presence status listener
    const unsubPresence = chatService.subscribeToStatus(({ userId: presenceUserId, isOnline }) => {
      if (!active) return;
      if (normalizePhone(presenceUserId) === normalizePhone(userId)) {
        setPartner((prev) => (prev && prev.isOnline !== isOnline ? { ...prev, isOnline } : prev));
      }
    });

    return () => {
      active = false;
      isMountedRef.current = false;
      if (safetyTimer) clearTimeout(safetyTimer);
      if (readReceiptTimerRef.current) {
        clearTimeout(readReceiptTimerRef.current);
        readReceiptTimerRef.current = null;
      }
      unsubRoom();
      unsubMsg();
      unsubConnection();
      appStateSub.remove();
      unsubTyping();
      if (typingExpiry) clearTimeout(typingExpiry);
      unsubStatus();
      unsubReadReceipt();
      unsubPresence();
      chatService.clearPendingSimulations();
    };
  }, [userId, currentUserId, cacheKey, syncFromServer, scheduleMarkAsRead]);

  const sendMessage = useCallback(
    async (text: string, replyTo?: ReplyRef) => {
      const trimmed = text.trim();
      if (!userId || !trimmed) return;

      const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMsg: Message = {
        id: localId,
        clientMessageId: localId,
        chatId: `chat-${userId}`,
        senderId: currentUserId,
        receiverId: userId,
        text: trimmed,
        timestamp: new Date().toISOString(),
        status: 'sending',
        ...(replyTo ? { replyTo } : null),
      };

      // Optimistic update: instantly render message bubble on screen
      hydratedRef.current = true;
      setMessages((prev) => [...prev, optimisticMsg]);

      try {
        const sent = await chatService.sendMessage({
          receiverId: userId,
          text: trimmed,
          senderId: currentUserId,
          clientMessageId: localId,
          replyTo,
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

  /** Upload progress of one pending message; skipped when the value did not change. */
  const setUploadProgress = useCallback((messageId: string, percent: number) => {
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === messageId);
      if (idx === -1 || prev[idx].status !== 'sending' || prev[idx].uploadProgress === percent) return prev;
      const copy = prev.slice();
      copy[idx] = { ...prev[idx], uploadProgress: percent };
      return copy;
    });
  }, []);

  const sendMediaMessage = useCallback(
    async (params: {
      uri: string;
      name: string;
      mimeType?: string;
      size?: number;
      messageType: MessageType;
      caption?: string;
      replyTo?: ReplyRef;
    }) => {
      if (!userId) return;

      const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMsg: Message = {
        id: localId,
        clientMessageId: localId,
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
        localUri: params.uri,
        uploadProgress: 0,
        ...(params.replyTo ? { replyTo: params.replyTo } : null),
      };

      // Optimistic update: render message with local media preview immediately
      hydratedRef.current = true;
      setMessages((prev) => [...prev, optimisticMsg]);

      try {
        const uploaded = await mediaService.uploadFile(params.uri, params.name, params.mimeType, {
          size: params.size,
          onProgress: (percent) => setUploadProgress(localId, percent),
        });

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
          mediaKey: uploaded.mediaKey,
          mediaMime: uploaded.mediaMime,
          replyTo: params.replyTo,
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === localId
              ? {
                  ...m,
                  id: sent.id || m.id,
                  status: m.status === 'sending' ? 'sent' : m.status,
                  timestamp: sent.timestamp || m.timestamp,
                  attachmentUrl: sent.attachmentUrl || uploaded.fileUrl,
                  messageType: sent.messageType || uploaded.messageType || params.messageType,
                  mediaKey: uploaded.mediaKey,
                  mediaMime: uploaded.mediaMime,
                  uploadProgress: undefined,
                }
              : m
          )
        );
      } catch (err) {
        console.error('Failed to send media message:', err);
        setMessages((prev) =>
          prev.map((m) => (m.id === localId ? { ...m, status: 'failed', uploadProgress: undefined } : m))
        );
      }
    },
    [userId, currentUserId, setUploadProgress]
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
        let finalKey = failedMessage.mediaKey;
        let finalMime = failedMessage.mediaMime;

        // If it's a media message whose upload failed previously
        if (isDeviceUri(failedMessage.attachmentUrl)) {
          const uploaded = await mediaService.uploadFile(
            failedMessage.attachmentUrl!,
            failedMessage.attachmentName || `photo_${Date.now()}.jpg`,
            undefined,
            {
              size: failedMessage.attachmentSize,
              onProgress: (percent) => setUploadProgress(failedMessage.id, percent),
            }
          );
          finalUrl = uploaded.fileUrl;
          finalName = uploaded.fileName;
          finalSize = uploaded.fileSize;
          finalType = uploaded.messageType || finalType;
          finalKey = uploaded.mediaKey;
          finalMime = uploaded.mediaMime;
        }

        const { localUri: _localUri, uploadProgress: _progress, ...wireMessage } = failedMessage;
        const sent = await chatService.retrySendMessage({
          ...wireMessage,
          attachmentUrl: finalUrl,
          attachmentName: finalName,
          attachmentSize: finalSize,
          messageType: finalType,
          mediaKey: finalKey,
          mediaMime: finalMime,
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
                  mediaKey: finalKey,
                  mediaMime: finalMime,
                  localUri: m.localUri ?? (isDeviceUri(failedMessage.attachmentUrl) ? failedMessage.attachmentUrl : undefined),
                  uploadProgress: undefined,
                }
              : m
          )
        );
      } catch (err) {
        console.error('Failed to retry message:', err);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === failedMessage.id ? { ...m, status: 'failed', uploadProgress: undefined } : m
          )
        );
      }
    },
    [userId, setUploadProgress]
  );

  const editMessage = useCallback(
    async (messageId: string, newText: string) => {
      const trimmed = newText.trim();
      if (!messageId || !trimmed) return;

      const previousMessages = messagesRef.current;
      const originalIndex = previousMessages.findIndex((m) => m.id === messageId);
      const originalMessage = previousMessages[originalIndex];
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, text: trimmed, isEdited: true, updatedAt: new Date().toISOString() }
            : m
        )
      );

      try {
        const updated = await chatService.editMessage(
          messageId,
          trimmed,
          userId,
          false,
          originalMessage?.mediaKey
            ? { key: originalMessage.mediaKey, mime: originalMessage.mediaMime }
            : undefined,
          originalMessage?.replyTo
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? { ...m, ...updated, text: trimmed, isEdited: true, clientMessageId: m.clientMessageId ?? updated.clientMessageId }
              : m
          )
        );
      } catch (err) {
        if (originalMessage) setMessages((prev) => restoreMessage(prev, originalMessage, originalIndex));
        throw err;
      }
    },
    [userId]
  );

  const deleteMessage = useCallback(
    async (messageId: string, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE') => {
      if (!messageId) return;

      const previousMessages = messagesRef.current;
      const originalIndex = previousMessages.findIndex((m) => m.id === messageId);
      const originalMessage = previousMessages[originalIndex];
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
            prev.map((m) =>
              m.id === messageId
                ? { ...m, ...deleted, isDeleted: true, clientMessageId: m.clientMessageId ?? deleted.clientMessageId }
                : m
            )
          );
        }
      } catch (err) {
        if (originalMessage) setMessages((prev) => restoreMessage(prev, originalMessage, originalIndex));
        throw err;
      }
    },
    []
  );

  /**
   * Reacts to a message with an emoji (WhatsApp-style: one reaction per person; the same emoji again
   * removes it). Shown immediately, then replaced by the server's version, which also reaches the
   * other person over the WebSocket. Restored if the server refuses.
   */
  const reactToMessage = useCallback(
    async (messageId: string, emoji: string) => {
      const me = normalizePhone(currentUserId);
      if (!messageId || !me || messageId.startsWith('local-') || messageId.startsWith('temp-')) return;

      const target = messagesRef.current.find((m) => m.id === messageId);
      if (!target || target.isDeleted) return;
      const previous = target.reactions ?? null;

      const next: Record<string, string> = { ...(previous || {}) };
      if (next[me] === emoji) delete next[me];
      else next[me] = emoji;

      const setReactions = (reactions: Record<string, string> | null) =>
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? { ...m, reactions: reactions && Object.keys(reactions).length > 0 ? reactions : undefined }
              : m
          )
        );

      setReactions(next);
      try {
        setReactions(await chatService.reactToMessage(messageId, emoji));
      } catch (err) {
        setReactions(previous);
        throw err;
      }
    },
    [currentUserId]
  );

  /**
   * "Clear chat" for the current user only. The list empties immediately; the server then hides
   * every message of this conversation from this user (the contact keeps their copy), so it stays
   * cleared after refreshes, restarts and on reinstall. Restores the messages and rethrows when the
   * server request fails, so the caller can tell the user.
   */
  const clearConversation = useCallback(async () => {
    if (!userId) return;
    const snapshot = messagesRef.current;

    historyGenerationRef.current += 1;
    syncInFlightRef.current = null; // the next sync must not reuse a pre-clear request
    hydratedRef.current = true;
    setMessages([]);

    try {
      await chatService.clearChat(userId);
    } catch (err) {
      if (isMountedRef.current) {
        // Put the messages back, keeping anything that arrived while the request was in flight.
        setMessages((prev) => (prev.length === 0 ? snapshot : dedupeMessages([...snapshot, ...prev])));
      }
      throw err;
    }

    // Requests started while the clear was in flight may have read the history before it was
    // cleared on the server: invalidate them as well.
    historyGenerationRef.current += 1;
    syncInFlightRef.current = null;
    cacheStore.set(cacheKey, cacheableMessages(messagesRef.current));
    notifyConversationCleared({ contactId: userId });
  }, [userId, cacheKey]);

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
    reactToMessage,
    retryMessage,
    clearConversation,
    refreshMessages: loadData,
  };
}

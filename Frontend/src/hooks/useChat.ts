import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { chatMuteApi, muteTargetFor } from '@/services/chat/chatMuteApi';
import { chatService } from '@/services/chat/chatService';
import { clearConversationPreview, onConversationCleared } from '@/services/chat/conversationEvents';
import { ApiError } from '@/services/api/apiError';
import { CACHE_KEYS, cacheStore } from '@/services/storage/cacheStore';
import { websocketService } from '@/services/websocket/websocketService';
import { User } from '@/types/chat';
import { toEpochMs } from '@/utils/dateUtils';
import { getPreviewText } from '@/utils/messageUtils';
import { toChatRouteId } from '@/utils/chatIds';

/** Recent conversations whose cached messages are pre-loaded into memory for instant open. */
const PREFETCH_CONVERSATIONS = 15;
const PREFETCH_DELAY_MS = 400;
/** Returning to the app refreshes the list, at most this often. */
const FOREGROUND_REFRESH_MIN_INTERVAL_MS = 15_000;
/** A failed load is retried quietly this many times (with these delays) before any error shows. */
const LOAD_RETRY_DELAYS_MS = [1_000, 2_500, 5_000];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Errors worth retrying: offline, timeouts, server hiccups. Not auth or bad-request failures. */
function isTransientError(err: unknown): boolean {
  if (!ApiError.isApiError(err)) return true;
  const status = err.statusCode ?? 0;
  return status === 0 || status === 408 || status === 429 || status >= 500 || err.code === 'INVALID_RESPONSE';
}

export type ChatFilterType = 'all' | 'unread' | 'online';

const last10 = (value?: string | null) => (value || '').replace(/\D/g, '').slice(-10);

const USER_COMPARED_FIELDS: (keyof User)[] = [
  'id',
  'name',
  'mobileNumber',
  'avatar',
  'profileImage',
  'about',
  'isOnline',
  'isTyping',
  'lastMessage',
  'lastMessageTime',
  'unreadCount',
  'isGroup',
  'groupId',
  'memberCount',
  'isMuted',
];

function isSameUser(a: User, b: User): boolean {
  if (a === b) return true;
  for (const field of USER_COMPARED_FIELDS) {
    if ((a[field] ?? null) !== (b[field] ?? null)) return false;
  }
  return true;
}

/** Returns `prev` when every element is identical, so React can skip the update entirely. */
function keepIfUnchanged(prev: User[], next: User[]): User[] {
  if (prev.length !== next.length) return next;
  for (let i = 0; i < prev.length; i++) {
    if (prev[i] !== next[i]) return next;
  }
  return prev;
}

/** True when a direct (non-group) conversation row belongs to the given phone number. */
function isConversationWith(u: User, phone?: string): boolean {
  if (u.isGroup || !phone) return false;
  if (u.id === phone) return true;
  const target = last10(phone);
  return target.length > 0 && last10(u.mobileNumber || u.id) === target;
}

export function useChat() {
  // Render the cached conversation list on the very first frame when it is in memory.
  const [users, setUsers] = useState<User[]>(() => {
    const cached = cacheStore.peek<User[]>(CACHE_KEYS.conversations);
    return Array.isArray(cached) ? cached : [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    // Any cached list, even an empty one (a past load that found no chats), renders at once.
    const cached = cacheStore.peek<User[]>(CACHE_KEYS.conversations);
    return !Array.isArray(cached);
  });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ChatFilterType>('all');

  const isMountedRef = useRef(true);
  /** Set once server data arrived, so a late cache read can never replace fresher data. */
  const hasServerDataRef = useRef(false);
  /** True once state reflects cache or server data; we never persist the initial empty list. */
  const hydratedRef = useRef(Array.isArray(cacheStore.peek<User[]>(CACHE_KEYS.conversations)));
  /** Shared promise of the in-flight fetch: concurrent triggers reuse one set of requests. */
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastFetchAtRef = useRef(0);
  const usersRef = useRef(users);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const fetchUsers = useCallback((): Promise<void> => {
    if (inFlightRef.current) return inFlightRef.current;

    const run = (async () => {
      try {
        chatMuteApi.syncActiveMutes().catch(() => {});
        lastFetchAtRef.current = Date.now();
        // A brief network/server hiccup (timeout, cold start, reconnect) must not end in the
        // "Couldn't load chats" screen: retry quietly a few times before giving up.
        let result: Awaited<ReturnType<typeof chatService.getConversations>> | null = null;
        for (let attempt = 0; ; attempt++) {
          try {
            result = await chatService.getConversations();
            break;
          } catch (err) {
            if (!isMountedRef.current) return;
            if (attempt >= LOAD_RETRY_DELAYS_MS.length || !isTransientError(err)) throw err;
            await sleep(LOAD_RETRY_DELAYS_MS[attempt]);
            if (!isMountedRef.current) return;
          }
        }
        const { users: data, groupsLoaded, blockedLoaded } = result;
        if (!isMountedRef.current) return;
        hasServerDataRef.current = true;
        hydratedRef.current = true;
        setUsers((prev) => {
          const prevMap = new Map(prev.map((u) => [u.id, u]));
          // When an optional part failed to load, keep its rows from the last known list rather
          // than making those conversations disappear until the next successful refresh.
          const nextIds = new Set(data.map((u) => u.id));
          const carriedOver = prev.filter(
            (u) => !nextIds.has(u.id) && (u.isGroup ? !groupsLoaded : !blockedLoaded)
          );
          const fresh = data.map((u) => {
            const existing = prevMap.get(u.id);
            const isMuted = chatMuteApi.isChatMutedLocally(muteTargetFor(u));
            // Keep a live (WebSocket) preview that is newer than the server snapshot.
            const keepLocalPreview =
              !!existing?.lastMessage &&
              toEpochMs(existing.lastMessageTime) > toEpochMs(u.lastMessageTime);
            const merged: User = {
              ...u,
              isMuted,
              lastMessage: keepLocalPreview ? existing!.lastMessage : u.lastMessage || existing?.lastMessage,
              lastMessageTime: keepLocalPreview
                ? existing!.lastMessageTime
                : u.lastMessageTime || existing?.lastMessageTime,
              isOnline: existing?.isOnline ?? u.isOnline,
              unreadCount: existing?.unreadCount ?? u.unreadCount,
            };
            // Keep the previous object when nothing changed so its row does not re-render.
            return existing && isSameUser(existing, merged) ? existing : merged;
          });
          const next = carriedOver.length > 0 ? fresh.concat(carriedOver) : fresh;
          return keepIfUnchanged(prev, next);
        });
        setError(null);
      } catch {
        if (!isMountedRef.current) return;
        // Keep showing the last known conversations (or the known-empty list from an earlier
        // successful load). Only show the error state when nothing has ever loaded.
        if (usersRef.current.length === 0 && !hydratedRef.current) {
          setError('Unable to load conversations. Please check your connection and try again.');
        }
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    })().finally(() => {
      inFlightRef.current = null;
    });

    inFlightRef.current = run;
    return run;
  }, []);

  // "Clear chat" in a conversation removes its preview and unread badge here immediately.
  useEffect(
    () =>
      onConversationCleared((target) => {
        setUsers((prev) => clearConversationPreview(prev, target));
      }),
    []
  );

  // Persist the conversation list for instant start-up (debounced inside cacheStore).
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (cacheStore.peek<User[]>(CACHE_KEYS.conversations) === users) return; // already cached
    cacheStore.set(CACHE_KEYS.conversations, users);
  }, [users]);

  useEffect(() => {
    isMountedRef.current = true;

    // Disk cache hydration when it was not already in memory. Never overrides server data.
    if (!hydratedRef.current) {
      cacheStore
        .get<User[]>(CACHE_KEYS.conversations)
        .then((cached) => {
          if (!isMountedRef.current || hasServerDataRef.current) return;
          if (Array.isArray(cached)) {
            hydratedRef.current = true;
            if (cached.length > 0) setUsers((prev) => (prev.length === 0 ? cached : prev));
            setLoading(false);
          }
        })
        .catch(() => {});
    }

    fetchUsers();

    // Subscribe to status changes
    const unsubStatus = chatService.subscribeToStatus(({ userId, isOnline }) => {
      if (!isMountedRef.current) return;
      setUsers((prev) =>
        keepIfUnchanged(
          prev,
          prev.map((u) => (u.id === userId && u.isOnline !== isOnline ? { ...u, isOnline } : u))
        )
      );
    });

    // Subscribe to new messages to update last message preview and ordering
    const unsubMessages = chatService.subscribeToMessages((msg) => {
      if (!isMountedRef.current) return;
      // "Delete for me" only hides the message locally; it is not a new preview.
      if (msg.deleteType === 'FOR_ME' || msg.status === 'deleted_for_me') return;
      const preview = getPreviewText(msg);
      // Frames without displayable content must never blank an existing preview.
      if (!preview) return;
      if (msg.groupId) {
        const isKnownGroup = usersRef.current.some(
          (u) => u.groupId === msg.groupId || u.id === `group-${msg.groupId}`
        );
        if (!isKnownGroup) {
          // New group not yet in list; refresh list to show it
          fetchUsers();
          return;
        }
        setUsers((prev) =>
          keepIfUnchanged(
            prev,
            prev.map((u) =>
              (u.groupId === msg.groupId || u.id === `group-${msg.groupId}`) &&
              (u.lastMessage !== preview || u.lastMessageTime !== msg.timestamp)
                ? { ...u, lastMessage: preview, lastMessageTime: msg.timestamp }
                : u
            )
          )
        );
      } else {
        // Message ids from the server are normalised (10 digits) while list ids keep their
        // original format ("+91..."), so match on the phone number rather than exact strings.
        setUsers((prev) =>
          keepIfUnchanged(
            prev,
            prev.map((u) => {
              if (!isConversationWith(u, msg.senderId) && !isConversationWith(u, msg.receiverId)) return u;
              // The row's contact is the receiver when the viewer sent it (call entries are
              // worded from the viewer's side).
              const rowPreview = isConversationWith(u, msg.receiverId) ? getPreviewText(msg, true) : preview;
              return u.lastMessage !== rowPreview || u.lastMessageTime !== msg.timestamp
                ? { ...u, lastMessage: rowPreview, lastMessageTime: msg.timestamp }
                : u;
            })
          )
        );
      }
    });

    // Subscribe to connection changes (e.g. friend request accepted)
    const unsubConnections = websocketService.subscribeToConnections((event) => {
      if (!isMountedRef.current) return;
      if (event.status === 'ACCEPTED' || event.status === 'REJECTED' || event.status === 'BLOCKED') {
        fetchUsers();
      }
    });

    // Refresh after the socket reconnects (anything missed while it was down)
    const unsubConnectionState = websocketService.onConnectionChange((connected) => {
      // Also recovers a first load that failed while the connection was down.
      if (connected && isMountedRef.current) {
        fetchUsers();
      }
    });

    // Keep mute icons in sync when a chat is muted/unmuted from the chat screen.
    const unsubMutes = chatMuteApi.subscribe(() => {
      if (!isMountedRef.current) return;
      setUsers((prev) =>
        keepIfUnchanged(
          prev,
          prev.map((u) => {
            const isMuted = chatMuteApi.isChatMutedLocally(muteTargetFor(u));
            return Boolean(u.isMuted) === isMuted ? u : { ...u, isMuted };
          })
        )
      );
    });

    // Returning to the app: pick up conversations that changed while it was in the background
    // (and recover from a failed load) without waiting for a manual pull-to-refresh.
    const appStateSub = AppState.addEventListener('change', (next) => {
      if (
        next === 'active' &&
        isMountedRef.current &&
        Date.now() - lastFetchAtRef.current >= FOREGROUND_REFRESH_MIN_INTERVAL_MS
      ) {
        fetchUsers();
      }
    });

    return () => {
      isMountedRef.current = false;
      appStateSub.remove();
      unsubStatus();
      unsubMessages();
      unsubConnections();
      unsubConnectionState();
      unsubMutes();
    };
  }, [fetchUsers]);

  /** Pull-to-refresh: shows the refresh spinner. */
  const refreshUsers = useCallback(async () => {
    setRefreshing(true);
    await fetchUsers();
  }, [fetchUsers]);

  /** Background refresh (e.g. returning to the tab): updates the list without a spinner. */
  const refreshUsersSilently = useCallback(async () => {
    await fetchUsers();
  }, [fetchUsers]);

  const unreadCountTotal = useMemo(
    () => users.filter((u) => (u.unreadCount ?? 0) > 0).length,
    [users]
  );

  const onlineCountTotal = useMemo(
    () => users.filter((u) => u.isOnline).length,
    [users]
  );

  // 1. Sort conversations by latest message timestamp descending (timestamps parsed once each)
  const sortedUsers = useMemo(() => {
    return users
      .map((u) => ({ u, t: toEpochMs(u.lastMessageTime) }))
      .sort((a, b) => b.t - a.t)
      .map((entry) => entry.u);
  }, [users]);

  // Warm the in-memory cache of the most recent conversations while the list is on screen, so
  // opening one renders its messages on the first frame instead of showing a loading state.
  // Runs once per conversation, in the background, after the list has settled.
  const prefetchedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const timer = setTimeout(() => {
      sortedUsers.slice(0, PREFETCH_CONVERSATIONS).forEach((u) => {
        const keys = u.isGroup && u.groupId
          ? [CACHE_KEYS.messages(`group-${u.groupId}`), CACHE_KEYS.groupDetails(u.groupId)]
          : [CACHE_KEYS.messages(toChatRouteId(u.id))];
        keys.forEach((key) => {
          if (prefetchedRef.current.has(key) || cacheStore.peek(key) !== undefined) return;
          prefetchedRef.current.add(key);
          cacheStore.get(key).catch(() => {});
        });
      });
    }, PREFETCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [sortedUsers]);

  const filteredUsers = useMemo(() => {
    const list = sortedUsers;
    const q = searchQuery.toLowerCase().trim();

    // 2. Filter by status pill (unread / online / all)
    // Only apply pill filters if user is NOT actively typing a search query
    if (!q) {
      if (activeFilter === 'unread') {
        return list.filter((u) => (u.unreadCount ?? 0) > 0);
      } else if (activeFilter === 'online') {
        return list.filter((u) => u.isOnline);
      }
      return list;
    }

    // 3. Search matches the contact or group name only (never message text, phone or about).
    return list.filter((u) => (u.name || '').toLowerCase().includes(q));
  }, [sortedUsers, searchQuery, activeFilter]);

  return {
    users,
    filteredUsers,
    loading,
    refreshing,
    error,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    unreadCountTotal,
    onlineCountTotal,
    refreshUsers,
    refreshUsersSilently,
  };
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import { chatService } from '@/services/chat/chatService';
import { storageService } from '@/services/storage/storageService';
import { websocketService } from '@/services/websocket/websocketService';
import { User } from '@/types/chat';

const CHATS_CACHE_KEY = 'chat_conversations_cache_v1';

export type ChatFilterType = 'all' | 'unread' | 'online';

export function useChat() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ChatFilterType>('all');

  const fetchUsers = useCallback(async () => {
    try {
      chatMuteApi.syncActiveMutes().catch(() => {});
      const data = await chatService.getUsers();
      setUsers((prev) => {
        const prevMap = new Map(prev.map((u) => [u.id, u]));
        const next = data.map((u) => {
          const existing = prevMap.get(u.id);
          const isMuted = chatMuteApi.isChatMutedLocally(u.mobileNumber || u.id || u.groupId);
          return {
            ...u,
            isMuted: isMuted ?? existing?.isMuted,
            lastMessage: u.lastMessage || existing?.lastMessage,
            lastMessageTime: u.lastMessageTime || existing?.lastMessageTime,
            isOnline: existing?.isOnline ?? u.isOnline,
            unreadCount: existing?.unreadCount ?? u.unreadCount,
          };
        });
        storageService.setItem(CHATS_CACHE_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
      setError(null);
    } catch {
      setError('Unable to load conversations. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    // Hydrate cached conversations immediately (0ms) while fetching fresh data in background
    storageService
      .getItem(CHATS_CACHE_KEY)
      .then((cached) => {
        if (!isMounted || !cached) return;
        const parsed = JSON.parse(cached) as User[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setUsers(parsed);
          setLoading(false);
        }
      })
      .catch(() => {});

    fetchUsers();

    // Subscribe to status changes
    const unsubStatus = chatService.subscribeToStatus(({ userId, isOnline }) => {
      if (!isMounted) return;
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isOnline } : u))
      );
    });

    // Subscribe to new messages to update last message preview, unread counts, and sort
    const unsubMessages = chatService.subscribeToMessages((msg) => {
      if (!isMounted) return;
      if (msg.groupId) {
        setUsers((prev) => {
          const groupIdx = prev.findIndex(
            (u) => u.groupId === msg.groupId || u.id === `group-${msg.groupId}`
          );
          if (groupIdx === -1) {
            // New group not yet in list; refresh list to show it
            fetchUsers();
            return prev;
          }
          return prev.map((u, idx) =>
            idx === groupIdx
              ? {
                  ...u,
                  lastMessage: msg.text,
                  lastMessageTime: msg.timestamp,
                }
              : u
          );
        });
      } else {
        setUsers((prev) =>
          prev.map((u) => {
            if (u.id === msg.senderId || u.id === msg.receiverId) {
              return {
                ...u,
                lastMessage: msg.text,
                lastMessageTime: msg.timestamp,
              };
            }
            return u;
          })
        );
      }
    });

    // Subscribe to connection changes (e.g. friend request accepted)
    const unsubConnections = websocketService.subscribeToConnections((event) => {
      if (!isMounted) return;
      if (event.status === 'ACCEPTED' || event.status === 'REJECTED' || event.status === 'BLOCKED') {
        fetchUsers();
      }
    });

    return () => {
      isMounted = false;
      unsubStatus();
      unsubMessages();
      unsubConnections();
    };
  }, [fetchUsers]);

  const refreshUsers = useCallback(async () => {
    setRefreshing(true);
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

  const filteredUsers = useMemo(() => {
    // 1. Sort conversations by latest message timestamp descending
    let list = [...users].sort((a, b) => {
      const timeA = a.lastMessageTime ? new Date(a.lastMessageTime).getTime() : 0;
      const timeB = b.lastMessageTime ? new Date(b.lastMessageTime).getTime() : 0;
      return timeB - timeA;
    });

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

    // 3. Ultra-resilient search filtering across names, numbers, group details, and messages
    const qDigits = q.replace(/\D/g, '');

    return list.filter((u) => {
      const name = (u.name || '').toLowerCase();
      const phone = (u.mobileNumber || u.id || '').toLowerCase();
      const phoneDigits = phone.replace(/\D/g, '');
      const lastMsg = (u.lastMessage || '').toLowerCase();
      const about = (u.about || '').toLowerCase();

      // Check name direct substring
      if (name.includes(q)) return true;

      // Check individual words in contact name (e.g. "harinath" in "vadla harinath")
      const words = name.split(/\s+/);
      if (words.some((w) => w.startsWith(q))) return true;

      // Check group keyword or group description
      if (u.isGroup) {
        if (q === 'group' || q === 'groups' || about.includes(q)) return true;
        if (u.groupId && u.groupId.toLowerCase().includes(q)) return true;
      }

      // Check phone string match
      if (phone.includes(q)) return true;

      // Check phone pure digits (handles spaces, +91, 10-digit, or international format)
      if (qDigits.length > 0) {
        if (phoneDigits.includes(qDigits) || qDigits.includes(phoneDigits)) return true;
        if (
          qDigits.length >= 10 &&
          phoneDigits.length >= 10 &&
          qDigits.slice(-10) === phoneDigits.slice(-10)
        ) {
          return true;
        }
      }

      // Check recent message text
      if (lastMsg.includes(q)) return true;

      return false;
    });
  }, [users, searchQuery, activeFilter]);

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
  };
}

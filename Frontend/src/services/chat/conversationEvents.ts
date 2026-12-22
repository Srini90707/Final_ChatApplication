import { CACHE_KEYS, cacheStore } from '@/services/storage/cacheStore';
import { User } from '@/types/chat';
import { normalizePhone } from '@/utils/messageReconcile';

/** Identifies one conversation in the chat list: a 1:1 contact or a group. */
export type ConversationTarget = { contactId: string } | { groupId: string };

type ClearedListener = (target: ConversationTarget) => void;

const clearedListeners = new Set<ClearedListener>();

const matchesTarget = (u: User, target: ConversationTarget): boolean => {
  if ('groupId' in target) {
    return !!u.isGroup && (u.groupId === target.groupId || u.id === `group-${target.groupId}`);
  }
  if (u.isGroup) return false;
  if (u.id === target.contactId) return true;
  const wanted = normalizePhone(target.contactId);
  return wanted.length > 0 && normalizePhone(u.mobileNumber || u.id) === wanted;
};

/**
 * Removes the message preview and unread badge of a cleared conversation. The conversation stays
 * in the list (in its current position), as in WhatsApp. Returns the same array when nothing changed.
 */
export function clearConversationPreview(users: User[], target: ConversationTarget): User[] {
  let changed = false;
  const next = users.map((u) => {
    if (!matchesTarget(u, target) || (!u.lastMessage && !u.unreadCount)) return u;
    changed = true;
    return { ...u, lastMessage: '', unreadCount: 0 };
  });
  return changed ? next : users;
}

/**
 * Called after the server confirmed a "Clear chat". Updates the persisted conversation list (so
 * the preview is gone even if the chat list is not mounted) and notifies a mounted chat list.
 */
export function notifyConversationCleared(target: ConversationTarget): void {
  const patchCache = (cached: User[] | undefined) => {
    if (!Array.isArray(cached)) return;
    const updated = clearConversationPreview(cached, target);
    if (updated !== cached) cacheStore.set(CACHE_KEYS.conversations, updated);
  };
  const inMemory = cacheStore.peek<User[]>(CACHE_KEYS.conversations);
  if (inMemory !== undefined) {
    patchCache(inMemory);
  } else {
    // Only on disk: the chat list would otherwise restore the old preview on next start-up.
    cacheStore
      .get<User[]>(CACHE_KEYS.conversations)
      .then(patchCache)
      .catch(() => {});
  }
  clearedListeners.forEach((listener) => {
    try {
      listener(target);
    } catch {}
  });
}

export function onConversationCleared(listener: ClearedListener): () => void {
  clearedListeners.add(listener);
  return () => {
    clearedListeners.delete(listener);
  };
}

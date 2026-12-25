import { Message } from '@/types/chat';
import { toEpochMs } from './dateUtils';
import { getMessageKey } from './messageUtils';

/**
 * Pure helpers that merge message lists while preserving object identity.
 *
 * Rendering cost in the chat screen is driven by object identity: a memoized bubble re-renders
 * only when its `message` object changes. These helpers therefore
 *  - return the SAME array when nothing changed (React bails out entirely), and
 *  - reuse the previous object for every message whose content is unchanged,
 * so a refresh that brings one new message re-renders one bubble, not the whole list.
 */

export const normalizePhone = (val?: string | null) => (val || '').replace(/\D/g, '').slice(-10);

const COMPARED_FIELDS: (keyof Message)[] = [
  'id',
  'clientMessageId',
  'senderId',
  'receiverId',
  'groupId',
  'text',
  'timestamp',
  'status',
  'messageType',
  'attachmentUrl',
  'attachmentName',
  'attachmentSize',
  'mediaKey',
  'mediaMime',
  'isEdited',
  'isDeleted',
  'updatedAt',
  'deleteType',
  'localUri',
  'uploadProgress',
];

/**
 * Carries client-only fields of the previous copy of a message onto its server version, so the
 * sender's bubble keeps playing the local file instead of re-downloading the upload.
 */
function withLocalFields(existing: Message | undefined, next: Message): Message {
  if (!existing) return next;
  const needsClientId = !!existing.clientMessageId && !next.clientMessageId;
  const needsLocalUri = !!existing.localUri && !next.localUri && !next.isDeleted;
  // A reply stays a reply: an update whose text could not carry it (e.g. one sent by an older app
  // version, or a status/reaction frame) must not drop the quote.
  const needsReply = !!existing.replyTo && !next.replyTo && !next.isDeleted;
  if (!needsClientId && !needsLocalUri && !needsReply) return next;
  return {
    ...next,
    ...(needsClientId ? { clientMessageId: existing.clientMessageId } : null),
    ...(needsLocalUri ? { localUri: existing.localUri } : null),
    ...(needsReply ? { replyTo: existing.replyTo } : null),
  };
}

/** Reaction maps are equal when they hold the same user -> emoji pairs (empty equals none). */
function sameReactions(a?: Record<string, string> | null, b?: Record<string, string> | null): boolean {
  const ka = a ? Object.keys(a) : [];
  const kb = b ? Object.keys(b) : [];
  if (ka.length !== kb.length) return false;
  return ka.every((k) => a![k] === b?.[k]);
}

/** Field-level equality; null and undefined are treated as equal (REST vs WebSocket payloads). */
export function isSameMessage(a: Message, b: Message): boolean {
  if (a === b) return true;
  for (const field of COMPARED_FIELDS) {
    if ((a[field] ?? null) !== (b[field] ?? null)) return false;
  }
  return sameReactions(a.reactions, b.reactions);
}

/** Removes duplicates by client id and by server id, keeping the first occurrence. */
export function dedupeMessages(list: Message[]): Message[] {
  const result: Message[] = [];
  const seenIds = new Set<string>();
  const seenClientIds = new Set<string>();

  for (const m of list) {
    if (m.clientMessageId && seenClientIds.has(m.clientMessageId)) continue;
    if (m.id && seenIds.has(m.id)) continue;
    if (m.clientMessageId) seenClientIds.add(m.clientMessageId);
    if (m.id) seenIds.add(m.id);
    result.push(m);
  }
  return result.length === list.length ? list : result;
}

/** Stable chronological sort. Returns the input array when it is already ordered. */
export function sortChronologically(list: Message[]): Message[] {
  let ordered = true;
  for (let i = 1; i < list.length; i++) {
    if (toEpochMs(list[i - 1].timestamp) > toEpochMs(list[i].timestamp)) {
      ordered = false;
      break;
    }
  }
  if (ordered) return list;
  return list
    .map((m, index) => ({ m, index, t: toEpochMs(m.timestamp) }))
    .sort((a, b) => a.t - b.t || a.index - b.index)
    .map((entry) => entry.m);
}

function sameArray(a: Message[], b: Message[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Merges an authoritative server snapshot into the current list.
 *
 * - Server messages win, but an unchanged message keeps its previous object.
 * - The client id of a previously optimistic message is carried over, so its list key is stable.
 * - Local-only messages are kept when they are still pending (sending/failed) or newer than the
 *   snapshot (e.g. delivered over WebSocket while the request was in flight).
 */
export function reconcileServerMessages(prev: Message[], server: Message[]): Message[] {
  const prevByKey = new Map<string, Message>();
  const prevById = new Map<string, Message>();
  for (const m of prev) {
    prevByKey.set(getMessageKey(m), m);
    if (m.clientMessageId) prevByKey.set(m.clientMessageId, m);
    prevById.set(m.id, m);
  }

  const serverKeys = new Set<string>();
  const serverIds = new Set<string>();
  let newestServerTime = 0;
  const merged: Message[] = [];

  for (const incoming of dedupeMessages(server)) {
    const existing =
      prevById.get(incoming.id) ??
      (incoming.clientMessageId ? prevByKey.get(incoming.clientMessageId) : undefined);

    const next = withLocalFields(existing, incoming);

    serverIds.add(next.id);
    serverKeys.add(getMessageKey(next));
    if (next.clientMessageId) serverKeys.add(next.clientMessageId);
    newestServerTime = Math.max(newestServerTime, toEpochMs(next.timestamp));

    merged.push(existing && isSameMessage(existing, next) ? existing : next);
  }

  for (const m of prev) {
    if (serverIds.has(m.id) || serverKeys.has(getMessageKey(m))) continue;
    const isPending = m.status === 'sending' || m.status === 'failed';
    if (isPending || toEpochMs(m.timestamp) > newestServerTime) {
      merged.push(m);
    }
  }

  const result = sortChronologically(merged);
  return sameArray(result, prev) ? prev : result;
}

/**
 * Applies one real-time message (new, edited, deleted or an echo of our own send) to the list.
 * Matching rules are the same as before: server id, client id, or — for our own echo — the
 * oldest matching optimistic message of the same type and text.
 */
export function applyIncomingMessage(prev: Message[], msg: Message, currentUserId?: string): Message[] {
  if (msg.deleteType === 'FOR_ME' || msg.status === 'deleted_for_me') {
    const filtered = prev.filter((m) => m.id !== msg.id);
    return filtered.length === prev.length ? prev : filtered;
  }

  const isOwnEcho = normalizePhone(msg.senderId) === normalizePhone(currentUserId);
  const msgType = msg.messageType || 'text';

  const idx = prev.findIndex(
    (m) =>
      m.id === msg.id ||
      (Boolean(m.clientMessageId) && Boolean(msg.clientMessageId) && m.clientMessageId === msg.clientMessageId) ||
      (isOwnEcho &&
        (m.status === 'sending' || m.id.startsWith('temp-') || m.id.startsWith('local-')) &&
        (m.messageType || 'text') === msgType &&
        (m.text === msg.text || msgType !== 'text'))
  );

  if (idx === -1) {
    // An edit or delete of a message this list does not hold (e.g. one removed by "Clear chat")
    // must not bring it back.
    if (msg.isEdited || msg.isDeleted || msg.deleteType || msg.status === 'deleted') {
      return prev;
    }
    return [...prev, msg];
  }

  const existing = prev[idx];
  const next = withLocalFields(existing, msg);

  if (isSameMessage(existing, next)) {
    return prev;
  }
  const copy = prev.slice();
  copy[idx] = next;
  return copy;
}

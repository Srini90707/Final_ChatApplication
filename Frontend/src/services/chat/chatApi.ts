import { previewOfDecryptedText, withDecryptedText } from '@/services/media/mediaEnvelope';
import { API_CONFIG, CHAT_ENDPOINTS, CONNECTION_ENDPOINTS, USER_ENDPOINTS } from '@/config/api';
import { INITIAL_MESSAGES, INITIAL_USERS } from '@/data/mockChatData';
import { apiClient } from '@/services/api/apiClient';
import { ApiError } from '@/services/api/apiError';
import { storageService } from '@/services/storage/storageService';
import { BackendUserDto } from '@/types/auth';
import { Message, User } from '@/types/chat';
import { getPreviewText } from '@/utils/messageUtils';

import { connectionApi } from '@/services/connection/connectionApi';
import { groupApi } from '@/services/group/groupApi';
import { cryptoService } from '@/services/crypto/cryptoService';
import { GROUP_UNREADABLE_TEXT, groupCrypto } from '@/services/crypto/groupCrypto';
import { toImageUri } from '@/utils/imageUri';

/** A group preview never holds up the chat list: past this it shows as encrypted and updates later. */
const GROUP_PREVIEW_DECRYPT_TIMEOUT_MS = 1500;

function decryptGroupPreview(raw: string, groupId: string): Promise<string> {
  return Promise.race([
    groupCrypto.decrypt(raw, groupId).catch(() => GROUP_UNREADABLE_TEXT),
    new Promise<string>((resolve) => setTimeout(() => resolve(GROUP_UNREADABLE_TEXT), GROUP_PREVIEW_DECRYPT_TIMEOUT_MS)),
  ]);
}

/**
 * ChatApi handles REST transport for conversations, chat creation and message persistence.
 */
export interface ConversationsResult {
  users: User[];
  /** False when the groups request failed: previously known group rows should be kept. */
  groupsLoaded: boolean;
  /** False when the blocked-users request failed: previously known direct rows should be kept. */
  blockedLoaded: boolean;
}

class ChatApi {
  private users: User[] = [...INITIAL_USERS];
  private messages: Record<string, Message[]> = { ...INITIAL_MESSAGES };

  async fetchUsers(): Promise<User[]> {
    return (await this.fetchConversations()).users;
  }

  /**
   * Builds the Chats list. `groupsLoaded` / `blockedLoaded` are false when that optional part could
   * not be fetched, so the caller can keep those rows from its last known list instead of dropping
   * them. Throws when the core part (accepted friends) fails or is invalid.
   */
  async fetchConversations(): Promise<ConversationsResult> {
    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return { users: [...this.users], groupsLoaded: true, blockedLoaded: true };
    }

    const session = await storageService.getAuthSession();
    let currentUserNumber = session?.user?.mobileNumber || session?.user?.id;

    if (!currentUserNumber || !/\d{5,}/.test(currentUserNumber)) {
      if (session?.token) {
        try {
          const parts = session.token.split('.');
          if (parts.length >= 2) {
            const base64Url = parts[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const jsonPayload = decodeURIComponent(
              atob(base64)
                .split('')
                .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
            );
            const decoded = JSON.parse(jsonPayload);
            currentUserNumber = decoded.sub || decoded.number || currentUserNumber;
          }
        } catch {}
      }
    }

    const isCurrentUser = (num?: string) => {
      if (!num || !currentUserNumber) return false;
      if (num === currentUserNumber) return true;
      const clean1 = num.replace(/\D/g, '');
      const clean2 = currentUserNumber.replace(/\D/g, '');
      if (clean1 && clean2 && clean1 === clean2) return true;
      if (clean1.length >= 10 && clean2.length >= 10 && clean1.slice(-10) === clean2.slice(-10)) return true;
      return false;
    };

    const getPhoneKey = (num?: string) => {
      if (!num) return '';
      const digits = num.replace(/\D/g, '');
      return digits.length >= 10 ? digits.slice(-10) : digits;
    };

    // Fetch accepted friends, custom groups and blocked users concurrently.
    // Note: the Discover endpoint is intentionally NOT requested here. The backend excludes every
    // ACCEPTED (and BLOCKED) connection from Discover, so it can never contribute a conversation,
    // yet it is the most expensive endpoint (loads every user). Friends come from FRIENDS above.
    const [friendsRes, groupsRes, blockedRes, previewsRes] = await Promise.allSettled([
      apiClient.get<BackendUserDto[]>(CONNECTION_ENDPOINTS.FRIENDS, {
        params: currentUserNumber ? { userId: currentUserNumber } : undefined,
      }),
      groupApi.getUserGroups(),
      connectionApi.getBlockedUsers(),
      // Latest message of every 1:1 conversation in one request, so previews and recency order are
      // correct straight after login / reinstall. Optional: older servers without it return [].
      apiClient.get<Message[]>(CHAT_ENDPOINTS.CONVERSATION_PREVIEWS).catch(() => [] as Message[]),
    ]);

    // Friends are the core of the conversation list. If that request failed (offline, timeout,
    // server error), report failure instead of returning a list without friends: the caller then
    // keeps showing the last known conversations rather than replacing them with a partial list.
    if (friendsRes.status === 'rejected') {
      throw friendsRes.reason;
    }
    // A successful reply must be a list. Anything else (empty / garbled body) is a failed load,
    // not "no friends": treating it as empty made the Chats tab show "Your conversations start
    // here" and cached that empty list.
    if (!Array.isArray(friendsRes.value)) {
      throw new ApiError('Unable to load conversations. Please try again.', 0, 'INVALID_RESPONSE');
    }
    const groupsLoaded = groupsRes.status === 'fulfilled' && Array.isArray(groupsRes.value);
    const blockedLoaded = blockedRes.status === 'fulfilled' && Array.isArray(blockedRes.value);

    const userMap = new Map<string, User>();

    // 1. Process accepted friends from /connection/friends
    if (friendsRes.status === 'fulfilled' && Array.isArray(friendsRes.value)) {
      friendsRes.value.forEach((u) => {
        if (!u || !u.number || isCurrentUser(u.number)) return;
        const key = getPhoneKey(u.number) || u.number;
        userMap.set(key, {
          id: u.number,
          name: u.name,
          mobileNumber: u.number,
          profileImage: u.profileImage,
          avatar: u.profileImage
            ? toImageUri(u.profileImage)
            : undefined,
          isOnline: true,
          unreadCount: 0,
        });
      });
    }

    // 2. Process Custom Multi-User Groups
    if (groupsRes.status === 'fulfilled' && Array.isArray(groupsRes.value)) {
      // Group previews are decrypted in parallel (keys are cached on the device after first use).
      const groupPreviews = new Map<string, string>();
      await Promise.all(
        groupsRes.value
          .filter((g) => g?.id && g.lastMessage && cryptoService.isEncrypted(g.lastMessage))
          .map(async (g) => {
            groupPreviews.set(g.id, previewOfDecryptedText(await decryptGroupPreview(g.lastMessage as string, g.id)));
          })
      );
      groupsRes.value.forEach((g) => {
        if (!g || !g.id) return;
        userMap.set(`group-${g.id}`, {
          id: `group-${g.id}`,
          groupId: g.id,
          isGroup: true,
          name: g.name,
          about: g.description || undefined,
          profileImage: g.groupImage || undefined,
          avatar: g.groupImage
            ? toImageUri(g.groupImage)
            : undefined,
          isOnline: true,
          unreadCount: 0,
          memberCount: g.memberCount,
          lastMessage: g.lastMessage
            ? (groupPreviews.get(g.id) ?? g.lastMessage)
            : undefined,
          lastMessageTime: g.lastMessageTime || g.updatedAt || g.createdAt,
        });
      });
    }

    // 3. Process blocked users to ensure conversations remain visible in the Chats list
    if (blockedRes.status === 'fulfilled' && Array.isArray(blockedRes.value)) {
      blockedRes.value.forEach((u: BackendUserDto) => {
        if (!u || !u.number || isCurrentUser(u.number)) return;
        const key = getPhoneKey(u.number) || u.number;
        if (!userMap.has(key)) {
          userMap.set(key, {
            id: u.number,
            name: u.name,
            mobileNumber: u.number,
            profileImage: u.profileImage,
            avatar: u.profileImage
              ? toImageUri(u.profileImage)
              : undefined,
            isOnline: false,
            unreadCount: 0,
          });
        }
      });
    }

    // 4. Direct-conversation previews (decrypted; shared keys are cached, so this is cheap)
    if (previewsRes.status === 'fulfilled' && Array.isArray(previewsRes.value) && previewsRes.value.length > 0) {
      await Promise.all(
        previewsRes.value.map(async (msg) => {
          if (!msg || msg.groupId) return;
          const partner = isCurrentUser(msg.senderId) ? msg.receiverId : msg.senderId;
          const entry = userMap.get(getPhoneKey(partner));
          if (!entry || entry.isGroup) return;
          let text = msg.text;
          if (text && cryptoService.isEncrypted(text)) {
            try {
              text = previewOfDecryptedText(
                await cryptoService.decryptTextMessage(text, partner || entry.id, currentUserNumber)
              );
            } catch {
              return; // Never show ciphertext as a preview
            }
          }
          const preview = getPreviewText({ ...msg, text }, isCurrentUser(msg.senderId));
          if (preview && !cryptoService.isEncrypted(preview)) {
            entry.lastMessage = preview;
            entry.lastMessageTime = msg.timestamp;
          }
        })
      );
    }

    return { users: Array.from(userMap.values()), groupsLoaded, blockedLoaded };
  }

  async fetchUserById(userId: string): Promise<User | null> {
    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const user = this.users.find((u) => u.id === userId);
      return user ? { ...user } : null;
    }

    try {
      const u = await apiClient.get<BackendUserDto>(`${USER_ENDPOINTS.GET_USER_BY_ID}/${encodeURIComponent(userId)}`);
      if (u) {
        return {
          id: u.number,
          name: u.name,
          mobileNumber: u.number,
          profileImage: u.profileImage,
          avatar: u.profileImage
            ? toImageUri(u.profileImage)
            : undefined,
          isOnline: true,
          unreadCount: 0,
        };
      }
    } catch {}

    // Resilient fallback: lookup user by phone in discover list
    try {
      const targetDigits = userId.replace(/\D/g, '');
      // Server-side search for this one number (the whole user list is never downloaded).
      const discoverUsers = (await connectionApi.getDiscoverPage({ query: targetDigits.slice(-10), size: 5 })).content;
      const matched = discoverUsers.find((du) => {
        const d = du.number.replace(/\D/g, '');
        return (
          d === targetDigits ||
          (d.length >= 10 && targetDigits.length >= 10 && d.slice(-10) === targetDigits.slice(-10))
        );
      });
      if (matched) {
        return {
          id: matched.number,
          name: matched.name,
          mobileNumber: matched.number,
          profileImage: matched.profileImage ?? undefined,
          avatar: matched.profileImage
            ? toImageUri(matched.profileImage)
            : undefined,
          isOnline: true,
          unreadCount: 0,
        };
      }
    } catch {}

    return null;
  }

  async fetchMessages(userId: string): Promise<Message[]> {
    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return this.messages[userId] ? [...this.messages[userId]] : [];
    }

    const session = await storageService.getAuthSession();
    let currentNumber = session?.user?.mobileNumber || session?.user?.id;

    if (!currentNumber || !/\d{5,}/.test(currentNumber)) {
      if (session?.token) {
        try {
          const parts = session.token.split('.');
          if (parts.length >= 2) {
            const base64Url = parts[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const jsonPayload = decodeURIComponent(
              atob(base64)
                .split('')
                .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
            );
            const decoded = JSON.parse(jsonPayload);
            currentNumber = decoded.sub || decoded.number || currentNumber;
          }
        } catch {}
      }
    }

    const cleanUserId = userId.trim().startsWith('+')
      ? userId.trim()
      : (userId.trim().length >= 10 ? `+${userId.trim().replace(/^\+/, '')}` : userId.trim());

    const rawMessages = await apiClient.get<Message[]>(`${CHAT_ENDPOINTS.MESSAGES}/${encodeURIComponent(cleanUserId)}`, {
      params: currentNumber ? { currentUser: currentNumber } : undefined,
    });

    if (!Array.isArray(rawMessages)) return [];

    const isMe = (num?: string) => {
      if (!num || !currentNumber) return false;
      if (num === currentNumber) return true;
      const c1 = num.replace(/\D/g, '');
      const c2 = currentNumber.replace(/\D/g, '');
      return (c1 && c2 && c1 === c2) || (c1.length >= 10 && c2.length >= 10 && c1.slice(-10) === c2.slice(-10));
    };

    // Decrypt E2EE messages. Status is normalised to lowercase: the server stores "sent" on save but
    // "READ" after a read receipt, and the UI only recognises the lowercase values.
    return await Promise.all(
      rawMessages.map(async (raw) => {
        const msg = typeof raw.status === 'string' && raw.status !== raw.status.toLowerCase()
          ? { ...raw, status: raw.status.toLowerCase() as Message['status'] }
          : raw;
        if (msg.text && cryptoService.isEncrypted(msg.text)) {
          if (msg.groupId) {
            return withDecryptedText(msg, await groupCrypto.decrypt(msg.text, msg.groupId));
          }
          const partnerNumber = isMe(msg.senderId)
            ? (msg.receiverId || cleanUserId)
            : (msg.senderId || cleanUserId);
          const decrypted = await cryptoService.decryptTextMessage(msg.text, partnerNumber, currentNumber);
          return withDecryptedText(msg, decrypted);
        }
        return msg;
      })
    );
  }

  async postMessage(message: Message): Promise<Message> {
    let payload = message;
    if (message.text && !cryptoService.isEncrypted(message.text)) {
      if (message.groupId) {
        payload = { ...message, text: await groupCrypto.encrypt(message.text, message.groupId) };
      } else if (message.receiverId) {
        const encrypted = await cryptoService.encryptTextMessage(message.text, message.receiverId, message.senderId);
        payload = { ...message, text: encrypted };
      }
    }

    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const receiverKey = payload.receiverId || payload.groupId || 'default';
      if (!this.messages[receiverKey]) {
        this.messages[receiverKey] = [];
      }
      this.messages[receiverKey].push(payload);

      // Update user's last message preview
      const userIdx = this.users.findIndex((u) => u.id === receiverKey);
      if (userIdx !== -1) {
        this.users[userIdx] = {
          ...this.users[userIdx],
          lastMessage: message.text,
          lastMessageTime: payload.timestamp,
        };
      }

      return payload;
    }

    return apiClient.post<Message>(CHAT_ENDPOINTS.MESSAGES, payload);
  }

  async updateMessage(messageId: string, newContent: string): Promise<Message> {
    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 80));
      for (const key of Object.keys(this.messages)) {
        const found = this.messages[key].find((m) => m.id === messageId);
        if (found) {
          found.text = newContent;
          found.isEdited = true;
          found.updatedAt = new Date().toISOString();
          return { ...found };
        }
      }
      throw new Error('Message not found');
    }

    return apiClient.put<Message>(`${CHAT_ENDPOINTS.MESSAGES}/${encodeURIComponent(messageId)}`, {
      text: newContent,
    });
  }

  /** Sets, replaces or (same emoji / empty) removes the current user's reaction on a message. */
  async reactToMessage(messageId: string, emoji: string): Promise<Message> {
    return apiClient.post<Message>(`${CHAT_ENDPOINTS.MESSAGES}/${encodeURIComponent(messageId)}/reactions`, {
      emoji,
    });
  }

  async deleteMessage(messageId: string, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE'): Promise<Message> {
    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 80));
      for (const key of Object.keys(this.messages)) {
        const found = this.messages[key].find((m) => m.id === messageId);
        if (found) {
          if (deleteType === 'FOR_ME') {
            this.messages[key] = this.messages[key].filter((m) => m.id !== messageId);
            return { ...found, deleteType: 'FOR_ME', status: 'deleted' };
          }
          found.text = 'This message was deleted';
          found.isDeleted = true;
          found.status = 'deleted';
          found.attachmentUrl = undefined;
          found.attachmentName = undefined;
          found.attachmentSize = undefined;
          found.updatedAt = new Date().toISOString();
          return { ...found, deleteType: 'FOR_EVERYONE' };
        }
      }
      throw new Error('Message not found');
    }

    const session = await storageService.getAuthSession();
    const userId = session?.user?.mobileNumber || session?.user?.id;

    return apiClient.delete<Message>(`${CHAT_ENDPOINTS.MESSAGES}/${encodeURIComponent(messageId)}`, {
      params: {
        deleteType,
        userId: userId || undefined,
      },
    });
  }

  async markAsRead(userId: string): Promise<void> {
    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      const list = this.messages[userId];
      if (list) {
        list.forEach((msg) => {
          if (msg.senderId === userId && msg.status !== 'read') {
            msg.status = 'read';
          }
        });
      }

      const idx = this.users.findIndex((u) => u.id === userId);
      if (idx !== -1) {
        this.users[idx] = {
          ...this.users[idx],
          unreadCount: 0,
        };
      }
      return;
    }

    try {
      await apiClient.post(`${CHAT_ENDPOINTS.MESSAGES}/${userId}/read`);
    } catch {
      // Ignored if endpoint not implemented on backend
    }
  }

  async deleteMessages(userId: string): Promise<void> {
    if (API_CONFIG.MOCK_AUTH) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      this.messages[userId] = [];
      const idx = this.users.findIndex((u) => u.id === userId);
      if (idx !== -1) {
        this.users[idx] = {
          ...this.users[idx],
          lastMessage: '',
        };
      }
      return;
    }

    await apiClient.delete(CHAT_ENDPOINTS.CLEAR_CONVERSATION(userId));
  }

  // Local helper for simulated replies
  insertIncomingMessage(message: Message): void {
    if (!this.messages[message.senderId]) {
      this.messages[message.senderId] = [];
    }
    this.messages[message.senderId].push(message);

    const idx = this.users.findIndex((u) => u.id === message.senderId);
    if (idx !== -1) {
      this.users[idx] = {
        ...this.users[idx],
        lastMessage: message.text,
        lastMessageTime: message.timestamp,
      };
    }
  }
}

export const chatApi = new ChatApi();

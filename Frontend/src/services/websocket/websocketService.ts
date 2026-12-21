import { AppState, AppStateStatus } from 'react-native';
import { API_CONFIG } from '@/config/api';
import { serverConfigService } from '@/services/config/serverConfigService';
import { storageService } from '@/services/storage/storageService';
import { Message, MessageStatus } from '@/types/chat';
import { ConnectionDto } from '@/types/connection';
import { cryptoService } from '../crypto/cryptoService';

export type MessageCallback = (message: Message) => void;
export type TypingCallback = (payload: { userId: string; isTyping: boolean }) => void;
export type StatusChangeCallback = (payload: { userId: string; isOnline: boolean }) => void;
export type MessageStatusCallback = (payload: { messageId: string; status: MessageStatus }) => void;
export type ConnectionCallback = (connection: Partial<ConnectionDto> & { status: string }) => void;
export type MeetSafeCallback = (session: any) => void;
export type ConnectionStateCallback = (isConnected: boolean) => void;

/** Upper bound on remembered message ids used for de-duplication (prevents unbounded growth). */
const MAX_PROCESSED_IDS = 2000;
const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 15000;

const last10 = (value?: string | null) => (value || '').replace(/\D/g, '').slice(-10);

/** True when both identifiers refer to the same phone number (format-insensitive). */
function isSameUser(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const da = last10(a);
  return da.length > 0 && da === last10(b);
}

export function getChatRoomId(user1?: string, user2?: string): string {
  const d1 = (user1 || '').replace(/\D/g, '');
  const d2 = (user2 || '').replace(/\D/g, '');
  const u1 = d1.length > 10 ? d1.slice(-10) : d1;
  const u2 = d2.length > 10 ? d2.slice(-10) : d2;
  return u1 < u2 ? `${u1}_${u2}` : `${u2}_${u1}`;
}

export function getFullChatRoomId(user1?: string, user2?: string): string {
  const u1 = (user1 || '').replace(/\D/g, '');
  const u2 = (user2 || '').replace(/\D/g, '');
  return u1 < u2 ? `${u1}_${u2}` : `${u2}_${u1}`;
}

/**
 * WebSocketService handles real-time bi-directional messaging with the Spring Boot STOMP broker.
 */
class WebSocketService {
  private socket: WebSocket | null = null;
  private isConnected = false;
  private currentUserId: string | null = null;
  private messageListeners: Set<MessageCallback> = new Set();
  private typingListeners: Set<TypingCallback> = new Set();
  private statusListeners: Set<StatusChangeCallback> = new Set();
  private messageStatusListeners: Set<MessageStatusCallback> = new Set();
  private readReceiptListeners: Set<(payload: { readerId: string }) => void> = new Set();
  private callListeners: Set<(payload: any) => void> = new Set();
  private connectionListeners: Set<ConnectionCallback> = new Set();
  private meetSafeListeners: Map<string, Set<MeetSafeCallback>> = new Map();
  private activeRoomSubscriptions: Map<string, MessageCallback> = new Map();
  private processedMessageIds: Set<string> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private connectionStateListeners: Set<ConnectionStateCallback> = new Set();

  constructor() {
    serverConfigService.subscribe(() => {
      if (this.currentUserId && this.isConnected) {
        const uid = this.currentUserId;
        this.disconnect();
        this.connect(uid);
      }
    });

    // Mobile OSes silently kill sockets in the background. Reconnect the moment the app returns
    // to the foreground instead of waiting for the next backoff tick.
    AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active' && this.currentUserId && !this.isSocketAlive()) {
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.reconnectAttempts = 0;
        this.connect(this.currentUserId);
      }
    });
  }

  private isSocketAlive(): boolean {
    const state = this.socket?.readyState;
    return state === WebSocket.OPEN || state === WebSocket.CONNECTING;
  }

  private setConnected(connected: boolean): void {
    if (this.isConnected === connected) return;
    this.isConnected = connected;
    this.connectionStateListeners.forEach((fn) => {
      try { fn(connected); } catch {}
    });
  }

  private rememberProcessedId(id: string): void {
    this.processedMessageIds.add(id);
    if (this.processedMessageIds.size > MAX_PROCESSED_IDS) {
      // Sets iterate in insertion order: drop the oldest entry
      const oldest = this.processedMessageIds.values().next().value;
      if (oldest !== undefined) this.processedMessageIds.delete(oldest);
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || !this.currentUserId) return;
    // Exponential backoff with jitter: 1s, 2s, 4s, 8s, then capped at 15s
    const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** this.reconnectAttempts, RECONNECT_MAX_DELAY_MS);
    const jitter = Math.floor(Math.random() * 300);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.currentUserId) {
        this.connect(this.currentUserId);
      }
    }, delay + jitter);
  }

  /**
   * Connect to WebSocket server for the specified user (idempotent)
   */
  async connect(userId: string): Promise<void> {
    if (this.isConnected && this.currentUserId === userId) {
      return;
    }

    // Already connected or connecting as this user (possibly passed in a different number
    // format, e.g. "+91..." vs "91..."): keep the live socket instead of tearing it down.
    if (this.currentUserId && isSameUser(this.currentUserId, userId) && this.isSocketAlive()) {
      return;
    }

    this.currentUserId = userId;

    if (API_CONFIG.MOCK_AUTH) {
      this.setConnected(true);
      return;
    }

    const session = await storageService.getAuthSession();
    const directToken = !session?.token ? await storageService.getItem('chat_auth_access_token') : null;
    const token = session?.token || directToken || '';

    // Another connect() call may have opened a socket while we awaited the session.
    if (this.isSocketAlive() && isSameUser(this.currentUserId, userId)) {
      return;
    }

    const wsUrl = serverConfigService.getWsUrl();
    if (__DEV__) console.log('[WebSocket Connecting]', wsUrl);

    try {
      if (this.socket) {
        const previous = this.socket;
        // Detach handlers first so the old socket's close event cannot mark the NEW socket as
        // disconnected or schedule a reconnect that would tear the new socket down.
        previous.onopen = null;
        previous.onmessage = null;
        previous.onclose = null;
        previous.onerror = null;
        try {
          previous.close();
        } catch {}
      }

      const ws = new WebSocket(wsUrl);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        // Send STOMP CONNECT frame
        const headers = [
          'CONNECT',
          'accept-version:1.1,1.2',
          'host:localhost',
        ];
        if (token) {
          headers.push(`Authorization:Bearer ${token}`);
          headers.push(`passcode:${token}`);
        }
        if (this.currentUserId) {
          headers.push(`login:${this.currentUserId}`);
        }
        const connectFrame = headers.join('\n') + '\n\n\0';
        this.safeSend(connectFrame);
      };

      ws.onmessage = (event) => {
        if (this.socket !== ws) return;
        if (typeof event.data === 'string') {
          this.handleStompFrame(event.data);
        }
      };

      ws.onclose = () => {
        if (this.socket !== ws) return;
        this.setConnected(false);
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        if (this.socket !== ws) return;
        this.setConnected(false);
      };
    } catch {
      this.setConnected(false);
      this.scheduleReconnect();
    }
  }

  /**
   * Notified with `true` each time the STOMP session is (re)established and `false` when it drops.
   * Screens use it to fetch anything missed while the socket was down, instead of polling.
   */
  onConnectionChange(callback: ConnectionStateCallback): () => void {
    this.connectionStateListeners.add(callback);
    return () => {
      this.connectionStateListeners.delete(callback);
    };
  }

  private safeSend(payload: string): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(payload);
      } catch {
        // Network socket write error ignored
      }
    }
  }

  /**
   * Parses incoming STOMP frames (handles both LF and CRLF, multiple frames per chunk)
   */
  private async handleStompFrame(raw: string): Promise<void> {
    if (!raw || typeof raw !== 'string') return;

    // Split on STOMP NULL byte delimiter to process bundled frames
    const chunks = raw.split('\0');

    for (const chunk of chunks) {
      const trimmed = chunk.trim();
      if (!trimmed) continue;

      if (trimmed.startsWith('CONNECTED')) {
        this.reconnectAttempts = 0;

        // 1. Subscribe to private user queues
        this.safeSend('SUBSCRIBE\nid:sub-messages\ndestination:/user/queue/messages\n\n\0');
        this.safeSend('SUBSCRIBE\nid:sub-typing\ndestination:/user/queue/typing\n\n\0');
        this.safeSend('SUBSCRIBE\nid:sub-call\ndestination:/user/queue/call\n\n\0');
        this.safeSend('SUBSCRIBE\nid:sub-connections\ndestination:/user/queue/connections\n\n\0');
        this.safeSend('SUBSCRIBE\nid:sub-presence\ndestination:/topic/presence\n\n\0');

        // Also subscribe directly to user call topic to ensure delivery across phone number variations
        if (this.currentUserId) {
          const rawUid = this.currentUserId.trim();
          this.safeSend(`SUBSCRIBE\nid:sub-call-topic\ndestination:/topic/call.${rawUid}\n\n\0`);
          const digits = rawUid.replace(/\D/g, '');
          if (digits && digits !== rawUid) {
            this.safeSend(`SUBSCRIBE\nid:sub-call-topic-digits\ndestination:/topic/call.${digits}\n\n\0`);
          }
          if (digits.length >= 10) {
            const last10 = digits.slice(-10);
            if (last10 !== digits && last10 !== rawUid) {
              this.safeSend(`SUBSCRIBE\nid:sub-call-topic-last10\ndestination:/topic/call.${last10}\n\n\0`);
            }
          }
        }

        // 2. Resubscribe to all active room topics
        this.activeRoomSubscriptions.forEach((_, destinationOrRoomId) => {
          const dest = destinationOrRoomId.startsWith('/') ? destinationOrRoomId : `/topic/chat.${destinationOrRoomId}`;
          const subId = `sub-${destinationOrRoomId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
          this.safeSend(`SUBSCRIBE\nid:${subId}\ndestination:${dest}\n\n\0`);
        });

        // 3. Resubscribe to all active MeetSafe session topics
        this.meetSafeListeners.forEach((_, sessionId) => {
          this.safeSend(`SUBSCRIBE\nid:sub-meetsafe-${sessionId}\ndestination:/topic/meetsafe.${sessionId}\n\n\0`);
        });

        // Notify after subscriptions are in place, so a catch-up fetch cannot miss live frames.
        this.isConnected = false;
        this.setConnected(true);
        continue;
      }

      if (trimmed.startsWith('MESSAGE')) {
        // Support both CRLF and LF header separators
        let bodyIndex = trimmed.indexOf('\r\n\r\n');
        let headerOffset = 4;
        if (bodyIndex === -1) {
          bodyIndex = trimmed.indexOf('\n\n');
          headerOffset = 2;
        }

        if (bodyIndex === -1) continue;

        const headersPart = trimmed.slice(0, bodyIndex);
        let frameDest = '';
        const destMatch = headersPart.match(/destination:([^\r\n]+)/);
        if (destMatch && destMatch[1]) {
          frameDest = destMatch[1].trim();
        }

        const body = trimmed.slice(bodyIndex + headerOffset).trim();
        if (!body) continue;

        try {
          const data = JSON.parse(body);

          // Call events (CALL_OFFER, CALL_ANSWER, CALL_REJECT, CALL_END, CALL_BUSY, incoming_call)
          if (
            (data.type && typeof data.type === 'string' && (data.type.toUpperCase().startsWith('CALL_') || data.type.toUpperCase().includes('CALL'))) ||
            frameDest === '/user/queue/call' ||
            frameDest.startsWith('/topic/call.')
          ) {
            const normalizedData = {
              ...data,
              type: data.type === 'incoming_call' ? 'CALL_OFFER' : data.type,
            };
            console.log('[WebSocket Received Call Signal]', normalizedData.type, 'callId:', normalizedData.callId, 'caller:', normalizedData.callerId);
            this.callListeners.forEach((fn) => {
              try { fn(normalizedData); } catch (e) { console.warn('Error in call listener:', e); }
            });
            continue;
          }

          // Presence updates: destination: /topic/presence
          if (frameDest === '/topic/presence' && data.userId) {
            this.statusListeners.forEach((fn) => {
              try { fn({ userId: data.userId, isOnline: Boolean(data.isOnline) }); } catch {}
            });
            continue;
          }

          // Connection status events (NEW_REQUEST, ACCEPTED, REJECTED)
          if (data.status && (data.status === 'PENDING' || data.status === 'ACCEPTED' || data.status === 'REJECTED' || data.status === 'BLOCKED')) {
            this.connectionListeners.forEach((fn) => {
              try { fn(data); } catch {}
            });
            continue;
          }

          // MeetSafe session updates: destination: /topic/meetsafe.{sessionId}
          if (frameDest.startsWith('/topic/meetsafe.')) {
            const sid = frameDest.replace('/topic/meetsafe.', '');
            const listeners = this.meetSafeListeners.get(sid);
            if (listeners) {
              listeners.forEach((fn) => {
                try { fn(data); } catch {}
              });
            }
            continue;
          }

          // Read receipts ("the other person read your messages"). They arrive both on the chat topic
          // ({ type: 'read_receipt', readerId }) and on the user queue as a message-shaped frame with
          // messageType 'read_receipt' and no text. They must never be treated as chat messages.
          if (data.type === 'read_receipt' || data.messageType === 'read_receipt') {
            const readerId = data.readerId || data.receiverId;
            if (readerId) {
              this.readReceiptListeners.forEach((fn) => {
                try { fn({ readerId }); } catch {}
              });
            }
            continue;
          }

          let rawText = data.text !== undefined ? data.text : data.content;
          if (rawText !== undefined) {
            // Decrypt message if encrypted
            if (rawText && cryptoService.isEncrypted(rawText)) {
              try {
                if (data.groupId) {
                  rawText = cryptoService.decryptGroupMessage(rawText, data.groupId);
                } else if (data.senderId) {
                  const isSenderMe = this.currentUserId && (
                    data.senderId === this.currentUserId ||
                    data.senderId.replace(/\D/g, '').slice(-10) === this.currentUserId.replace(/\D/g, '').slice(-10)
                  );
                  const partner = isSenderMe ? (data.receiverId || data.senderId) : data.senderId;
                  rawText = await cryptoService.decryptTextMessage(rawText, partner, this.currentUserId || undefined);
                }
              } catch {}
            }

            const msgId = data.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const isEditOrDeleteUpdate = !!data.isEdited || !!data.isDeleted || !!data.updatedAt || !!data.deleteType;
            if (!isEditOrDeleteUpdate && this.processedMessageIds.has(msgId)) continue;
            this.rememberProcessedId(msgId);

            const message: Message = {
              id: msgId,
              chatId: data.groupId ? `group-${data.groupId}` : `chat-${data.receiverId || data.senderId}`,
              senderId: data.senderId,
              receiverId: data.receiverId,
              groupId: data.groupId,
              text: rawText,
              timestamp: data.timestamp || new Date().toISOString(),
              status: ((typeof data.status === 'string' ? data.status.toLowerCase() : data.status) as MessageStatus) || 'delivered',
              messageType: data.messageType || 'text',
              attachmentUrl: data.attachmentUrl,
              attachmentName: data.attachmentName,
              attachmentSize: data.attachmentSize,
              clientMessageId: data.clientMessageId || undefined,
              isEdited: data.isEdited,
              isDeleted: data.isDeleted,
              updatedAt: data.updatedAt,
              deleteType: data.deleteType,
              deletedByUsers: data.deletedByUsers,
            };

            // Deliver to general message listeners
            this.messageListeners.forEach((fn) => {
              try { fn(message); } catch {}
            });

            // Deliver to destination-matched topic listener if present
            if (frameDest) {
              const destCb = this.activeRoomSubscriptions.get(frameDest);
              if (destCb) {
                try { destCb(message); } catch {}
              }
            }

            // Deliver to group topic listener if present by groupId
            if (data.groupId) {
              const groupDest = `/topic/group.${data.groupId}`;
              if (groupDest !== frameDest) {
                const groupCb = this.activeRoomSubscriptions.get(groupDest);
                if (groupCb) {
                  try { groupCb(message); } catch {}
                }
              }
            }

            // Deliver to 1-on-1 room topic listener (matches both 10-digit and full-digit room IDs)
            if (data.senderId && data.receiverId) {
              const roomId = getChatRoomId(data.senderId, data.receiverId);
              const roomIdFull = getFullChatRoomId(data.senderId, data.receiverId);
              const cb1 = this.activeRoomSubscriptions.get(roomId);
              const cb2 = this.activeRoomSubscriptions.get(roomIdFull);
              if (cb1) {
                try { cb1(message); } catch {}
              }
              if (cb2 && cb2 !== cb1) {
                try { cb2(message); } catch {}
              }
            }
          } else if (data.isTyping !== undefined && data.userId) {
            this.typingListeners.forEach((fn) => {
              try { fn({ userId: data.userId, isTyping: data.isTyping }); } catch {}
            });
          } else if (data.type && typeof data.type === 'string' && data.type.startsWith('CALL_')) {
            this.callListeners.forEach((fn) => {
              try { fn(data); } catch {}
            });
          }
        } catch {
          // Ignored non-JSON STOMP frame body
        }
      }
    }
  }

  /**
   * Subscribes to a specific 1-to-1 conversation room topic: /topic/chat.{roomId}
   */
  subscribeToRoom(roomId: string, callback: MessageCallback, altRoomId?: string): () => void {
    const subId = `sub-room-${roomId}`;
    this.activeRoomSubscriptions.set(roomId, callback);

    if (this.isConnected) {
      this.safeSend(`SUBSCRIBE\nid:${subId}\ndestination:/topic/chat.${roomId}\n\n\0`);
    }

    let unsubAlt: (() => void) | null = null;
    if (altRoomId && altRoomId !== roomId) {
      const altSubId = `sub-room-${altRoomId}`;
      this.activeRoomSubscriptions.set(altRoomId, callback);
      if (this.isConnected) {
        this.safeSend(`SUBSCRIBE\nid:${altSubId}\ndestination:/topic/chat.${altRoomId}\n\n\0`);
      }
      unsubAlt = () => {
        this.activeRoomSubscriptions.delete(altRoomId);
        if (this.isConnected) {
          this.safeSend(`UNSUBSCRIBE\nid:${altSubId}\n\n\0`);
        }
      };
    }

    return () => {
      this.activeRoomSubscriptions.delete(roomId);
      if (this.isConnected) {
        this.safeSend(`UNSUBSCRIBE\nid:${subId}\n\n\0`);
      }
      unsubAlt?.();
    };
  }

  /**
   * Subscribes to a group conversation topic: /topic/group.{groupId}
   */
  subscribeToGroup(groupId: string, callback: MessageCallback): () => void {
    const destination = `/topic/group.${groupId}`;
    const subId = `sub-group-${groupId}`;
    this.activeRoomSubscriptions.set(destination, callback);

    if (this.isConnected) {
      this.safeSend(`SUBSCRIBE\nid:${subId}\ndestination:${destination}\n\n\0`);
    }

    return () => {
      this.activeRoomSubscriptions.delete(destination);
      if (this.isConnected) {
        this.safeSend(`UNSUBSCRIBE\nid:${subId}\n\n\0`);
      }
    };
  }

  /**
   * Disconnect the active WebSocket connection
   */
  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {}
    }
    this.socket = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.currentUserId = null;
    this.messageListeners.clear();
    this.typingListeners.clear();
    this.statusListeners.clear();
    this.messageStatusListeners.clear();
    this.activeRoomSubscriptions.clear();
    this.processedMessageIds.clear();
  }

  getConnectionStatus(): boolean {
    return this.isConnected;
  }

  /**
   * Send a live message through the WebSocket STOMP tunnel
   */
  sendMessage(message: Message): void {
    this.rememberProcessedId(message.id);

    if (!this.isConnected || !this.socket) {
      return;
    }

    const payload = JSON.stringify({
      id: message.id,
      senderId: message.senderId,
      receiverId: message.receiverId,
      groupId: message.groupId,
      text: message.text,
      status: 'sent',
      messageType: message.messageType || 'text',
      attachmentUrl: message.attachmentUrl,
      attachmentName: message.attachmentName,
      attachmentSize: message.attachmentSize,
    });

    const frame = `SEND\ndestination:/app/chat.send\ncontent-type:application/json\n\n${payload}\0`;
    this.safeSend(frame);
  }

  sendTyping(receiverId: string, isTyping: boolean): void {
    if (!this.isConnected || !this.socket) return;

    const payload = JSON.stringify({
      receiverId,
      isTyping,
    });

    const frame = `SEND\ndestination:/app/chat.typing\ncontent-type:application/json\n\n${payload}\0`;
    this.safeSend(frame);
  }

  onMessage(callback: MessageCallback): () => void {
    this.messageListeners.add(callback);
    return () => {
      this.messageListeners.delete(callback);
    };
  }

  onTyping(callback: TypingCallback): () => void {
    this.typingListeners.add(callback);
    return () => {
      this.typingListeners.delete(callback);
    };
  }

  onStatusChange(callback: StatusChangeCallback): () => void {
    this.statusListeners.add(callback);
    return () => {
      this.statusListeners.delete(callback);
    };
  }

  /** Fires when a contact has read the messages you sent them. */
  onReadReceipt(callback: (payload: { readerId: string }) => void): () => void {
    this.readReceiptListeners.add(callback);
    return () => {
      this.readReceiptListeners.delete(callback);
    };
  }

  onMessageStatus(callback: MessageStatusCallback): () => void {
    this.messageStatusListeners.add(callback);
    return () => {
      this.messageStatusListeners.delete(callback);
    };
  }

  emitMessage(message: Message): void {
    this.rememberProcessedId(message.id);
    this.messageListeners.forEach((fn) => fn(message));
  }

  emitTyping(userId: string, isTyping: boolean): void {
    this.typingListeners.forEach((fn) => fn({ userId, isTyping }));
  }

  emitStatusChange(userId: string, isOnline: boolean): void {
    this.statusListeners.forEach((fn) => fn({ userId, isOnline }));
  }

  emitMessageStatus(messageId: string, status: MessageStatus): void {
    this.messageStatusListeners.forEach((fn) => fn({ messageId, status }));
  }

  sendCallSignal(signal: unknown): void {
    const payload = JSON.stringify(signal);
    this.safeSend(`SEND\ndestination:/app/call.signal\ncontent-type:application/json\n\n${payload}\0`);
  }

  subscribeToCallRoom(callId: string): () => void {
    if (!callId) return () => {};
    const topic = `/topic/call.${callId.trim()}`;
    const subId = `sub-call-${callId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    this.safeSend(`SUBSCRIBE\nid:${subId}\ndestination:${topic}\n\n\0`);
    return () => {
      this.safeSend(`UNSUBSCRIBE\nid:${subId}\n\n\0`);
    };
  }

  subscribeToCall(callback: (payload: any) => void): () => void {
    this.callListeners.add(callback);
    return () => {
      this.callListeners.delete(callback);
    };
  }

  subscribeToConnections(callback: ConnectionCallback): () => void {
    this.connectionListeners.add(callback);
    return () => {
      this.connectionListeners.delete(callback);
    };
  }

  emitConnectionChange(connection: Partial<ConnectionDto> & { status: string }): void {
    this.connectionListeners.forEach((fn) => {
      try { fn(connection); } catch {}
    });
  }

  subscribeToMeetSafe(sessionId: string, callback: MeetSafeCallback): () => void {
    if (!sessionId) return () => {};

    if (!this.meetSafeListeners.has(sessionId)) {
      this.meetSafeListeners.set(sessionId, new Set());
      if (this.isConnected) {
        this.safeSend(`SUBSCRIBE\nid:sub-meetsafe-${sessionId}\ndestination:/topic/meetsafe.${sessionId}\n\n\0`);
      }
    }

    this.meetSafeListeners.get(sessionId)!.add(callback);

    return () => {
      const set = this.meetSafeListeners.get(sessionId);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.meetSafeListeners.delete(sessionId);
          if (this.isConnected) {
            this.safeSend(`UNSUBSCRIBE\nid:sub-meetsafe-${sessionId}\n\n\0`);
          }
        }
      }
    };
  }
}

export const websocketService = new WebSocketService();

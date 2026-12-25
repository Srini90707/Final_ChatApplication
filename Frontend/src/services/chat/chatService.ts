import { packMessageText, ReplyRef } from '@/services/media/mediaEnvelope';
import { API_CONFIG } from '@/config/api';
import { CURRENT_USER } from '@/data/mockChatData';
import { ApiError } from '@/services/api/apiError';
import { Message, MessageStatus, User } from '@/types/chat';
import { generateMessageId, isValidMessage, sanitizeMessageText } from '@/utils/messageUtils';
import { websocketService } from '../websocket/websocketService';
import { cryptoService } from '../crypto/cryptoService';
import { groupCrypto } from '../crypto/groupCrypto';
import { chatApi } from './chatApi';

class ChatService {
  private activeTimers: ReturnType<typeof setTimeout>[] = [];
  private inFlightSubmissions: Set<string> = new Set();

  async getUsers(): Promise<User[]> {
    return chatApi.fetchUsers();
  }

  async getConversations() {
    return chatApi.fetchConversations();
  }

  async getUserById(userId: string): Promise<User | null> {
    return chatApi.fetchUserById(userId);
  }

  async getMessages(userId: string): Promise<Message[]> {
    return chatApi.fetchMessages(userId);
  }

  async sendMessage(params: {
    receiverId?: string;
    groupId?: string;
    text: string;
    senderId?: string;
    clientMessageId?: string;
    messageType?: Message['messageType'];
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentSize?: number;
    mediaKey?: string;
    mediaMime?: string;
    replyTo?: ReplyRef;
  }): Promise<Message> {
    const rawText = params.text || '';
    const isMedia = !!params.attachmentUrl || params.messageType === 'image' || params.messageType === 'pdf' || params.messageType === 'document';
    
    if (!isMedia && !isValidMessage(rawText)) {
      throw new ApiError('Message cannot be empty.', 400, 'EMPTY_MESSAGE');
    }

    const sanitizedText = sanitizeMessageText(rawText);
    const senderId = params.senderId || CURRENT_USER.id;
    // One send of one message at a time. Keyed by the message's own id when it has one: keyed by its
    // text, sending the same words twice in a row ("ok", "ok") failed the second message.
    const submissionKey = params.clientMessageId
      ? `id:${params.clientMessageId}`
      : `${senderId}:${params.receiverId || params.groupId}:${sanitizedText}:${params.attachmentUrl || ''}`;

    // Prevent duplicate rapid submissions
    if (this.inFlightSubmissions.has(submissionKey)) {
      throw new ApiError('Duplicate message submission in progress.', 429, 'DUPLICATE_SUBMISSION');
    }

    this.inFlightSubmissions.add(submissionKey);
    setTimeout(() => {
      this.inFlightSubmissions.delete(submissionKey);
    }, 1500);

    const messageId = params.clientMessageId || generateMessageId();
    const newMessage: Message = {
      id: messageId,
      chatId: `chat-${params.receiverId}`,
      senderId,
      receiverId: params.receiverId,
      text: sanitizedText,
      timestamp: new Date().toISOString(),
      status: 'sending',
      messageType: params.messageType || 'text',
      attachmentUrl: params.attachmentUrl,
      attachmentName: params.attachmentName,
      attachmentSize: params.attachmentSize,
      mediaKey: params.mediaKey,
      mediaMime: params.mediaMime,
      replyTo: params.replyTo,
    };

    try {
      // End-to-End Encrypt text before sending over the wire to backend. An encrypted attachment's
      // key and the quoted reply ride inside the same encrypted text, so only the participants can
      // read them.
      const plainWireText = packMessageText(sanitizedText, {
        mediaKey: params.mediaKey,
        mediaMime: params.mediaMime,
        replyTo: params.replyTo,
      });
      let encryptedText = plainWireText;
      if (plainWireText && !params.groupId && params.receiverId) {
        encryptedText = await cryptoService.encryptTextMessage(plainWireText, params.receiverId, senderId);
      }

      let payloadToSend: Message = {
        ...newMessage,
        text: encryptedText,
      };

      // 1. Post to backend REST API (persists encrypted ciphertext to PostgreSQL). Group messages use
      // the group's current key, refreshed and re-sent once if membership changed meanwhile.
      const saved = params.groupId
        ? await groupCrypto.sendEncrypted(params.groupId, plainWireText, (cipherText) => {
            payloadToSend = { ...newMessage, text: cipherText };
            return chatApi.postMessage(payloadToSend);
          })
        : await chatApi.postMessage(payloadToSend);

      // 2. In mock mode, broadcast through local mock websocket tunnel
      if (API_CONFIG.MOCK_AUTH) {
        try {
          websocketService.sendMessage(saved || payloadToSend);
        } catch {}
      }

      // 3. Status transition simulation only in mock mode
      if (API_CONFIG.MOCK_AUTH) {
        const timer1 = setTimeout(() => {
          newMessage.status = 'sent';
          websocketService.emitMessageStatus(newMessage.id, 'sent');
        }, 400);

        const timer2 = setTimeout(() => {
          newMessage.status = 'delivered';
          websocketService.emitMessageStatus(newMessage.id, 'delivered');
        }, 1000);

        this.activeTimers.push(timer1, timer2);
        if (params.receiverId) {
          this.simulatePartnerInteraction(params.receiverId, senderId);
        }
      }

      return saved
        ? { ...saved, text: sanitizedText, mediaKey: params.mediaKey, mediaMime: params.mediaMime }
        : newMessage;
    } catch (err: unknown) {
      newMessage.status = 'failed';
      websocketService.emitMessageStatus(newMessage.id, 'failed');
      throw err;
    } finally {
      this.inFlightSubmissions.delete(submissionKey);
    }
  }

  async retrySendMessage(failedMessage: Message): Promise<Message> {
    return this.sendMessage({
      receiverId: failedMessage.receiverId,
      groupId: failedMessage.groupId,
      text: failedMessage.text,
      senderId: failedMessage.senderId,
      clientMessageId: failedMessage.id,
      messageType: failedMessage.messageType,
      attachmentUrl: failedMessage.attachmentUrl,
      attachmentName: failedMessage.attachmentName,
      attachmentSize: failedMessage.attachmentSize,
      mediaKey: failedMessage.mediaKey,
      mediaMime: failedMessage.mediaMime,
      replyTo: failedMessage.replyTo,
    });
  }

  async editMessage(
    messageId: string,
    newText: string,
    recipientOrGroupId?: string,
    isGroup?: boolean,
    media?: { key: string; mime?: string },
    replyTo?: ReplyRef
  ): Promise<Message> {
    if (!isValidMessage(newText)) {
      throw new ApiError('Message cannot be empty.', 400, 'EMPTY_MESSAGE');
    }
    const sanitizedText = sanitizeMessageText(newText);
    // Editing must keep the attachment's key (or the file could no longer be opened) and the reply.
    const plainWireText = packMessageText(sanitizedText, {
      mediaKey: media?.key,
      mediaMime: media?.mime,
      replyTo,
    });
    let updated: Message;
    if (recipientOrGroupId && isGroup) {
      updated = await groupCrypto.sendEncrypted(recipientOrGroupId, plainWireText, (cipherText) =>
        chatApi.updateMessage(messageId, cipherText)
      );
    } else {
      const textToSend = recipientOrGroupId
        ? await cryptoService.encryptTextMessage(plainWireText, recipientOrGroupId)
        : plainWireText;
      updated = await chatApi.updateMessage(messageId, textToSend);
    }
    try {
      websocketService.emitMessage({ ...updated, text: sanitizedText, ...(replyTo ? { replyTo } : null) });
    } catch {}
    return { ...updated, text: sanitizedText, ...(replyTo ? { replyTo } : null) };
  }

  async deleteMessage(messageId: string, deleteType: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_EVERYONE'): Promise<Message> {
    const deleted = await chatApi.deleteMessage(messageId, deleteType);
    try {
      websocketService.emitMessage(deleted);
    } catch {}
    return deleted;
  }

  /** Reacts to a message; returns the server's reactions for it (null when none are left). */
  async reactToMessage(messageId: string, emoji: string): Promise<Record<string, string> | null> {
    const updated = await chatApi.reactToMessage(messageId, emoji);
    return updated?.reactions ?? null;
  }

  async markMessagesAsRead(userId: string): Promise<void> {
    await chatApi.markAsRead(userId);
  }

  async clearChat(userId: string): Promise<void> {
    await chatApi.deleteMessages(userId);
  }

  /**
   * Clears any pending timeouts to prevent memory leaks or phantom events on unmount/logout
   */
  clearPendingSimulations(): void {
    this.activeTimers.forEach((timer) => clearTimeout(timer));
    this.activeTimers = [];
    this.inFlightSubmissions.clear();
  }

  subscribeToMessages(callback: (message: Message) => void): () => void {
    return websocketService.onMessage(callback);
  }

  subscribeToRoom(roomId: string, callback: (message: Message) => void, altRoomId?: string): () => void {
    return websocketService.subscribeToRoom(roomId, callback, altRoomId);
  }

  subscribeToTyping(callback: (payload: { userId: string; isTyping: boolean }) => void): () => void {
    return websocketService.onTyping(callback);
  }

  subscribeToStatus(callback: (payload: { userId: string; isOnline: boolean }) => void): () => void {
    return websocketService.onStatusChange(callback);
  }

  subscribeToMessageStatus(
    callback: (payload: { messageId: string; status: MessageStatus }) => void
  ): () => void {
    return websocketService.onMessageStatus(callback);
  }

  private simulatePartnerInteraction(partnerId: string, currentUserId: string): void {
    const typingTimer = setTimeout(() => {
      websocketService.emitTyping(partnerId, true);
    }, 1200);

    const replyTimer = setTimeout(() => {
      websocketService.emitTyping(partnerId, false);

      const replies = [
        'Got it! Looking into that right now.',
        'Sounds good to me, let’s go ahead with that.',
        'Thanks for updating me. I will verify this on our end.',
        'Awesome work! Let me review and get back to you shortly.',
        'Received. Everything looks on track.',
      ];
      const randomReply = replies[Math.floor(Math.random() * replies.length)];

      const incomingMessage: Message = {
        id: generateMessageId(),
        chatId: `chat-${partnerId}`,
        senderId: partnerId,
        receiverId: currentUserId,
        text: randomReply,
        timestamp: new Date().toISOString(),
        status: 'sent',
      };

      chatApi.insertIncomingMessage(incomingMessage);
      websocketService.emitMessage(incomingMessage);
    }, 3200);

    this.activeTimers.push(typingTimer, replyTimer);
  }
}

export const chatService = new ChatService();

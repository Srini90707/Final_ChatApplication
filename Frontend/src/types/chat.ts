import type { ReplyRef } from '@/services/media/mediaEnvelope';
import { User } from './user';

export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'deleted' | 'deleted_for_me';
export type MessageType = 'text' | 'image' | 'pdf' | 'document' | 'audio' | 'video' | 'call';

export interface Message {
  id: string;
  clientMessageId?: string;
  chatId?: string;
  senderId: string;
  receiverId?: string;
  groupId?: string;
  text: string;
  timestamp: string;
  status: MessageStatus;
  messageType?: MessageType;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentSize?: number;
  /**
   * AES-256 key (base64) of an end-to-end encrypted attachment. Never sent to the server in the
   * clear: it travels inside the encrypted message text (see services/media/mediaEnvelope.ts).
   */
  mediaKey?: string;
  /** Original MIME type of an encrypted attachment (the server only sees ciphertext). */
  mediaMime?: string;
  isEdited?: boolean;
  isDeleted?: boolean;
  updatedAt?: string;
  deleteType?: 'FOR_ME' | 'FOR_EVERYONE';
  deletedByUsers?: string;
  /** Emoji reactions: user id (last 10 digits) -> emoji, one per user. Absent when none. */
  reactions?: Record<string, string> | null;
  /** The message this one replies to (carried inside the encrypted text; see mediaEnvelope). */
  replyTo?: ReplyRef;
  /**
   * Client-only. Device file the sender attached (file://, content://). Media bubbles play it
   * instead of downloading the uploaded copy again. Never sent to the server or persisted.
   */
  localUri?: string;
  /** Client-only. Upload progress 0-100 while an attachment is being sent. */
  uploadProgress?: number;
}

export interface Conversation {
  id: string;
  partner: User;
  lastMessage?: Message;
  unreadCount: number;
}

export type { User };

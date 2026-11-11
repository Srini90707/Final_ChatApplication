import { User } from './user';

export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'deleted' | 'deleted_for_me';
export type MessageType = 'text' | 'image' | 'pdf' | 'document' | 'audio' | 'video';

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
  isEdited?: boolean;
  isDeleted?: boolean;
  updatedAt?: string;
  deleteType?: 'FOR_ME' | 'FOR_EVERYONE';
  deletedByUsers?: string;
}

export interface Conversation {
  id: string;
  partner: User;
  lastMessage?: Message;
  unreadCount: number;
}

export interface CreateChatRequest {
  userId: string;
}

export interface CreateChatResponse {
  chatId: string;
  conversation?: Conversation;
  isNew?: boolean;
}

export type { User };

export interface User {
  id: string;
  name: string;
  mobileNumber?: string;
  avatar?: string;
  profileImage?: string;
  about?: string;
  isOnline: boolean;
  isTyping?: boolean;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount: number;
  isGroup?: boolean;
  groupId?: string;
  memberCount?: number;
  publicKey?: string;
  isMuted?: boolean;
  mutedUntil?: string | null;
}

export interface UserSearchResult {
  id: string;
  name: string;
  mobileNumber: string;
  avatar?: string;
  profileImage?: string;
  about?: string;
  isOnline: boolean;
  publicKey?: string;
}

export type UserStatus = 'online' | 'offline' | 'typing';

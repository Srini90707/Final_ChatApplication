export type ConnectionStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'BLOCKED';

export type DiscoverStatus = 'NONE' | 'PENDING_SENT' | 'PENDING_RECEIVED' | 'ACCEPTED' | 'BLOCKED';

export interface ConnectionDto {
  id: string;
  senderId: string;
  senderName: string;
  senderProfileImage?: string | null;
  receiverId: string;
  receiverName: string;
  receiverProfileImage?: string | null;
  status: ConnectionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoverPage {
  content: DiscoverUserDto[];
  page: number;
  size: number;
  hasMore: boolean;
}

export interface DiscoverUserDto {
  number: string;
  name: string;
  profileImage?: string | null;
  connectionStatus: DiscoverStatus;
  connectionId?: string | null;
}

export interface BlockStatusDto {
  blocked: boolean;
  blockedByMe: boolean;
  blockedByThem: boolean;
}

export interface QrTokenDto {
  token: string;
  userId: string;
  qrLink: string;
  instantConnect: boolean;
  revoked: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface QrClaimResponseDto {
  status: 'CONNECTED' | 'REQUEST_SENT' | 'ALREADY_CONNECTED' | 'ERROR';
  connectionId?: string;
  targetUserId: string;
  targetUserName: string;
  targetProfileImage?: string | null;
  instantConnect: boolean;
  message: string;
}

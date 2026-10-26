export type GroupRole = 'ADMIN' | 'MEMBER';

export interface GroupMemberDto {
  id: string;
  userId: string;
  name?: string | null;
  profileImage?: string | null;
  role: GroupRole;
  joinedAt: string;
}

export interface GroupDto {
  id: string;
  name: string;
  description?: string | null;
  groupImage?: string | null;
  creatorId: string;
  members: GroupMemberDto[];
  memberCount: number;
  lastMessage?: string | null;
  lastMessageTime?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGroupRequest {
  name: string;
  description?: string;
  groupImage?: string | null;
  memberIds: string[];
  creatorId?: string;
}

export interface AddGroupMembersRequest {
  memberIds: string[];
}

export interface UpdateGroupRequest {
  name?: string;
  description?: string;
  groupImage?: string | null;
}

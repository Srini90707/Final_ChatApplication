import { GROUP_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { storageService } from '@/services/storage/storageService';
import { BackendUserDto } from '@/types/auth';
import {
  AddGroupMembersRequest,
  CreateGroupRequest,
  GroupDto,
  UpdateGroupRequest,
} from '@/types/group';
import { Message } from '@/types/chat';
import { cryptoService } from '@/services/crypto/cryptoService';

class GroupApi {
  private async getCurrentUserId(): Promise<string | undefined> {
    const session = await storageService.getAuthSession();
    return session?.user?.mobileNumber || session?.user?.id;
  }

  /**
   * Create a new custom group.
   * All member IDs must have an ACCEPTED connection with the creator.
   */
  async createGroup(request: CreateGroupRequest): Promise<GroupDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.post<GroupDto>(GROUP_ENDPOINTS.BASE, {
      ...request,
      creatorId: currentUserId,
    }, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Retrieve all groups that the current user is a member of.
   */
  async getUserGroups(): Promise<GroupDto[]> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<GroupDto[]>(GROUP_ENDPOINTS.BASE, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Retrieve group details by groupId.
   */
  async getGroupById(groupId: string): Promise<GroupDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<GroupDto>(GROUP_ENDPOINTS.GROUP_BY_ID(groupId), {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Add members to an existing group (caller must be an ADMIN).
   * All added members must be ACCEPTED friends of the caller.
   */
  async addMembers(groupId: string, memberIds: string[]): Promise<GroupDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.post<GroupDto>(
      GROUP_ENDPOINTS.MEMBERS(groupId),
      { memberIds },
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }

  /**
   * Remove a member (admin kick) or leave the group (self exit).
   */
  async removeMember(groupId: string, targetUserId: string): Promise<void> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.delete<void>(
      GROUP_ENDPOINTS.REMOVE_MEMBER(groupId, targetUserId),
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }

  /**
   * Retrieve ACCEPTED friends who are NOT yet members of this group.
   * Powers the member picker to guarantee only eligible accepted friends are shown.
   */
  async getEligibleCandidates(groupId: string): Promise<BackendUserDto[]> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<BackendUserDto[]>(GROUP_ENDPOINTS.CANDIDATES(groupId), {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Retrieve paginated chat history for the group.
   */
  async getGroupMessages(groupId: string, page = 0, size = 50): Promise<{ content: Message[] }> {
    const currentUserId = await this.getCurrentUserId();
    const res = await apiClient.get<{ content: Message[] }>(GROUP_ENDPOINTS.MESSAGES(groupId), {
      params: {
        page,
        size,
        ...(currentUserId ? { userId: currentUserId } : {}),
      },
    });
    if (res && Array.isArray(res.content)) {
      res.content = res.content.map((m) => {
        if (m.text && cryptoService.isEncrypted(m.text)) {
          return { ...m, text: cryptoService.decryptGroupMessage(m.text, groupId) };
        }
        return m;
      });
    }
    return res;
  }
}

export const groupApi = new GroupApi();

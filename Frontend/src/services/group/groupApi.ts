import { withDecryptedText } from '@/services/media/mediaEnvelope';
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
import { groupCrypto } from '@/services/crypto/groupCrypto';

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
   * "Clear chat" for the current user only: the server hides every message currently in the
   * group from this user. Other members keep their history.
   */
  async clearGroupChat(groupId: string): Promise<void> {
    await apiClient.delete<void>(GROUP_ENDPOINTS.MESSAGES(groupId));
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
      // Every message of a page shares one key fetch at most; the rest is local decryption.
      res.content = await Promise.all(
        res.content.map(async (m) => {
          if (m.text && cryptoService.isEncrypted(m.text)) {
            return withDecryptedText(m, await groupCrypto.decrypt(m.text, groupId));
          }
          return m;
        })
      );
    }
    return res;
  }
}

export const groupApi = new GroupApi();

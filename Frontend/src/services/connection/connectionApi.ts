import { CONNECTION_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { storageService } from '@/services/storage/storageService';
import { BackendUserDto } from '@/types/auth';
import { BlockStatusDto, ConnectionDto, DiscoverUserDto } from '@/types/connection';

class ConnectionApi {
  private async getCurrentUserId(): Promise<string | undefined> {
    const session = await storageService.getAuthSession();
    return session?.user?.mobileNumber || session?.user?.id;
  }

  /**
   * Send a new chat request to a target phone number
   */
  async sendRequest(targetNumber: string): Promise<ConnectionDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.post<ConnectionDto>(CONNECTION_ENDPOINTS.REQUEST, {
      senderId: currentUserId,
      targetNumber,
    });
  }

  /**
   * Accept an incoming connection request by connectionId
   */
  async acceptRequest(connectionId: string): Promise<ConnectionDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.post<ConnectionDto>(
      CONNECTION_ENDPOINTS.ACCEPT(connectionId),
      undefined,
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }

  /**
   * Reject / decline an incoming request or cancel an outgoing request
   */
  async rejectRequest(connectionId: string): Promise<ConnectionDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.post<ConnectionDto>(
      CONNECTION_ENDPOINTS.REJECT(connectionId),
      undefined,
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }

  /**
   * Remove / unfriend a connected user
   */
  async removeConnection(targetNumber: string): Promise<{ status: string; message: string }> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.delete<{ status: string; message: string }>(
      CONNECTION_ENDPOINTS.REMOVE(targetNumber),
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }

  /**
   * Fetch only ACCEPTED friends for the main chat view
   */
  async getFriends(): Promise<BackendUserDto[]> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<BackendUserDto[]>(CONNECTION_ENDPOINTS.FRIENDS, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Fetch incoming pending requests awaiting response
   */
  async getIncomingRequests(): Promise<ConnectionDto[]> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<ConnectionDto[]>(CONNECTION_ENDPOINTS.INCOMING_REQUESTS, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Fetch outgoing pending requests sent by current user
   */
  async getOutgoingRequests(): Promise<ConnectionDto[]> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<ConnectionDto[]>(CONNECTION_ENDPOINTS.OUTGOING_REQUESTS, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Get total number of pending incoming requests (for notification badge)
   */
  async getRequestCount(): Promise<number> {
    const currentUserId = await this.getCurrentUserId();
    const res = await apiClient.get<{ count: number }>(CONNECTION_ENDPOINTS.REQUESTS_COUNT, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
    return res?.count || 0;
  }

  /**
   * Fetch all registered users with their relationship status relative to current user
   */
  async getDiscoverUsers(): Promise<DiscoverUserDto[]> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<DiscoverUserDto[]>(CONNECTION_ENDPOINTS.DISCOVER, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Block an existing user / friend
   */
  async blockUser(targetNumber: string): Promise<ConnectionDto> {
    const currentUserId = await this.getCurrentUserId();
    const cleanTarget = targetNumber.trim();
    return apiClient.post<ConnectionDto>(
      CONNECTION_ENDPOINTS.BLOCK(cleanTarget),
      { targetNumber: cleanTarget },
      { params: { targetNumber: cleanTarget, ...(currentUserId ? { userId: currentUserId } : {}) } }
    );
  }

  /**
   * Unblock a previously blocked user
   */
  async unblockUser(targetNumber: string): Promise<ConnectionDto> {
    const currentUserId = await this.getCurrentUserId();
    const cleanTarget = targetNumber.trim();
    return apiClient.post<ConnectionDto>(
      CONNECTION_ENDPOINTS.UNBLOCK(cleanTarget),
      { targetNumber: cleanTarget },
      { params: { targetNumber: cleanTarget, ...(currentUserId ? { userId: currentUserId } : {}) } }
    );
  }

  /**
   * List all users blocked by the current user
   */
  async getBlockedUsers(): Promise<BackendUserDto[]> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<BackendUserDto[]>(CONNECTION_ENDPOINTS.BLOCKED, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Get mutual block status between current user and target user
   */
  async getBlockStatus(targetNumber: string): Promise<BlockStatusDto> {
    const currentUserId = await this.getCurrentUserId();
    const cleanTarget = (targetNumber || '').trim();
    return apiClient.get<BlockStatusDto>(
      CONNECTION_ENDPOINTS.BLOCK_STATUS(cleanTarget),
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }
}

export const connectionApi = new ConnectionApi();

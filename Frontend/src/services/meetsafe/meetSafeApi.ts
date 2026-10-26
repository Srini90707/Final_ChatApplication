import { MEETSAFE_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { storageService } from '@/services/storage/storageService';
import {
  ExtendMeetSafeRequest,
  MeetSafeSession,
  StartMeetSafeRequest,
  UpdateLocationRequest,
} from '@/types/meetsafe';

export interface PaginatedMeetSafeHistory {
  content: MeetSafeSession[];
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
}

class MeetSafeApi {
  /**
   * Helper to retrieve active token and user ID for request headers & parameters.
   */
  private async getAuthContext(): Promise<{ token?: string; userId?: string }> {
    try {
      const session = await storageService.getAuthSession();
      const directToken = !session?.token
        ? await storageService.getItem('chat_auth_access_token')
        : null;
      const token = session?.token || directToken || undefined;
      const userId = session?.user?.mobileNumber || session?.user?.id || undefined;
      return { token, userId };
    } catch {
      return {};
    }
  }

  /**
   * Start a new Meet Safe session with a trusted friend.
   */
  async startSession(request: StartMeetSafeRequest): Promise<MeetSafeSession> {
    const { token, userId } = await this.getAuthContext();
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.START,
      request,
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: userId ? { userId } : undefined,
      }
    );
  }

  /**
   * Send real-time GPS telemetry ping.
   */
  async updateLocation(
    sessionId: string,
    request: UpdateLocationRequest
  ): Promise<MeetSafeSession> {
    const { token, userId } = await this.getAuthContext();
    return apiClient.put<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.LOCATION(sessionId),
      request,
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: userId ? { userId } : undefined,
      }
    );
  }

  /**
   * Confirm safety ("I'm Safe"), ending the session and notifying the friend.
   */
  async markSafe(sessionId: string): Promise<MeetSafeSession> {
    const { token, userId } = await this.getAuthContext();
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.SAFE(sessionId),
      {},
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: userId ? { userId } : undefined,
      }
    );
  }

  /**
   * Extend the ongoing meeting duration by additional minutes.
   */
  async extendSession(
    sessionId: string,
    additionalMinutes: number
  ): Promise<MeetSafeSession> {
    const { token, userId } = await this.getAuthContext();
    const payload: ExtendMeetSafeRequest = { additionalMinutes };
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.EXTEND(sessionId),
      payload,
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: userId ? { userId } : undefined,
      }
    );
  }

  /**
   * Panic SOS trigger: immediately alert the trusted friend with emergency status.
   */
  async triggerEmergency(sessionId: string): Promise<MeetSafeSession> {
    const { token, userId } = await this.getAuthContext();
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.EMERGENCY(sessionId),
      {},
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: userId ? { userId } : undefined,
      }
    );
  }

  /**
   * Fetch current active safety session for the logged-in user (as initiator or friend).
   * Returns null if HTTP 204 No Content.
   */
  async getActiveSession(): Promise<MeetSafeSession | null> {
    try {
      const { token, userId } = await this.getAuthContext();
      const session = await apiClient.get<MeetSafeSession | null>(
        MEETSAFE_ENDPOINTS.ACTIVE,
        {
          requiresAuth: true,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          params: userId ? { userId } : undefined,
        }
      );
      return session || null;
    } catch (err: any) {
      if (err?.status === 204 || err?.statusCode === 204) {
        return null;
      }
      return null;
    }
  }

  /**
   * Fetch full session details by ID.
   */
  async getSessionById(sessionId: string): Promise<MeetSafeSession> {
    const { token, userId } = await this.getAuthContext();
    return apiClient.get<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.BY_ID(sessionId),
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: userId ? { userId } : undefined,
      }
    );
  }

  /**
   * Cancel an ongoing safety session (initiator only).
   */
  async cancelSession(sessionId: string): Promise<MeetSafeSession> {
    const { token, userId } = await this.getAuthContext();
    return apiClient.delete<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.BY_ID(sessionId),
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: userId ? { userId } : undefined,
      }
    );
  }

  /**
   * Fetch paginated safety session history.
   */
  async getSessionHistory(
    page: number = 0,
    size: number = 20
  ): Promise<PaginatedMeetSafeHistory> {
    const { token, userId } = await this.getAuthContext();
    return apiClient.get<PaginatedMeetSafeHistory>(
      MEETSAFE_ENDPOINTS.HISTORY,
      {
        requiresAuth: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        params: {
          page,
          size,
          ...(userId ? { userId } : {}),
        },
      }
    );
  }
}

export const meetSafeApi = new MeetSafeApi();

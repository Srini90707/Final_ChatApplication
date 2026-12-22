import { MEETSAFE_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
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
   * Start a new Meet Safe session with a trusted friend.
   */
  async startSession(request: StartMeetSafeRequest): Promise<MeetSafeSession> {
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.START,
      request,
      { requiresAuth: true }
    );
  }

  /**
   * Send real-time GPS telemetry ping.
   */
  async updateLocation(
    sessionId: string,
    request: UpdateLocationRequest
  ): Promise<MeetSafeSession> {
    return apiClient.put<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.LOCATION(sessionId),
      request,
      { requiresAuth: true }
    );
  }

  /**
   * Confirm safety ("I'm Safe"), ending the session and notifying the friend.
   */
  async markSafe(sessionId: string): Promise<MeetSafeSession> {
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.SAFE(sessionId),
      {},
      { requiresAuth: true }
    );
  }

  /**
   * Extend the ongoing meeting duration by additional minutes.
   */
  async extendSession(
    sessionId: string,
    additionalMinutes: number
  ): Promise<MeetSafeSession> {
    const payload: ExtendMeetSafeRequest = { additionalMinutes };
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.EXTEND(sessionId),
      payload,
      { requiresAuth: true }
    );
  }

  /**
   * Panic SOS trigger: immediately alert the trusted friend with emergency status.
   */
  async triggerEmergency(sessionId: string): Promise<MeetSafeSession> {
    return apiClient.post<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.EMERGENCY(sessionId),
      {},
      { requiresAuth: true }
    );
  }

  /**
   * The open session this user is in (as initiator or trusted friend), or null when there is none
   * (HTTP 204). Network and server errors are thrown, so a flaky connection never looks like
   * "the session ended" and never stops location sharing mid-meeting.
   */
  async getActiveSession(): Promise<MeetSafeSession | null> {
    const session = await apiClient.get<MeetSafeSession | null>(MEETSAFE_ENDPOINTS.ACTIVE, {
      requiresAuth: true,
    });
    return session && typeof session === 'object' && session.id ? session : null;
  }

  /**
   * Cancel an ongoing safety session (initiator only).
   */
  async cancelSession(sessionId: string): Promise<MeetSafeSession> {
    return apiClient.delete<MeetSafeSession>(
      MEETSAFE_ENDPOINTS.BY_ID(sessionId),
      { requiresAuth: true }
    );
  }

}

export const meetSafeApi = new MeetSafeApi();

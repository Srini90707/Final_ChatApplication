import { QR_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { storageService } from '@/services/storage/storageService';
import { QrClaimResponseDto, QrTokenDto } from '@/types/connection';

class QrApi {
  private async getCurrentUserId(): Promise<string | undefined> {
    const session = await storageService.getAuthSession();
    return session?.user?.mobileNumber || session?.user?.id;
  }

  /**
   * Fetch or create the active QR token for the authenticated user.
   */
  async getMyQrToken(): Promise<QrTokenDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.get<QrTokenDto>(QR_ENDPOINTS.MY_TOKEN, {
      params: currentUserId ? { userId: currentUserId } : undefined,
    });
  }

  /**
   * Invalidate prior QR codes and generate a fresh token.
   */
  async regenerateToken(): Promise<QrTokenDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.post<QrTokenDto>(
      QR_ENDPOINTS.REGENERATE,
      undefined,
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }

  /**
   * Update the instant-connect setting (true: instant connect, false: approval request).
   */
  async updateSettings(instantConnect: boolean): Promise<QrTokenDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.put<QrTokenDto>(
      QR_ENDPOINTS.SETTINGS,
      { instantConnect },
      { params: currentUserId ? { userId: currentUserId } : undefined }
    );
  }

  /**
   * Claim a scanned QR token to connect with the target user.
   */
  async claimToken(token: string): Promise<QrClaimResponseDto> {
    const currentUserId = await this.getCurrentUserId();
    return apiClient.post<QrClaimResponseDto>(QR_ENDPOINTS.CLAIM, {
      token,
      scannerUserId: currentUserId,
    });
  }
}

export const qrApi = new QrApi();

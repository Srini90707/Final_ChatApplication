import { USER_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';

/**
 * UserApi provides network and mock transport for user search and profile operations.
 */
class UserApi {
  /**
   * Upload user's E2EE public key to the backend
   * Endpoint: POST /user/public-key
   */
  async updatePublicKey(number: string, publicKey: string): Promise<boolean> {
    try {
      // Authenticated: the server binds the key to the signed-in user, never to a body number.
      await apiClient.post(USER_ENDPOINTS.PUBLIC_KEY, { number, publicKey });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Fetch recipient's E2EE public key from the backend
   * Endpoint: GET /user/public-key/{number}
   */
  async getPublicKey(number: string): Promise<string | null> {
    try {
      const result = await apiClient.get<{ success: boolean; publicKey?: string }>(
        USER_ENDPOINTS.GET_PUBLIC_KEY(number)
      );
      return result.publicKey || null;
    } catch {
      return null;
    }
  }
}

export const userApi = new UserApi();

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiClient } from '@/services/api/apiClient';
import { authService } from '@/services/auth/authService';
import { serverConfigService } from '@/services/config/serverConfigService';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import { notificationService } from '@/services/notification/notificationService';
import { storageService } from '@/services/storage/storageService';
import { CACHE_KEYS, cacheStore } from '@/services/storage/cacheStore';
import { websocketService } from '@/services/websocket/websocketService';
import { cryptoService } from '@/services/crypto/cryptoService';
import { AuthState } from '@/types/auth';
import { User } from '@/types/user';

interface AuthContextValue extends AuthState {
  login: (token: string, user: User) => Promise<void>;
  register: (token: string, user: User) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updatedFields: Partial<User>) => Promise<void>;
  restoreSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    isLoading: true,
    user: null,
    accessToken: null,
  });

  const restoreSession = useCallback(async () => {
    try {
      const session = await storageService.getAuthSession();
      if (session && session.token && session.user) {
        websocketService.connect(session.user.id);
        notificationService.registerForPushNotificationsAsync(session.user.mobileNumber || session.user.id);
        cryptoService.initKeys(session.user.mobileNumber || session.user.id).catch(console.warn);
        setAuthState({
          isAuthenticated: true,
          isLoading: false,
          user: session.user,
          accessToken: session.token,
        });
        return;
      }
    } catch {
      // Fallback to unauthenticated on error
    }

    setAuthState({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      accessToken: null,
    });
  }, []);

  useEffect(() => {
    let isMounted = true;

    apiClient.setOnSessionExpired(() => {
      if (!isMounted) return;
      websocketService.disconnect();
      setAuthState({
        isAuthenticated: false,
        isLoading: false,
        user: null,
        accessToken: null,
      });
    });

    serverConfigService
      .init()
      .then(() => storageService.getAuthSession())
      .then(async (session) => {
        if (session && session.token && session.user) {
          // Warm the conversation-list cache while restoring the session, so the Chats tab can
          // paint the last known list on its first frame (no skeleton flash). Bounded, so a slow
          // disk can never delay start-up by more than a few hundred milliseconds.
          await Promise.race([
            cacheStore.get(CACHE_KEYS.conversations).catch(() => undefined),
            new Promise((resolve) => setTimeout(resolve, 300)),
          ]);
        }
        return session;
      })
      .then((session) => {
        if (!isMounted) return;
        if (session && session.token && session.user) {
          websocketService.connect(session.user.id);
          notificationService.getOrFetchToken(session.user.mobileNumber || session.user.id);
          cryptoService.initKeys(session.user.mobileNumber || session.user.id).catch(console.warn);
          setAuthState({
            isAuthenticated: true,
            isLoading: false,
            user: session.user,
            accessToken: session.token,
          });
        } else {
          setAuthState({
            isAuthenticated: false,
            isLoading: false,
            user: null,
            accessToken: null,
          });
        }
      })
      .catch(() => {
        if (isMounted) {
          setAuthState({
            isAuthenticated: false,
            isLoading: false,
            user: null,
            accessToken: null,
          });
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (token: string, user: User) => {
    websocketService.connect(user.id);
    // Push-token registration runs in the background: nothing below depends on it, and awaiting
    // the FCM round trip kept the login button spinning for seconds before navigating.
    notificationService.getOrFetchToken(user.mobileNumber || user.id).catch(() => {});
    cryptoService.initKeys(user.mobileNumber || user.id).catch(console.warn);
    setAuthState({
      isAuthenticated: true,
      isLoading: false,
      user,
      accessToken: token,
    });
  }, []);

  const register = useCallback(async (token: string, user: User) => {
    websocketService.connect(user.id);
    notificationService.getOrFetchToken(user.mobileNumber || user.id).catch(() => {});
    cryptoService.initKeys(user.mobileNumber || user.id).catch(console.warn);
    setAuthState({
      isAuthenticated: true,
      isLoading: false,
      user,
      accessToken: token,
    });
  }, []);

  const updateUser = useCallback(
    async (updatedFields: Partial<User>) => {
      if (!authState.user || !authState.accessToken) return;

      const mergedUser: User = {
        ...authState.user,
        ...updatedFields,
      };

      await storageService.saveAuthSession(authState.accessToken, mergedUser);

      setAuthState((prev) => ({
        ...prev,
        user: mergedUser,
      }));
    },
    [authState.user, authState.accessToken]
  );

  const logout = useCallback(async () => {
    await authService.logout();
    // Local caches hold decrypted messages and conversation previews: never leave them for the
    // next account that signs in on this device.
    cryptoService.clearCaches();
    await cacheStore.clearAll().catch(() => {});
    await chatMuteApi.clear();
    setAuthState({
      isAuthenticated: false,
      isLoading: false,
      user: null,
      accessToken: null,
    });
  }, []);

  const value = useMemo(
    () => ({
      ...authState,
      login,
      register,
      logout,
      updateUser,
      restoreSession,
    }),
    [authState, login, register, logout, updateUser, restoreSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

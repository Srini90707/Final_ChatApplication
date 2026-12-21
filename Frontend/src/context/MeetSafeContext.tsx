import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Alert, AppState, AppStateStatus } from 'react-native';
import * as Location from 'expo-location';
import { useAuth } from '@/hooks/useAuth';
import { meetSafeApi } from '@/services/meetsafe/meetSafeApi';
import { websocketService } from '@/services/websocket/websocketService';
import { MeetSafeSession, StartMeetSafeRequest } from '@/types/meetsafe';
import { toEpochMs } from '@/utils/dateUtils';

export interface MeetSafeContextValue {
  activeSession: MeetSafeSession | null;
  isLoading: boolean;
  isInitiator: boolean;
  secondsRemaining: number;
  isCheckinPromptVisible: boolean;
  isEmergencyAlertVisible: boolean;
  isStartModalOpen: boolean;
  startModalPartner: { id: string; name: string; avatar?: string } | null;
  isLiveTrackingOpen: boolean;
  startSession: (
    trustedFriendId: string,
    durationMinutes: number,
    note?: string
  ) => Promise<MeetSafeSession>;
  confirmSafe: () => Promise<void>;
  extendSession: (additionalMinutes: number) => Promise<void>;
  triggerEmergency: () => Promise<void>;
  cancelSession: () => Promise<void>;
  openStartModal: (partner: { id: string; name: string; avatar?: string }) => void;
  closeStartModal: () => void;
  openLiveTracking: () => void;
  closeLiveTracking: () => void;
  dismissCheckinPrompt: () => void;
  dismissEmergencyAlert: () => void;
  refreshActiveSession: () => Promise<void>;
}

const MeetSafeContext = createContext<MeetSafeContextValue | undefined>(undefined);

export const MeetSafeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, isAuthenticated } = useAuth();
  const currentUserId = user?.mobileNumber || user?.id || '';

  const [activeSession, setActiveSession] = useState<MeetSafeSession | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);
  const [isCheckinPromptVisible, setIsCheckinPromptVisible] = useState(false);
  const [isEmergencyAlertVisible, setIsEmergencyAlertVisible] = useState(false);
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [startModalPartner, setStartModalPartner] = useState<{
    id: string;
    name: string;
    avatar?: string;
  } | null>(null);
  const [isLiveTrackingOpen, setIsLiveTrackingOpen] = useState(false);

  const locationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isInitiator = Boolean(
    activeSession &&
      currentUserId &&
      (activeSession.isInitiator ||
        activeSession.userId.replace(/\D/g, '').slice(-10) ===
          currentUserId.replace(/\D/g, '').slice(-10))
  );

  /**
   * Fetch active session from API
   */
  const refreshActiveSession = useCallback(async () => {
    if (!isAuthenticated) {
      setActiveSession(null);
      return;
    }
    try {
      const session = await meetSafeApi.getActiveSession();
      setActiveSession(session);
    } catch {
      // Ignored
    }
  }, [isAuthenticated]);

  // Initial load on mount or auth change
  useEffect(() => {
    refreshActiveSession();
  }, [refreshActiveSession]);

  // AppState listener to refresh active session on resume
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refreshActiveSession();
      }
    });
    return () => sub.remove();
  }, [refreshActiveSession]);

  /**
   * Real-time WebSocket subscription to active session topic
   */
  useEffect(() => {
    if (!activeSession?.id) return;

    const unsub = websocketService.subscribeToMeetSafe(activeSession.id, (incoming: MeetSafeSession) => {
      if (!incoming) return;

      setActiveSession(incoming);

      if (incoming.status === 'AWAITING_CHECKIN') {
        setIsCheckinPromptVisible(true);
      } else if (incoming.status === 'EMERGENCY_ALERT') {
        setIsEmergencyAlertVisible(true);
      } else if (incoming.status === 'COMPLETED') {
        setIsCheckinPromptVisible(false);
        setIsEmergencyAlertVisible(false);
        Alert.alert('Meeting Concluded', 'The Meet Safe session has safely completed.');
        setActiveSession(null);
      } else if (incoming.status === 'CANCELLED') {
        setIsCheckinPromptVisible(false);
        setIsEmergencyAlertVisible(false);
        Alert.alert('Meeting Cancelled', 'The Meet Safe session has been cancelled.');
        setActiveSession(null);
      }
    });

    return () => unsub();
  }, [activeSession?.id]);

  /**
   * Seconds Remaining Countdown Timer
   */
  useEffect(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }

    if (!activeSession || activeSession.status === 'COMPLETED' || activeSession.status === 'CANCELLED') {
      setSecondsRemaining(0);
      return;
    }

    const calculateDiff = () => {
      // Server timestamps are UTC without a zone suffix: parse them like message timestamps.
      // new Date(...) read them as device-local time, so the countdown was off by the UTC offset.
      const deadline = toEpochMs(activeSession.checkinExpectedAt);
      const now = Date.now();
      const diffSecs = Math.max(0, Math.floor((deadline - now) / 1000));
      setSecondsRemaining(diffSecs);

      // Trigger check-in prompt if time reached 0 and not already prompted
      if (diffSecs <= 0 && activeSession.status === 'ACTIVE' && isInitiator) {
        setIsCheckinPromptVisible(true);
      }
    };

    calculateDiff();
    countdownIntervalRef.current = setInterval(calculateDiff, 1000);

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, [activeSession?.checkinExpectedAt, activeSession?.status, isInitiator]);

  /**
   * High-Precision Periodic GPS Telemetry (Initiator only)
   */
  useEffect(() => {
    if (locationIntervalRef.current) {
      clearInterval(locationIntervalRef.current);
      locationIntervalRef.current = null;
    }

    if (!activeSession?.id || !isInitiator) return;
    if (activeSession.status !== 'ACTIVE' && activeSession.status !== 'AWAITING_CHECKIN' && activeSession.status !== 'EMERGENCY_ALERT') {
      return;
    }

    const sendLocationPing = async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        if (loc?.coords && activeSession?.id) {
          await meetSafeApi.updateLocation(activeSession.id, {
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            accuracy: loc.coords.accuracy || undefined,
          });
        }
      } catch {
        // Location ping silently catches network or GPS timeouts
      }
    };

    // Initial ping
    sendLocationPing();

    // 20-second background cadence
    locationIntervalRef.current = setInterval(sendLocationPing, 20000);

    return () => {
      if (locationIntervalRef.current) {
        clearInterval(locationIntervalRef.current);
      }
    };
  }, [activeSession?.id, activeSession?.status, isInitiator]);

  /**
   * Action Handlers
   */
  const startSession = async (
    trustedFriendId: string,
    durationMinutes: number,
    note?: string
  ): Promise<MeetSafeSession> => {
    setIsLoading(true);
    try {
      let initialLat: number | undefined;
      let initialLng: number | undefined;
      let initialAcc: number | undefined;

      // Request location permission & coordinates
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          initialLat = loc.coords.latitude;
          initialLng = loc.coords.longitude;
          initialAcc = loc.coords.accuracy || undefined;
        }
      } catch {}

      const request: StartMeetSafeRequest = {
        trustedFriendId,
        durationMinutes,
        note: note?.trim() || undefined,
        initialLatitude: initialLat,
        initialLongitude: initialLng,
        initialAccuracy: initialAcc,
      };

      const created = await meetSafeApi.startSession(request);
      setActiveSession(created);
      setIsStartModalOpen(false);
      return created;
    } finally {
      setIsLoading(false);
    }
  };

  const confirmSafe = async () => {
    if (!activeSession?.id) return;
    setIsLoading(true);
    try {
      const updated = await meetSafeApi.markSafe(activeSession.id);
      setActiveSession(null);
      setIsCheckinPromptVisible(false);
      setIsEmergencyAlertVisible(false);
      Alert.alert('Safe and Sound', 'Your safety session has ended and your friend was notified.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to confirm safety.');
    } finally {
      setIsLoading(false);
    }
  };

  const extendSession = async (additionalMinutes: number) => {
    if (!activeSession?.id) return;
    setIsLoading(true);
    try {
      const updated = await meetSafeApi.extendSession(activeSession.id, additionalMinutes);
      setActiveSession(updated);
      setIsCheckinPromptVisible(false);
      Alert.alert('Extended', `Meeting extended by ${additionalMinutes} minutes.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to extend meeting.');
    } finally {
      setIsLoading(false);
    }
  };

  const triggerEmergency = async () => {
    if (!activeSession?.id) return;
    setIsLoading(true);
    try {
      const updated = await meetSafeApi.triggerEmergency(activeSession.id);
      setActiveSession(updated);
      setIsEmergencyAlertVisible(true);
      Alert.alert('Emergency Dispatched', 'Emergency alerts and your location have been sent to your trusted friend.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to trigger emergency.');
    } finally {
      setIsLoading(false);
    }
  };

  const cancelSession = async () => {
    if (!activeSession?.id) return;
    setIsLoading(true);
    try {
      await meetSafeApi.cancelSession(activeSession.id);
      setActiveSession(null);
      setIsCheckinPromptVisible(false);
      setIsEmergencyAlertVisible(false);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to cancel session.');
    } finally {
      setIsLoading(false);
    }
  };

  const openStartModal = (partner: { id: string; name: string; avatar?: string }) => {
    setStartModalPartner(partner);
    setIsStartModalOpen(true);
  };

  const closeStartModal = () => {
    setIsStartModalOpen(false);
    setStartModalPartner(null);
  };

  const openLiveTracking = () => setIsLiveTrackingOpen(true);
  const closeLiveTracking = () => setIsLiveTrackingOpen(false);
  const dismissCheckinPrompt = () => setIsCheckinPromptVisible(false);
  const dismissEmergencyAlert = () => setIsEmergencyAlertVisible(false);

  return (
    <MeetSafeContext.Provider
      value={{
        activeSession,
        isLoading,
        isInitiator,
        secondsRemaining,
        isCheckinPromptVisible,
        isEmergencyAlertVisible,
        isStartModalOpen,
        startModalPartner,
        isLiveTrackingOpen,
        startSession,
        confirmSafe,
        extendSession,
        triggerEmergency,
        cancelSession,
        openStartModal,
        closeStartModal,
        openLiveTracking,
        closeLiveTracking,
        dismissCheckinPrompt,
        dismissEmergencyAlert,
        refreshActiveSession,
      }}
    >
      {children}
    </MeetSafeContext.Provider>
  );
};

export const useMeetSafe = (): MeetSafeContextValue => {
  const context = useContext(MeetSafeContext);
  if (!context) {
    throw new Error('useMeetSafe must be used within a MeetSafeProvider');
  }
  return context;
};

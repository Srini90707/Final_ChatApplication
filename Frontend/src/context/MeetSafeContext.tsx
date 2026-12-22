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
import {
  getBackgroundLocationAccess,
  startMeetSafeTracking,
  stopMeetSafeTracking,
} from '@/services/meetsafe/meetSafeLocationTask';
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

const OPEN_STATUSES = ['ACTIVE', 'AWAITING_CHECKIN', 'EMERGENCY_ALERT'];

/** Explains "Allow all the time" before the OS prompt (on Android 11+ it opens Settings). */
function askToShareInBackground(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Keep sharing when your phone is locked?',
      'Meet Safe can keep sending your location to your trusted friend while the app is closed or ' +
        'your phone is locked. On the next screen choose "Allow all the time" (Android) or ' +
        '"Change to Always Allow" (iPhone). Location is shared only during this session.',
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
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
  // True while the OS-level background location task is sharing this session's position.
  const [backgroundTracking, setBackgroundTracking] = useState(false);
  const [trackingCheck, setTrackingCheck] = useState(0);

  const locationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Latest session for the socket listener, which is registered once.
  const activeSessionRef = useRef<MeetSafeSession | null>(null);
  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);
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
      stopMeetSafeTracking();
      setBackgroundTracking(false);
      return;
    }
    try {
      const session = await meetSafeApi.getActiveSession();
      setActiveSession(session);
      if (!session || !session.isInitiator) {
        // Ended while the app was closed (or we are only the friend): stop sharing location.
        stopMeetSafeTracking();
        setBackgroundTracking(false);
      }
      if (session?.status === 'AWAITING_CHECKIN' && session.isInitiator) {
        setIsCheckinPromptVisible(true);
      } else if (session?.status === 'EMERGENCY_ALERT') {
        setIsEmergencyAlertVisible(true);
      }
    } catch {
      // Offline or server error: keep the session we have (and keep sharing location); retry later.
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
        // The user may have just granted "Allow all the time" in Settings.
        setTrackingCheck((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, [refreshActiveSession]);

  /**
   * Real-time updates for every session this user is part of, on the private user queue. This is
   * also how the trusted friend's open app learns that a session has started, without a refresh.
   */
  useEffect(() => {
    if (!isAuthenticated) return;

    const unsubUpdates = websocketService.onMeetSafeUpdate((incoming: MeetSafeSession) => {
      if (!incoming?.id) return;
      const current = activeSessionRef.current;
      const ended = incoming.status === 'COMPLETED' || incoming.status === 'CANCELLED';

      if (ended) {
        // Only the session on screen; and the person who ended it already got their own feedback.
        if (current?.id !== incoming.id) return;
        if (incoming.isInitiator) {
          stopMeetSafeTracking();
          setBackgroundTracking(false);
        }
        setActiveSession(null);
        setIsCheckinPromptVisible(false);
        setIsEmergencyAlertVisible(false);
        if (!incoming.isInitiator) {
          Alert.alert(
            incoming.status === 'COMPLETED' ? 'Your friend is safe' : 'Meet Safe cancelled',
            incoming.status === 'COMPLETED'
              ? `${incoming.userName || 'Your friend'} confirmed they are safe.`
              : `${incoming.userName || 'Your friend'} cancelled the Meet Safe session.`
          );
        }
        return;
      }

      setActiveSession(incoming);
      if (incoming.status === 'AWAITING_CHECKIN') {
        if (incoming.isInitiator) setIsCheckinPromptVisible(true);
      } else if (incoming.status === 'EMERGENCY_ALERT') {
        setIsCheckinPromptVisible(false);
        if (current?.status !== 'EMERGENCY_ALERT') setIsEmergencyAlertVisible(true);
      } else if (incoming.status === 'ACTIVE') {
        setIsCheckinPromptVisible(false);
      }
    });

    // Updates sent while the socket was down are not replayed: catch up after every reconnect.
    const unsubConnection = websocketService.onConnectionChange((connected: boolean) => {
      if (connected) refreshActiveSession();
    });

    return () => {
      unsubUpdates();
      unsubConnection();
    };
  }, [isAuthenticated, refreshActiveSession]);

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

  const isOpenInitiatorSession = Boolean(
    activeSession?.id && isInitiator && OPEN_STATUSES.includes(activeSession.status)
  );

  /**
   * Background sharing (phone locked / app closed). Restarts the OS task after the app was
   * relaunched and when permission was granted from Settings. Never prompts: the permission
   * request happens only from the user's own "Start" action.
   */
  useEffect(() => {
    if (!isOpenInitiatorSession || !activeSession?.id) return;
    let cancelled = false;
    startMeetSafeTracking(activeSession.id, { requestPermission: false }).then((running) => {
      if (!cancelled) setBackgroundTracking(running);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpenInitiatorSession, activeSession?.id, trackingCheck]);

  const sharingInBackground = backgroundTracking && isOpenInitiatorSession;

  /**
   * In-app location pings every 20 s: the fallback while background sharing is not allowed
   * (only works while the app is open).
   */
  useEffect(() => {
    if (locationIntervalRef.current) {
      clearInterval(locationIntervalRef.current);
      locationIntervalRef.current = null;
    }

    if (!isOpenInitiatorSession || sharingInBackground || !activeSession?.id) return;
    const sessionId = activeSession.id;

    const sendLocationPing = async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        if (loc?.coords) {
          await meetSafeApi.updateLocation(sessionId, {
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            accuracy: loc.coords.accuracy || undefined,
          });
        }
      } catch {
        // Network or GPS timeout: the next ping retries.
      }
    };

    sendLocationPing();
    locationIntervalRef.current = setInterval(sendLocationPing, 20000);

    return () => {
      if (locationIntervalRef.current) {
        clearInterval(locationIntervalRef.current);
        locationIntervalRef.current = null;
      }
    };
  }, [isOpenInitiatorSession, sharingInBackground, activeSession?.id]);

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

      // Background sharing: explain first, then the OS prompt. Declining keeps in-app sharing.
      const access = await getBackgroundLocationAccess();
      let running = access.granted
        ? await startMeetSafeTracking(created.id, { requestPermission: false })
        : false;
      if (!running && access.canAsk && (await askToShareInBackground())) {
        running = await startMeetSafeTracking(created.id, { requestPermission: true });
      }
      setBackgroundTracking(running);
      if (!running) {
        Alert.alert(
          'Location shared while the app is open',
          'Your friend sees your location while ChatApp is open. To keep sharing when your phone is ' +
            'locked, allow location "All the time" for ChatApp in Settings.'
        );
      }
      return created;
    } finally {
      setIsLoading(false);
    }
  };

  const confirmSafe = async () => {
    if (!activeSession?.id) return;
    setIsLoading(true);
    try {
      await meetSafeApi.markSafe(activeSession.id);
      await stopMeetSafeTracking();
      setBackgroundTracking(false);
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
      await stopMeetSafeTracking();
      setBackgroundTracking(false);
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

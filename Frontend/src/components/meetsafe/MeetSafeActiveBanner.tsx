import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { useTheme } from '@/theme';

export interface MeetSafeActiveBannerProps {
  chatUserId?: string; // If supplied, only render if session involves this user
}

export const MeetSafeActiveBanner: React.FC<MeetSafeActiveBannerProps> = ({
  chatUserId,
}) => {
  const { theme } = useTheme();
  const {
    activeSession,
    isInitiator,
    secondsRemaining,
    confirmSafe,
    extendSession,
    triggerEmergency,
    openLiveTracking,
    isLoading,
  } = useMeetSafe();

  if (!activeSession) {
    return null;
  }

  // If in a specific chat screen, verify this session matches the conversation
  if (chatUserId) {
    const cleanChatId = chatUserId.replace(/\D/g, '').slice(-10);
    const sessionInitiator = (activeSession.userId || '').replace(/\D/g, '').slice(-10);
    const sessionFriend = (activeSession.trustedFriendId || '').replace(/\D/g, '').slice(-10);

    const matches = cleanChatId === sessionInitiator || cleanChatId === sessionFriend;
    if (!matches) {
      return null;
    }
  }

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const isEmergency = activeSession.status === 'EMERGENCY_ALERT';
  const isAwaiting = activeSession.status === 'AWAITING_CHECKIN';

  const bannerBg = isEmergency
    ? '#EF4444'
    : isAwaiting
    ? '#F59E0B'
    : '#14B8A6';

  return (
    <View style={[styles.container, { backgroundColor: bannerBg }]}>
      <TouchableOpacity
        style={styles.contentRow}
        onPress={openLiveTracking}
        activeOpacity={0.85}
      >
        <View style={styles.iconBadge}>
          <Ionicons
            name={isEmergency ? 'warning' : isAwaiting ? 'time' : 'shield-checkmark'}
            size={20}
            color="#FFFFFF"
          />
        </View>

        <View style={styles.infoCol}>
          <View style={styles.titleRow}>
            <Text style={styles.bannerTitle}>
              {isEmergency
                ? 'EMERGENCY ALERT ACTIVE'
                : isAwaiting
                ? 'Check-in Overdue'
                : 'Meet Safe Session Active'}
            </Text>
          </View>
          <Text style={styles.bannerSubtitle} numberOfLines={1}>
            {isInitiator
              ? `Guardian: ${activeSession.trustedFriendName && !/^\+?\d+$/.test(activeSession.trustedFriendName.trim()) ? activeSession.trustedFriendName : 'Trusted Friend'}`
              : `Tracking: ${activeSession.userName && !/^\+?\d+$/.test(activeSession.userName.trim()) ? activeSession.userName : 'Friend'}`}
            {' • '}
            {formatTime(secondsRemaining)} left
          </Text>
        </View>

        {/* Action Controls */}
        <View style={styles.buttonRow}>
          {isInitiator ? (
            <>
              <TouchableOpacity
                style={styles.safeButton}
                onPress={confirmSafe}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#14B8A6" size="small" />
                ) : (
                  <Text style={styles.safeButtonText}>{"I'm Safe"}</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sosButton}
                onPress={triggerEmergency}
                disabled={isLoading}
              >
                <Text style={styles.sosButtonText}>SOS</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={styles.viewButton}
              onPress={openLiveTracking}
            >
              <Text style={styles.viewButtonText}>Track Live</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  bannerSubtitle: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  safeButton: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  safeButtonText: {
    color: '#14B8A6',
    fontSize: 11,
    fontWeight: '700',
  },
  sosButton: {
    backgroundColor: '#B91C1C',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  sosButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  viewButton: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  viewButtonText: {
    color: '#1E3A8A',
    fontSize: 11,
    fontWeight: '700',
  },
});

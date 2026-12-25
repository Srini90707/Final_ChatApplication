import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar } from '@/components/common';
import { useCallActions } from '@/context/CallContext';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { useTheme } from '@/theme';

export const MeetSafeLiveModal: React.FC = () => {
  const { theme } = useTheme();
  const { startCall } = useCallActions();
  const {
    activeSession,
    isInitiator,
    secondsRemaining,
    isLiveTrackingOpen,
    closeLiveTracking,
    confirmSafe,
    extendSession,
    triggerEmergency,
    cancelSession,
    isLoading,
  } = useMeetSafe();

  if (!isLiveTrackingOpen || !activeSession) {
    return null;
  }

  const formatTime = (secs: number) => {
    const hours = Math.floor(secs / 3600);
    const minutes = Math.floor((secs % 3600) / 60);
    const seconds = secs % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m ${seconds}s`;
    }
    return `${minutes}m ${seconds}s`;
  };

  const handleOpenMaps = () => {
    if (activeSession.lastLatitude && activeSession.lastLongitude) {
      const lat = activeSession.lastLatitude;
      const lng = activeSession.lastLongitude;
      const label = encodeURIComponent(activeSession.userName || 'Meet Safe User');
      const url = Platform.select({
        ios: `maps:0,0?q=${label}@${lat},${lng}`,
        android: `geo:0,0?q=${lat},${lng}(${label})`,
        default: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      });
      Linking.openURL(url!).catch(() => {
        Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
      });
    } else {
      Alert.alert('Location Pending', 'Waiting for initial GPS coordinates from user device.');
    }
  };

  const handleCallFriend = () => {
    const targetId = isInitiator
      ? activeSession.trustedFriendId
      : activeSession.userId;
    const targetName = isInitiator
      ? activeSession.trustedFriendName
      : activeSession.userName;
    if (targetId) {
      startCall(targetId, targetName || 'Friend', 'VOICE');
    }
  };

  const isEmergency = activeSession.status === 'EMERGENCY_ALERT';
  const isAwaiting = activeSession.status === 'AWAITING_CHECKIN';

  const statusColor = isEmergency ? '#EF4444' : isAwaiting ? '#F59E0B' : '#14B8A6';
  const statusLabel = isEmergency
    ? 'EMERGENCY ALERT'
    : isAwaiting
    ? 'Awaiting Safety Check-in'
    : 'Safety Session Active';

  return (
    <Modal
      visible={isLiveTrackingOpen}
      transparent
      animationType="slide"
      onRequestClose={closeLiveTracking}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.container,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={[styles.statusBadge, { backgroundColor: `${statusColor}20` }]}>
                <Ionicons
                  name={isEmergency ? 'warning' : 'shield-checkmark'}
                  size={18}
                  color={statusColor}
                />
                <Text style={[styles.statusText, { color: statusColor }]}>
                  {statusLabel}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={closeLiveTracking} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Timer Hero Card */}
            <View style={[styles.heroCard, { backgroundColor: `${statusColor}15`, borderColor: `${statusColor}30` }]}>
              <Text style={[styles.heroLabel, { color: theme.colors.textSecondary }]}>
                {isEmergency ? 'TIME SINCE EMERGENCY' : 'TIME REMAINING'}
              </Text>
              <Text style={[styles.heroTimer, { color: statusColor }]}>
                {formatTime(secondsRemaining)}
              </Text>
              {activeSession.note ? (
                <View style={styles.noteBox}>
                  <Ionicons name="bookmark-outline" size={14} color={theme.colors.textSecondary} />
                  <Text style={[styles.noteText, { color: theme.colors.textPrimary }]}>
                    {`"${activeSession.note}"`}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Participants Card */}
            <View style={[styles.card, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
              <View style={styles.participantRow}>
                <Avatar name={activeSession.userName || 'Initiator'} size="md" />
                <View style={styles.participantInfo}>
                  <Text style={[styles.participantRole, { color: theme.colors.textSecondary }]}>
                    Meeting Attendant
                  </Text>
                  <Text style={[styles.participantName, { color: theme.colors.textPrimary }]}>
                    {activeSession.userName && !/^\+?\d+$/.test(activeSession.userName.trim()) ? activeSession.userName : 'Attendant'}
                  </Text>
                </View>
                {isInitiator && (
                  <View style={styles.youBadge}>
                    <Text style={styles.youBadgeText}>YOU</Text>
                  </View>
                )}
              </View>

              <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

              <View style={styles.participantRow}>
                <Avatar name={activeSession.trustedFriendName || 'Friend'} size="md" />
                <View style={styles.participantInfo}>
                  <Text style={[styles.participantRole, { color: theme.colors.textSecondary }]}>
                    Designated Guardian
                  </Text>
                  <Text style={[styles.participantName, { color: theme.colors.textPrimary }]}>
                    {activeSession.trustedFriendName && !/^\+?\d+$/.test(activeSession.trustedFriendName.trim()) ? activeSession.trustedFriendName : 'Designated Guardian'}
                  </Text>
                </View>
                {!isInitiator && (
                  <View style={styles.youBadge}>
                    <Text style={styles.youBadgeText}>YOU</Text>
                  </View>
                )}
              </View>
            </View>

            {/* Telemetry Card */}
            <View style={[styles.card, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
              <Text style={[styles.cardTitle, { color: theme.colors.textPrimary }]}>
                Live GPS Telemetry
              </Text>

              {activeSession.lastLatitude && activeSession.lastLongitude ? (
                <>
                  <View style={styles.telemetryRow}>
                    <View style={styles.telemetryItem}>
                      <Ionicons name="location" size={16} color="#6B7AF5" />
                      <Text style={[styles.telemetryValue, { color: theme.colors.textPrimary }]}>
                        {activeSession.lastLatitude.toFixed(5)}, {activeSession.lastLongitude.toFixed(5)}
                      </Text>
                    </View>
                    {activeSession.batteryLevel !== undefined && (
                      <View style={styles.telemetryItem}>
                        <Ionicons
                          name={activeSession.batteryLevel > 20 ? 'battery-charging' : 'battery-dead'}
                          size={16}
                          color={activeSession.batteryLevel > 20 ? '#14B8A6' : '#EF4444'}
                        />
                        <Text style={[styles.telemetryValue, { color: theme.colors.textPrimary }]}>
                          {activeSession.batteryLevel}% Battery
                        </Text>
                      </View>
                    )}
                  </View>

                  <TouchableOpacity
                    style={[styles.mapsButton, { backgroundColor: '#6B7AF5' }]}
                    onPress={handleOpenMaps}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="navigate" size={16} color="#FFFFFF" />
                    <Text style={styles.mapsButtonText}>Open in Maps Navigation</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <View style={styles.pendingLocationBox}>
                  <ActivityIndicator size="small" color="#6B7AF5" />
                  <Text style={[styles.pendingLocationText, { color: theme.colors.textSecondary }]}>
                    Acquiring live satellite coordinates...
                  </Text>
                </View>
              )}
            </View>

            {/* Controls */}
            <View style={styles.buttonStack}>
              {isInitiator ? (
                <>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#14B8A6' }]}
                    onPress={confirmSafe}
                    disabled={isLoading}
                  >
                    <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                    <Text style={styles.actionBtnText}>{"Confirm I'm Safe"}</Text>
                  </TouchableOpacity>

                  <View style={styles.twoBtnRow}>
                    <TouchableOpacity
                      style={[styles.halfBtn, { backgroundColor: '#F59E0B' }]}
                      onPress={() => extendSession(15)}
                      disabled={isLoading}
                    >
                      <Ionicons name="add" size={18} color="#FFFFFF" />
                      <Text style={styles.halfBtnText}>+15 Mins</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.halfBtn, { backgroundColor: '#F59E0B' }]}
                      onPress={() => extendSession(30)}
                      disabled={isLoading}
                    >
                      <Ionicons name="add" size={18} color="#FFFFFF" />
                      <Text style={styles.halfBtnText}>+30 Mins</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}
                    onPress={triggerEmergency}
                    disabled={isLoading}
                  >
                    <Ionicons name="warning" size={20} color="#FFFFFF" />
                    <Text style={styles.actionBtnText}>Trigger Emergency SOS</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.cancelBtn, { borderColor: theme.colors.border }]}
                    onPress={() => {
                      Alert.alert(
                        'Cancel Safety Session',
                        'Are you sure you want to end this safety session?',
                        [
                          { text: 'No', style: 'cancel' },
                          { text: 'Cancel Session', style: 'destructive', onPress: cancelSession },
                        ]
                      );
                    }}
                    disabled={isLoading}
                  >
                    <Text style={[styles.cancelBtnText, { color: theme.colors.textSecondary }]}>
                      Cancel Session
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#4F5FE6' }]}
                    onPress={handleCallFriend}
                  >
                    <Ionicons name="call" size={20} color="#FFFFFF" />
                    <Text style={styles.actionBtnText}>Call Friend Now</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}
                    onPress={triggerEmergency}
                    disabled={isLoading}
                  >
                    <Ionicons name="warning" size={20} color="#FFFFFF" />
                    <Text style={styles.actionBtnText}>Trigger Emergency Alert</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  container: {
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  scrollContent: {
    paddingBottom: 24,
  },
  heroCard: {
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 16,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 4,
  },
  heroTimer: {
    fontSize: 36,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  noteText: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  card: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 12,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  participantInfo: {
    flex: 1,
    marginLeft: 12,
  },
  participantRole: {
    fontSize: 11,
    fontWeight: '500',
  },
  participantName: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  youBadge: {
    backgroundColor: '#3B82F620',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  youBadgeText: {
    color: '#6B7AF5',
    fontSize: 10,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  telemetryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  telemetryValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  mapsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
  },
  mapsButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  pendingLocationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  pendingLocationText: {
    fontSize: 12,
  },
  buttonStack: {
    gap: 10,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  twoBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 12,
    borderRadius: 14,
  },
  halfBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  cancelBtn: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});

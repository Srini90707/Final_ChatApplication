import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar } from '@/components/common';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { useTheme } from '@/theme';

const DURATION_PRESETS = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
];

export const StartMeetSafeModal: React.FC = () => {
  const { theme } = useTheme();
  const {
    isStartModalOpen,
    startModalPartner,
    closeStartModal,
    startSession,
    isLoading,
  } = useMeetSafe();

  const [selectedDuration, setSelectedDuration] = useState<number>(30);
  const [meetingNote, setMeetingNote] = useState<string>('');

  if (!isStartModalOpen || !startModalPartner) {
    return null;
  }

  const handleStart = async () => {
    try {
      await startSession(startModalPartner.id, selectedDuration, meetingNote);
    } catch {
      // Error handled inside context
    }
  };

  return (
    <Modal
      visible={isStartModalOpen}
      transparent
      animationType="slide"
      onRequestClose={closeStartModal}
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
              <View style={[styles.shieldIconContainer, { backgroundColor: '#10B98120' }]}>
                <Ionicons name="shield-checkmark" size={24} color="#14B8A6" />
              </View>
              <View>
                <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
                  Meet Safe
                </Text>
                <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                  Real-time Safety Session
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={closeStartModal} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Trusted Friend Card */}
          <View
            style={[
              styles.friendCard,
              { backgroundColor: theme.colors.background, borderColor: theme.colors.border },
            ]}
          >
            <Avatar
              uri={startModalPartner.avatar}
              name={startModalPartner.name}
              size="md"
            />
            <View style={styles.friendInfo}>
              <Text style={[styles.friendLabel, { color: theme.colors.textSecondary }]}>
                Designated Guardian
              </Text>
              <Text style={[styles.friendName, { color: theme.colors.textPrimary }]} numberOfLines={1}>
                {startModalPartner.name}
              </Text>
            </View>
            <Ionicons name="lock-closed" size={18} color="#14B8A6" />
          </View>

          {/* Duration Selector */}
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Meeting Duration
          </Text>
          <View style={styles.presetRow}>
            {DURATION_PRESETS.map((p) => {
              const isSelected = selectedDuration === p.minutes;
              return (
                <TouchableOpacity
                  key={p.minutes}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: isSelected ? '#14B8A6' : theme.colors.background,
                      borderColor: isSelected ? '#14B8A6' : theme.colors.border,
                    },
                  ]}
                  onPress={() => setSelectedDuration(p.minutes)}
                >
                  <Text
                    style={[
                      styles.presetText,
                      { color: isSelected ? '#FFFFFF' : theme.colors.textPrimary },
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Optional Note */}
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Meeting Note (Optional)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.border,
                color: theme.colors.textPrimary,
              },
            ]}
            placeholder="e.g., Coffee at Blue Tokai with Alex"
            placeholderTextColor={theme.colors.textSecondary}
            value={meetingNote}
            onChangeText={setMeetingNote}
            maxLength={100}
          />

          {/* Information Notice */}
          <View style={[styles.infoBanner, { backgroundColor: '#3B82F615' }]}>
            <Ionicons name="information-circle-outline" size={20} color="#6B7AF5" />
            <Text style={[styles.infoText, { color: theme.colors.textPrimary }]}>
              {startModalPartner.name} will receive live GPS telemetry. When the timer concludes, you must confirm you are safe within 5 minutes.
            </Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.cancelButton, { borderColor: theme.colors.border }]}
              onPress={closeStartModal}
              disabled={isLoading}
            >
              <Text style={[styles.cancelText, { color: theme.colors.textSecondary }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.startButton, { backgroundColor: '#14B8A6' }]}
              onPress={handleStart}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
                  <Text style={styles.startText}>Start Safe Meeting</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 24,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  shieldIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  friendInfo: {
    flex: 1,
    marginLeft: 12,
  },
  friendLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  friendName: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 16,
  },
  infoBanner: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 14,
    gap: 10,
    alignItems: 'center',
    marginBottom: 20,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  startButton: {
    flex: 2,
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

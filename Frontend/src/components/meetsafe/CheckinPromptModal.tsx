import React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMeetSafe } from '@/context/MeetSafeContext';
import { useTheme } from '@/theme';

export const CheckinPromptModal: React.FC = () => {
  const { theme } = useTheme();
  const {
    activeSession,
    isCheckinPromptVisible,
    confirmSafe,
    extendSession,
    triggerEmergency,
    dismissCheckinPrompt,
    isLoading,
  } = useMeetSafe();

  if (!isCheckinPromptVisible || !activeSession) {
    return null;
  }

  const guardianName = activeSession.trustedFriendName && !/^\+?\d+$/.test(activeSession.trustedFriendName.trim())
    ? activeSession.trustedFriendName
    : 'your designated guardian';

  return (
    <Modal
      visible={isCheckinPromptVisible}
      transparent
      animationType="fade"
      onRequestClose={dismissCheckinPrompt}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderColor: '#F59E0B' },
          ]}
        >
          {/* Animated Warning Icon */}
          <View style={styles.iconCircle}>
            <Ionicons name="time" size={36} color="#FFFFFF" />
          </View>

          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
            Meeting Ended: Are You Okay?
          </Text>

          <Text style={[styles.description, { color: theme.colors.textSecondary }]}>
            Your scheduled Meet Safe duration has ended. Please confirm you are safe within{' '}
            <Text style={{ fontWeight: '700', color: '#F59E0B' }}>5 minutes</Text> or an emergency
            alert with your live location will automatically escalate to{' '}
            <Text style={{ fontWeight: '700', color: theme.colors.textPrimary }}>
              {guardianName}
            </Text>
            .
          </Text>

          {/* Primary Action: I'm Safe */}
          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: '#14B8A6' }]}
            onPress={confirmSafe}
            disabled={isLoading}
            activeOpacity={0.8}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={22} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>{"I'm Safe"}</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Secondary Action: Extend Meeting */}
          <TouchableOpacity
            style={[styles.secondaryButton, { backgroundColor: '#F59E0B' }]}
            onPress={() => extendSession(15)}
            disabled={isLoading}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
            <Text style={styles.secondaryButtonText}>Extend 15 Minutes</Text>
          </TouchableOpacity>

          {/* Emergency Escalation Button */}
          <TouchableOpacity
            style={styles.emergencyButton}
            onPress={triggerEmergency}
            disabled={isLoading}
            activeOpacity={0.8}
          >
            <Ionicons name="warning-outline" size={18} color="#EF4444" />
            <Text style={styles.emergencyButtonText}>Trigger Emergency SOS Now</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 2,
    padding: 24,
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    elevation: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  primaryButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    marginBottom: 12,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 16,
    marginBottom: 16,
  },
  secondaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  emergencyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  emergencyButtonText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '700',
  },
});

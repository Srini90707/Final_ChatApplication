import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MuteDuration } from '@/services/chat/chatMuteApi';
import { useTheme } from '@/theme';

export interface MuteDurationModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (duration: MuteDuration) => void;
  targetName?: string;
}

interface DurationItem {
  id: MuteDuration;
  label: string;
  sublabel: string;
}

const DURATION_OPTIONS: DurationItem[] = [
  { id: 'EIGHT_HOURS', label: '8 Hours', sublabel: 'Muted until tomorrow morning' },
  { id: 'ONE_WEEK', label: '1 Week', sublabel: 'Muted for the next 7 days' },
  { id: 'ALWAYS', label: 'Always', sublabel: 'Muted until you turn it back on' },
];

export const MuteDurationModal: React.FC<MuteDurationModalProps> = ({
  visible,
  onClose,
  onConfirm,
  targetName = 'this chat',
}) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [selectedDuration, setSelectedDuration] = useState<MuteDuration>('EIGHT_HOURS');

  if (!visible) return null;

  const handleConfirm = () => {
    onConfirm(selectedDuration);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.container,
            {
              backgroundColor: theme.isDark ? '#171B2E' : '#FFFFFF',
              borderColor: theme.isDark ? '#1E2339' : '#E5E7EB',
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Handle bar */}
          <View style={styles.handleContainer}>
            <View style={[styles.handleBar, { backgroundColor: theme.isDark ? '#3A4063' : '#D1D5DB' }]} />
          </View>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Ionicons name="notifications-off-outline" size={24} color="#F59E0B" />
            </View>
            <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
              Mute notifications
            </Text>
            <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
              Notifications from {targetName} will be silenced. You can still read messages whenever you open the chat.
            </Text>
          </View>

          {/* Options */}
          <View style={styles.optionsList}>
            {DURATION_OPTIONS.map((opt) => {
              const isSelected = selectedDuration === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.optionRow,
                    {
                      backgroundColor: isSelected
                        ? theme.isDark ? 'rgba(84, 101, 240, 0.12)' : '#EEF0FE'
                        : 'transparent',
                      borderColor: isSelected ? '#5465F0' : theme.isDark ? '#1E2339' : '#F3F4F6',
                    },
                  ]}
                  onPress={() => setSelectedDuration(opt.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.radioOuter}>
                    {isSelected && <View style={styles.radioInner} />}
                  </View>
                  <View style={styles.optionTexts}>
                    <Text
                      style={[
                        styles.optionLabel,
                        { color: isSelected ? '#5465F0' : theme.colors.textPrimary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    <Text style={[styles.optionSublabel, { color: theme.colors.textSecondary }]}>
                      {opt.sublabel}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Action Buttons */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                { backgroundColor: theme.isDark ? '#1E2339' : '#F3F4F6' },
              ]}
              onPress={onClose}
              activeOpacity={0.75}
            >
              <Text style={[styles.cancelText, { color: theme.colors.textPrimary }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.confirmBtn}
              onPress={handleConfirm}
              activeOpacity={0.8}
            >
              <Text style={styles.confirmText}>Mute</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  container: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  header: {
    alignItems: 'center',
    marginVertical: 14,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  optionsList: {
    gap: 10,
    marginVertical: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#5465F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#5465F0',
  },
  optionTexts: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  optionSublabel: {
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
    marginBottom: 8,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#5465F0',
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});


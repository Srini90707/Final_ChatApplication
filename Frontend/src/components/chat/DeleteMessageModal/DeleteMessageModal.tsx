import React from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '@/theme';

export interface DeleteMessageModalProps {
  visible: boolean;
  onClose: () => void;
  canDeleteForEveryone?: boolean;
  onDeleteForEveryone?: () => void;
  onDeleteForMe: () => void;
}

export const DeleteMessageModal: React.FC<DeleteMessageModalProps> = ({
  visible,
  onClose,
  canDeleteForEveryone = false,
  onDeleteForEveryone,
  onDeleteForMe,
}) => {
  const { theme } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.dialogCard,
                {
                  backgroundColor: theme.isDark ? '#2A2F4F' : '#FFFFFF',
                  borderColor: theme.isDark ? '#3A4063' : '#EEF0F8',
                },
              ]}
            >
              {/* Header Icon & Title */}
              <View style={styles.header}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor: theme.isDark
                        ? 'rgba(239, 68, 68, 0.2)'
                        : 'rgba(239, 68, 68, 0.1)',
                    },
                  ]}
                >
                  <Ionicons name="trash-outline" size={20} color="#EF4444" />
                </View>
                <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
                  Delete message?
                </Text>
                <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
                  {canDeleteForEveryone
                    ? 'Delete this message for everyone or for yourself only?'
                    : 'This message will be deleted for you.'}
                </Text>
              </View>

              {/* Action Buttons Stack */}
              <View style={styles.actionsContainer}>
                {canDeleteForEveryone && (
                  <TouchableOpacity
                    style={[styles.button, styles.btnDeleteEveryone]}
                    onPress={() => {
                      onClose();
                      onDeleteForEveryone?.();
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="trash" size={17} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.btnDeleteEveryoneText}>Delete for everyone</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={[
                    styles.button,
                    styles.btnDeleteForMe,
                    {
                      backgroundColor: theme.isDark ? '#3A4063' : '#EEF0F8',
                      borderColor: theme.isDark ? '#4A5175' : '#E3E6F2',
                    },
                  ]}
                  onPress={() => {
                    onClose();
                    onDeleteForMe();
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="person-remove-outline"
                    size={17}
                    color={theme.colors.textPrimary}
                    style={{ marginRight: 8 }}
                  />
                  <Text style={[styles.btnDeleteForMeText, { color: theme.colors.textPrimary }]}>
                    Delete for me
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.button, styles.btnCancel]}
                  onPress={onClose}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.btnCancelText, { color: theme.colors.textMuted }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 290,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
    borderWidth: 1,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 10,
  },
  header: {
    alignItems: 'center',
    width: '100%',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 17.5,
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  actionsContainer: {
    width: '100%',
    gap: 8,
  },
  button: {
    width: '100%',
    height: 40,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnDeleteEveryone: {
    backgroundColor: '#EF4444',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  btnDeleteEveryoneText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: -0.1,
  },
  btnDeleteForMe: {
    borderWidth: 1,
  },
  btnDeleteForMeText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  btnCancel: {
    height: 36,
    backgroundColor: 'transparent',
    marginTop: 0,
  },
  btnCancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
});

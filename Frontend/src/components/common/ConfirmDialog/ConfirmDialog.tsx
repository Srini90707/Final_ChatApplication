import React from 'react';
import {
  Modal,
  Pressable,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Theme, useTheme, useThemedStyles } from '@/theme';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** Icon shown in the round badge above the title. */
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** Red confirm button and icon, for actions that break or remove something. */
  destructive?: boolean;
  /** Shows a spinner on the confirm button and keeps the dialog open. */
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Themed replacement for Alert.alert confirmations: follows light and dark mode. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  visible,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  icon = 'help-circle-outline',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isDark = theme.isDark;
  const accent = destructive ? (isDark ? '#F87171' : '#E5484D') : '#5465F0';
  const close = () => {
    if (!loading) onCancel();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <Pressable style={styles.overlay} onPress={close}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={[styles.iconBadge, { backgroundColor: `${accent}${isDark ? '24' : '1A'}` }]}>
            <Ionicons name={icon} size={26} color={accent} />
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <View style={styles.buttonsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={close}
              disabled={loading}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>{cancelText}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.confirmBtn, { backgroundColor: destructive ? (isDark ? '#DC3F45' : '#E5484D') : '#5465F0' }]}
              onPress={onConfirm}
              disabled={loading}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmText}>{confirmText}</Text>
              )}
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const createStyles = (theme: Theme) => {
  const isDark = theme.isDark;
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(5, 7, 15, 0.72)' : 'rgba(20, 24, 45, 0.45)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
    },
    card: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: isDark ? '#171B2E' : '#FFFFFF',
      borderRadius: 24,
      paddingHorizontal: 22,
      paddingTop: 24,
      paddingBottom: 20,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E3E6F2',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0 : 0.18,
      shadowRadius: 24,
      elevation: isDark ? 0 : 10,
    },
    iconBadge: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    title: {
      fontSize: 19,
      fontWeight: '800',
      letterSpacing: -0.3,
      color: isDark ? '#F5F6FC' : '#1F2440',
      textAlign: 'center',
    },
    message: {
      fontSize: 14,
      lineHeight: 20,
      color: isDark ? '#9AA1C0' : '#646B8C',
      textAlign: 'center',
      marginTop: 8,
      marginBottom: 22,
    },
    buttonsRow: {
      flexDirection: 'row',
      alignSelf: 'stretch',
      gap: 10,
    },
    cancelBtn: {
      flex: 1,
      height: 48,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isDark ? '#1F2440' : '#EEF0F8',
    },
    cancelText: {
      fontSize: 15,
      fontWeight: '700',
      color: isDark ? '#C7CBE0' : '#4A5175',
    },
    confirmBtn: {
      flex: 1,
      height: 48,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#FFFFFF',
    },
  });
};

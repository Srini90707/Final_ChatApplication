import { StyleSheet, Dimensions } from 'react-native';
import { Theme } from '@/theme';

const { width } = Dimensions.get('window');
const QR_CARD_WIDTH = Math.min(width - 48, 340);

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    headerButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.colors.text,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: 24,
      paddingBottom: 40,
      alignItems: 'center',
    },
    card: {
      width: QR_CARD_WIDTH,
      backgroundColor: theme.colors.surface,
      borderRadius: 24,
      padding: 24,
      alignItems: 'center',
      marginTop: 16,
      borderWidth: 1,
      borderColor: theme.colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.08,
      shadowRadius: 24,
      elevation: 6,
    },
    avatarWrapper: {
      marginBottom: 12,
    },
    userName: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.colors.text,
      textAlign: 'center',
      marginBottom: 20,
    },
    qrContainer: {
      padding: 16,
      backgroundColor: '#FFFFFF',
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 2,
    },
    qrHint: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 16,
      lineHeight: 18,
    },
    settingsCard: {
      width: QR_CARD_WIDTH,
      backgroundColor: theme.colors.surface,
      borderRadius: 20,
      padding: 16,
      marginTop: 16,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    settingsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    settingsTextContainer: {
      flex: 1,
      paddingRight: 12,
    },
    settingsTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.colors.text,
      marginBottom: 2,
    },
    settingsSubtitle: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      lineHeight: 16,
    },
    actionsContainer: {
      width: QR_CARD_WIDTH,
      marginTop: 20,
      gap: 12,
    },
    shareButton: {
      width: '100%',
    },
    regenerateButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 8,
    },
    regenerateText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    regeneratingIndicator: {
      marginRight: 6,
    },
  });

import { StyleSheet, Dimensions } from 'react-native';
import { Theme } from '@/theme';

const { width } = Dimensions.get('window');
const QR_CARD_WIDTH = Math.min(width - 32, 360);

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 12,
      backgroundColor: 'transparent',
    },
    headerButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.isDark ? '#1E2D4A' : '#ECEEF7',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.25 : 0.05,
      shadowRadius: 4,
      elevation: 1,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.colors.textPrimary,
      letterSpacing: -0.3,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: 16,
      paddingTop: 4,
      paddingBottom: 24,
      alignItems: 'center',
    },

    /* Main QR card */
    card: {
      width: QR_CARD_WIDTH,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 16,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.isDark ? '#1E2D4A' : '#EEF0F8',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: theme.isDark ? 0.3 : 0.05,
      shadowRadius: 12,
      elevation: 3,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'stretch',
      paddingBottom: 14,
      marginBottom: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.isDark ? '#1E2D4A' : '#E3E6F2',
    },
    identityText: {
      flex: 1,
      marginLeft: 12,
    },
    userName: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.colors.textPrimary,
      letterSpacing: -0.2,
    },
    userCaption: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    qrContainer: {
      padding: 12,
      backgroundColor: '#FFFFFF',
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: '#ECEEF7',
    },
    qrHint: {
      fontSize: 12.5,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 12,
      lineHeight: 17,
    },

    /* Instant Connect row */
    settingsCard: {
      width: QR_CARD_WIDTH,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginTop: 12,
      borderWidth: 1,
      borderColor: theme.isDark ? '#1E2D4A' : '#EEF0F8',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.2 : 0.03,
      shadowRadius: 6,
      elevation: 1,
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
      fontSize: 14.5,
      fontWeight: '700',
      color: theme.colors.textPrimary,
      marginBottom: 1,
    },
    settingsSubtitle: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      lineHeight: 16,
    },

    /* Actions */
    actionsContainer: {
      width: QR_CARD_WIDTH,
      marginTop: 16,
      alignItems: 'center',
      gap: 6,
    },
    shareButtonContainer: {
      alignSelf: 'stretch',
      borderRadius: 23,
      overflow: 'hidden',
      shadowColor: '#5465F0',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 3,
    },
    shareButtonGradient: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      height: 46,
      paddingHorizontal: 20,
      borderRadius: 23,
      gap: 8,
    },
    shareButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '700',
    },
    regenerateButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      paddingHorizontal: 12,
      gap: 6,
    },
    regenerateText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    regeneratingIndicator: {
      marginRight: 4,
    },
  });

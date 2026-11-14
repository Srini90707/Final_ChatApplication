import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    keyboardView: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 40,
    },
    avatarSection: {
      alignItems: 'center',
      paddingVertical: 20,
    },
    changePhotoButton: {
      marginTop: 10,
      paddingVertical: 6,
      paddingHorizontal: 16,
      borderRadius: 16,
      backgroundColor: theme.isDark ? 'rgba(29, 117, 253, 0.15)' : '#EFF6FF',
    },
    changePhotoText: {
      ...theme.typography.bodyMedium,
      color: theme.colors.primary,
      fontWeight: '700',
      fontSize: 13,
    },
    // Elevated Form Card
    formCard: {
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: theme.isDark ? '#1E2D4A' : '#F1F5F9',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: theme.isDark ? 0.35 : 0.05,
      shadowRadius: 12,
      elevation: 2,
      marginTop: 8,
    },
    readOnlyHelper: {
      ...theme.typography.caption,
      color: theme.colors.textMuted,
      marginTop: -8,
      marginBottom: 16,
      marginLeft: 4,
    },
    buttonContainer: {
      marginTop: 24,
      borderRadius: 24,
      overflow: 'hidden',
      shadowColor: '#1D75FD',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 4,
    },
    saveButtonGradient: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 15,
      paddingHorizontal: 20,
      borderRadius: 24,
    },
    saveButtonDisabled: {
      opacity: 0.5,
    },
    saveButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
    },
  });

export const styles = createStyles(defaultTheme);

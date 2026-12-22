import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    keyboardAvoid: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: 22,
      paddingTop: theme.spacing.lg,
      paddingBottom: theme.spacing.xl,
    },
    phoneChip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      gap: 6,
      marginTop: -18,
      marginBottom: 12,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: theme.isDark ? '#192646' : '#FFFFFF',
      borderWidth: 1,
      borderColor: theme.isDark ? '#23355C' : '#E6E8F5',
    },
    phoneChipNumber: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.colors.textPrimary,
      letterSpacing: 0.3,
    },
    phoneChipDivider: {
      width: 1,
      height: 14,
      backgroundColor: theme.isDark ? '#23355C' : '#E3E6F2',
      marginHorizontal: 4,
    },
    phoneChipEdit: {
      fontSize: 13.5,
      fontWeight: '700',
      color: theme.colors.primary,
    },
    bottomSpacer: {
      flexGrow: 1,
      minHeight: 24,
    },
    secureNote: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    secureNoteText: {
      fontSize: 12.5,
      color: theme.colors.textMuted,
      fontWeight: '500',
    },
    nameAvatarWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
      marginVertical: theme.spacing.lg,
    },
    nameInputContainer: {
      marginTop: theme.spacing.sm,
      marginBottom: theme.spacing.xl,
    },
    label: {
      ...theme.typography.caption,
      fontWeight: '600',
      color: theme.colors.textPrimary,
      marginBottom: theme.spacing.xs,
    },
    textInput: {
      ...theme.typography.body,
      color: theme.colors.textPrimary,
      backgroundColor: theme.isDark ? theme.colors.inputBackground : theme.colors.surface,
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      borderRadius: 22,
      height: 52,
      paddingHorizontal: theme.spacing.md,
    },
    textInputFocused: {
      borderColor: theme.colors.primary,
    },
    textInputError: {
      borderColor: theme.colors.danger,
    },
    fieldError: {
      ...theme.typography.caption,
      color: theme.colors.danger,
      marginTop: theme.spacing.xs,
    },
    resendContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: theme.spacing.xl,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 18,
      backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.1)' : 'rgba(84, 101, 240, 0.06)',
    },
    resendPrompt: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginBottom: 6,
    },
    timerBlock: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    resendDisabledText: {
      fontSize: 15,
      color: theme.colors.textMuted,
      fontWeight: '600',
    },
    countdownTimer: {
      ...theme.typography.body,
      color: theme.colors.primary,
      fontWeight: '700',
    },
    resendText: {
      ...theme.typography.subtitle,
      color: theme.colors.primary,
      fontWeight: '700',
    },
    resendButton: {
      paddingVertical: 4,
      paddingHorizontal: 8,
    },
    countdown: {
      ...theme.typography.body,
      color: theme.colors.textMuted,
    },
    changeNumberButton: {
      alignItems: 'center',
      marginTop: theme.spacing.lg,
      paddingVertical: theme.spacing.xs,
    },
    changeNumberText: {
      ...theme.typography.body,
      color: theme.colors.textSecondary,
    },
  });

export const styles = createStyles(defaultTheme);

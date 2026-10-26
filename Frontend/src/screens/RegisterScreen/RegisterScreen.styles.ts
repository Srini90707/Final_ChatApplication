import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    keyboardAvoid: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
      paddingVertical: 24,
    },
    contentContainer: {
      width: '100%',
      maxWidth: 420,
      alignItems: 'center',
    },
    inputWrapper: {
      width: '100%',
    },
    buttonWrapper: {
      width: '100%',
    },
    securityNote: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 16,
      lineHeight: 18,
      paddingHorizontal: theme.spacing.xs,
    },
  });

export const styles = createStyles(defaultTheme);

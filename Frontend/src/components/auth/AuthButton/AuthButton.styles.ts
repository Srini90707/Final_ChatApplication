import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    buttonWrapper: {
      height: 52,
      borderRadius: 26,
      overflow: 'hidden',
      width: '100%',
      shadowColor: '#1D75FD',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 4,
    },
    buttonDisabled: {
      shadowOpacity: 0,
      elevation: 0,
    },
    disabledInner: {
      flex: 1,
      backgroundColor: theme.isDark ? '#1E2D4A' : '#E2E8F0',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 26,
    },
    gradientInner: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.lg,
      borderRadius: 26,
    },
    text: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
      letterSpacing: -0.2,
    },
    textDisabled: {
      color: theme.colors.textMuted,
      fontSize: 16,
      fontWeight: '600',
    },
  });

export const styles = createStyles(defaultTheme);

import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      marginVertical: 12,
    },
    pill: {
      backgroundColor: theme.isDark ? 'rgba(25, 38, 70, 0.8)' : 'rgba(241, 245, 249, 0.85)',
      paddingHorizontal: 14,
      paddingVertical: 5,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: theme.isDark ? 0.3 : 0.05,
      shadowRadius: 2,
      elevation: 1,
    },
    text: {
      fontSize: 11,
      fontWeight: '600',
      letterSpacing: 0.3,
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
    },
  });

export const styles = createStyles(defaultTheme);

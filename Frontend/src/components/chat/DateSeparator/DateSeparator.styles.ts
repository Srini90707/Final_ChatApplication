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
      backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.16)' : 'rgba(84, 101, 240, 0.08)',
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 12,
    },
    text: {
      fontSize: 11.5,
      fontWeight: '600',
      color: theme.isDark ? '#AEB4D6' : '#5465F0',
    },
  });

export const styles = createStyles(defaultTheme);

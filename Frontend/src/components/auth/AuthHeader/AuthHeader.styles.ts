import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      marginBottom: 32,
      alignItems: 'center',
      width: '100%',
    },
    backButton: {
      alignSelf: 'flex-start',
      marginBottom: theme.spacing.md,
      padding: theme.spacing.xs,
    },
    logoBadge: {
      marginBottom: 20,
      width: 76,
      height: 76,
      borderRadius: 22,
      backgroundColor: theme.colors.surface,
      shadowColor: theme.colors.primary,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.22,
      shadowRadius: 16,
      elevation: 6,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderWidth: 1.5,
      borderColor: theme.isDark ? theme.colors.border : theme.colors.primaryLight,
    },
    logoImage: {
      width: '100%',
      height: '100%',
      borderRadius: 20,
    },
    iconWrapper: {
      width: 76,
      height: 76,
      borderRadius: 38,
      backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.18)' : '#EEF0FE',
      borderWidth: 8,
      borderColor: theme.isDark ? 'rgba(84, 101, 240, 0.08)' : 'rgba(84, 101, 240, 0.06)',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 18,
    },
    title: {
      ...theme.typography.heading,
      color: theme.colors.textPrimary,
      textAlign: 'center',
      marginBottom: 8,
    },
    subtitle: {
      ...theme.typography.body,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      paddingHorizontal: theme.spacing.lg,
      lineHeight: 20,
    },
  });

export const styles = createStyles(defaultTheme);

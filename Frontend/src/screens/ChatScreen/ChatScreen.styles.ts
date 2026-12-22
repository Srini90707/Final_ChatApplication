import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    errorContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: theme.spacing.xl,
    },
    errorText: {
      ...theme.typography.bodyMedium,
      color: theme.colors.danger,
      textAlign: 'center',
      marginTop: theme.spacing.md,
      marginBottom: theme.spacing.lg,
    },
    retryButton: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: theme.spacing.xl,
      paddingVertical: theme.spacing.md,
      borderRadius: theme.dimensions.borderRadius.md,
    },
    retryButtonText: {
      ...theme.typography.subtitle,
      color: theme.colors.white,
      fontWeight: '700',
    },
    blockedBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.isDark ? '#2A2F4F' : '#F5F6FC',
      borderTopWidth: 1,
      borderTopColor: theme.isDark ? '#3A4063' : '#E3E6F2',
      paddingVertical: 14,
      paddingHorizontal: 16,
      gap: 10,
    },
    blockedBannerText: {
      ...theme.typography.bodyMedium,
      color: theme.colors.textSecondary,
      fontWeight: '500',
    },
    unblockBannerButton: {
      backgroundColor: '#14B8A6',
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 16,
    },
    unblockBannerButtonText: {
      ...theme.typography.caption,
      color: '#FFFFFF',
      fontWeight: '700',
    },
  });

export const styles = createStyles(defaultTheme);

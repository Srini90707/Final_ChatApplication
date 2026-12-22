import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      minHeight: 62,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      borderBottomWidth: 1,
      borderBottomColor: theme.isDark ? '#1E2D4A' : '#ECEEF7',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 8,
      zIndex: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.3 : 0.04,
      shadowRadius: 8,
      elevation: 2,
    },
    backButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    profileRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 4,
    },
    nameBlock: {
      flex: 1,
      justifyContent: 'center',
    },
    name: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.colors.textPrimary,
      letterSpacing: -0.2,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 1,
    },
    onlineDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: '#14B8A6',
    },
    statusText: {
      fontSize: 12,
      fontWeight: '500',
    },
    meetSafeActiveChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: 'rgba(20, 184, 166, 0.12)',
      paddingHorizontal: 6,
      paddingVertical: 1.5,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: 'rgba(20, 184, 166, 0.25)',
    },
    meetSafeActiveChipText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#14B8A6',
    },
    actionButtons: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingRight: 2,
    },
    callButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.18)' : '#EEF0FE',
      alignItems: 'center',
      justifyContent: 'center',
    },
    moreButton: {
      width: 32,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

export const styles = createStyles(defaultTheme);

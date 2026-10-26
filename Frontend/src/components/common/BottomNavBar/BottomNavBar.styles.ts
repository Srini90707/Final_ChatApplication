import { StyleSheet } from 'react-native';
import { Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: theme.isDark ? '#0F172A' : '#FFFFFF',
      borderTopWidth: 1,
      borderTopColor: theme.isDark ? '#1E293B' : '#E2E8F0',
      paddingTop: 8,
      paddingHorizontal: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: theme.isDark ? 0.35 : 0.08,
      shadowRadius: 12,
      elevation: 12,
    },
    navBarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
    },
    tabItem: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 4,
      position: 'relative',
    },
    tabPill: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      paddingVertical: 5,
      borderRadius: theme.radius.full,
      minHeight: 34,
    },
    tabPillActive: {
      backgroundColor: theme.isDark ? 'rgba(37, 99, 235, 0.18)' : '#EFF6FF',
    },
    iconWrapper: {
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.isDark ? '#64748B' : '#94A3B8',
      marginTop: 2,
      letterSpacing: 0.1,
    },
    tabLabelActive: {
      color: theme.colors.primary,
      fontWeight: '700',
    },
    badge: {
      position: 'absolute',
      top: -4,
      right: -10,
      backgroundColor: '#EF4444',
      borderRadius: 9,
      minWidth: 18,
      height: 18,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
      borderWidth: 1.5,
      borderColor: theme.isDark ? '#0F172A' : '#FFFFFF',
    },
    badgeText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '800',
    },
  });

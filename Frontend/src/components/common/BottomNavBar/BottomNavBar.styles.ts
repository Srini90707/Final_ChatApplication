import { StyleSheet } from 'react-native';
import { Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: theme.isDark ? '#171B2E' : '#FFFFFF',
      borderTopWidth: 1,
      borderTopColor: theme.isDark ? '#2A2F4F' : '#E3E6F2',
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
      backgroundColor: theme.isDark ? 'rgba(79, 95, 230, 0.18)' : '#EEF0FE',
    },
    iconWrapper: {
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.isDark ? '#7C83A6' : '#9AA0BD',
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
      borderColor: theme.isDark ? '#171B2E' : '#FFFFFF',
    },
    badgeText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '800',
    },
  });

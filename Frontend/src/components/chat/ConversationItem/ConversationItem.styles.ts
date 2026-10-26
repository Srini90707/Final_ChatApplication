import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      minHeight: 76,
    },
    avatarWrapper: {
      position: 'relative',
      marginRight: 14,
    },
    avatar: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: theme.isDark ? '#1E2D52' : '#EBF3FE',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarPlaceholder: {
      width: '100%',
      height: '100%',
      borderRadius: 26,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
    },
    avatarImage: {
      width: '100%',
      height: '100%',
      borderRadius: 26,
    },
    avatarInitials: {
      fontSize: 17,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    onlineBadge: {
      position: 'absolute',
      bottom: 1,
      right: 1,
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor: '#10B981',
      borderWidth: 2.5,
      borderColor: theme.isDark ? '#111C35' : '#FFFFFF',
    },
    content: {
      flex: 1,
      justifyContent: 'center',
    },
    topRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 5,
    },
    name: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.isDark ? '#F8FAFC' : '#172033',
      flex: 1,
      marginRight: 8,
      letterSpacing: -0.2,
    },
    nameUnread: {
      fontWeight: '800',
      color: theme.isDark ? '#FFFFFF' : '#0F172A',
    },
    time: {
      fontSize: 12.5,
      fontWeight: '500',
      color: theme.isDark ? '#64748B' : '#78869A',
    },
    timeUnread: {
      color: '#2675E8',
      fontWeight: '700',
    },
    bottomRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    messageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      gap: 4,
    },
    statusIcon: {
      marginRight: 2,
    },
    lastMessage: {
      fontSize: 14,
      color: theme.isDark ? '#94A3B8' : '#78869A',
      flex: 1,
      lineHeight: 19,
    },
    lastMessageUnread: {
      color: theme.isDark ? '#F1F5F9' : '#172033',
      fontWeight: '600',
    },
    typingText: {
      color: '#2675E8',
      fontWeight: '600',
      fontStyle: 'italic',
    },
    emptyPromptText: {
      color: theme.isDark ? '#64748B' : '#94A3B8',
      fontSize: 13,
      fontStyle: 'italic',
    },
    unreadBadge: {
      minWidth: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: '#2675E8',
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    unreadText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 11.5,
      lineHeight: 14,
    },
    divider: {
      position: 'absolute',
      bottom: 0,
      left: 82,
      right: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.isDark ? '#1E293B' : '#EDF2F7',
    },
  });

export const styles = createStyles(defaultTheme);

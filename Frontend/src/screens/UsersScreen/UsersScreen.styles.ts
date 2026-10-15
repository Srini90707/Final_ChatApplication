import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.isDark ? '#0B1120' : '#F7F9FE',
    },

    /* Header Section */
    header: {
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.isDark ? '#1E293B' : '#EDF2F7',
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.3 : 0.04,
      shadowRadius: 8,
      elevation: 2,
      zIndex: 10,
    },
    headerTopBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 4,
    },
    headerUserProfile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },
    headerAvatarContainer: {
      position: 'relative',
    },
    headerAvatarImage: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 2,
      borderColor: '#2675E8',
    },
    headerAvatarPlaceholder: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: '#EBF3FE',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: '#2675E8',
    },
    headerAvatarInitials: {
      fontSize: 16,
      fontWeight: '800',
      color: '#2675E8',
      letterSpacing: 0.5,
    },
    headerOnlineDot: {
      position: 'absolute',
      bottom: 0,
      right: 0,
      width: 13,
      height: 13,
      borderRadius: 6.5,
      backgroundColor: '#10B981',
      borderWidth: 2.5,
      borderColor: theme.isDark ? '#111C35' : '#FFFFFF',
    },
    headerUserTextCol: {
      flex: 1,
      justifyContent: 'center',
    },
    headerGreetingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    headerGreeting: {
      fontSize: 12.5,
      fontWeight: '600',
      color: theme.isDark ? '#94A3B8' : '#78869A',
      letterSpacing: 0.2,
    },
    headerOnlinePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(16, 185, 129, 0.12)',
      paddingHorizontal: 6,
      paddingVertical: 1.5,
      borderRadius: 8,
    },
    headerOnlinePillDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#10B981',
    },
    headerOnlinePillText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: '#10B981',
    },
    headerUserName: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.isDark ? '#F8FAFC' : '#172033',
      letterSpacing: -0.2,
      marginTop: 1,
    },
    headerStatusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: theme.isDark ? '#192646' : '#EEF4FC',
      paddingHorizontal: 11,
      paddingVertical: 5.5,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.isDark ? '#23355C' : '#D8E9FD',
    },
    headerStatusText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#2675E8',
    },

    /* Title Row */
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 4,
      paddingBottom: 2,
      gap: 8,
    },
    headerLargeTitle: {
      fontSize: 27,
      fontWeight: '800',
      color: theme.isDark ? '#F8FAFC' : '#172033',
      letterSpacing: -0.5,
    },
    headerCountBadge: {
      backgroundColor: '#EBF3FE',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: '#D8E9FD',
    },
    headerCountText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#2675E8',
    },

    /* Content Area */
    contentArea: {
      flex: 1,
    },
    listContent: {
      flexGrow: 1,
      backgroundColor: theme.isDark ? '#0B1120' : '#F7F9FE',
      paddingBottom: 100,
    },

    /* Empty Search State */
    emptySearchContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
      paddingVertical: 60,
    },
    emptySearchIconCircle: {
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: theme.isDark ? '#192646' : '#EDF2F9',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    emptySearchTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.isDark ? '#F8FAFC' : '#172033',
      textAlign: 'center',
      marginBottom: 6,
    },
    emptySearchSubtitle: {
      fontSize: 14,
      color: theme.isDark ? '#94A3B8' : '#78869A',
      textAlign: 'center',
      marginBottom: 20,
      lineHeight: 20,
    },
    clearSearchBtn: {
      backgroundColor: theme.isDark ? '#192646' : '#EBF3FE',
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.isDark ? '#23355C' : '#D8E9FD',
    },
    clearSearchBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: '#2675E8',
    },

    /* Floating Action Button (New Chat) */
    fab: {
      position: 'absolute',
      bottom: 24,
      right: 20,
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: '#2675E8',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#2675E8',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.38,
      shadowRadius: 10,
      elevation: 7,
    },
  });

export const styles = createStyles(defaultTheme);

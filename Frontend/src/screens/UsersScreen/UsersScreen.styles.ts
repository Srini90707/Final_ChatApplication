import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.isDark ? '#0B1120' : '#F8FAFF',
    },

    /* Seamless Airy Header Section */
    header: {
      backgroundColor: 'transparent',
      paddingBottom: 8,
      zIndex: 10,
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 12,
    },
    headerTitleContainer: {
      flexDirection: 'column',
      alignItems: 'flex-start',
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    headerLargeTitle: {
      fontSize: 28,
      fontWeight: '700',
      color: theme.isDark ? '#F8FAFC' : '#0F172A',
      letterSpacing: -0.5,
    },
    headerTitleUnderline: {
      width: 60,
      height: 8,
      marginTop: 2,
    },
    headerCountBadge: {
      backgroundColor: theme.isDark ? 'rgba(37, 117, 230, 0.2)' : 'rgba(37, 117, 230, 0.1)',
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.isDark ? 'rgba(37, 117, 230, 0.35)' : 'rgba(37, 117, 230, 0.18)',
    },
    headerCountText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#1D75FD',
    },
    headerSettingsButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.isDark ? '#192646' : '#FFFFFF',
      borderWidth: 1,
      borderColor: theme.isDark ? '#23355C' : '#F1F5F9',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: theme.isDark ? 0.3 : 0.08,
      shadowRadius: 10,
      elevation: 3,
    },

    /* Search Container */
    searchContainer: {
      paddingHorizontal: 20,
      marginBottom: 10,
    },

    /* Filter Chips Row */
    filterScroll: {
      paddingHorizontal: 20,
      paddingTop: 2,
      paddingBottom: 4,
      flexDirection: 'row',
      alignItems: 'center',
    },

    /* Search Feedback Row */
    searchFeedbackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 2,
    },
    searchFeedbackText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: theme.isDark ? '#94A3B8' : '#64748B',
    },
    searchFeedbackClear: {
      fontSize: 12.5,
      fontWeight: '700',
      color: '#1D75FD',
    },

    /* Content Area */
    contentArea: {
      flex: 1,
    },
    emptyStateContainer: {
      flex: 1,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    listContent: {
      flexGrow: 1,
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
    emptySearchActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    clearSearchBtn: {
      backgroundColor: theme.isDark ? '#192646' : '#EBF3FE',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.isDark ? '#23355C' : '#D8E9FD',
    },
    clearSearchBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: '#1D75FD',
    },
    searchPeopleBtn: {
      backgroundColor: '#1D75FD',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    searchPeopleBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: '#FFFFFF',
    },

    /* Floating Action Button (New Chat) */
    fab: {
      position: 'absolute',
      bottom: 90,
      right: 20,
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: '#1D75FD',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#1D75FD',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.38,
      shadowRadius: 10,
      elevation: 7,
    },
  });

export const styles = createStyles(defaultTheme);

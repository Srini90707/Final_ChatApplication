import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.isDark ? '#0F1220' : '#F7F8FF',
    },

    /* Seamless Airy Header Section */
    header: {
      backgroundColor: 'transparent',
      paddingBottom: 8,
      zIndex: 10,
    },
    headerTopRow: {
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 14,
    },
    headerSummary: {
      fontSize: 13,
      fontWeight: '500',
      color: theme.isDark ? '#A6ACC8' : '#646B8C',
      marginTop: 2,
    },
    headerSummaryUnread: {
      color: '#5465F0',
      fontWeight: '700',
    },
    sectionLabel: {
      fontSize: 11.5,
      fontWeight: '700',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: theme.isDark ? '#7C83A6' : '#9AA0BD',
      marginHorizontal: 28,
      marginTop: 10,
      marginBottom: 6,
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
      fontSize: 26,
      fontWeight: '800',
      color: theme.isDark ? '#F5F6FC' : '#1F2440',
      letterSpacing: -0.5,
    },
    headerTitleUnderline: {
      width: 60,
      height: 8,
      marginTop: 2,
    },
    headerCountBadge: {
      backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.2)' : 'rgba(84, 101, 240, 0.1)',
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.isDark ? 'rgba(84, 101, 240, 0.35)' : 'rgba(84, 101, 240, 0.18)',
    },
    headerCountText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#5465F0',
    },
    headerSettingsButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.isDark ? '#1E2339' : '#FFFFFF',
      borderWidth: 1,
      borderColor: theme.isDark ? '#2E3552' : '#EEF0F8',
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
      paddingHorizontal: 16,
      marginBottom: 4,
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
      color: theme.isDark ? '#A6ACC8' : '#646B8C',
    },
    searchFeedbackClear: {
      fontSize: 12.5,
      fontWeight: '700',
      color: '#5465F0',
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
      paddingHorizontal: 16,
      paddingTop: 0,
      // Clears the floating bottom tab bar.
      paddingBottom: 110,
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
      backgroundColor: theme.isDark ? '#1E2339' : '#EDF2F9',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    emptySearchTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.isDark ? '#F5F6FC' : '#172033',
      textAlign: 'center',
      marginBottom: 6,
    },
    emptySearchSubtitle: {
      fontSize: 14,
      color: theme.isDark ? '#A6ACC8' : '#7C82A0',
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
      backgroundColor: theme.isDark ? '#1E2339' : '#ECEFFD',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.isDark ? '#2E3552' : '#D8E9FD',
    },
    clearSearchBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: '#5465F0',
    },
    searchPeopleBtn: {
      backgroundColor: '#5465F0',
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
      backgroundColor: '#5465F0',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#5465F0',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.38,
      shadowRadius: 10,
      elevation: 7,
    },
  });

export const styles = createStyles(defaultTheme);

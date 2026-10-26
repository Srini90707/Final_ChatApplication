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
      backgroundColor: theme.colors.surface,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.25 : 0.04,
      shadowRadius: 6,
      elevation: 2,
      zIndex: 10,
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 8,
    },
    headerTitleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    headerLargeTitle: {
      fontSize: 30,
      fontWeight: '800',
      color: theme.colors.textPrimary,
      letterSpacing: -0.6,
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
      color: theme.colors.primary,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerIconButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.chipBackground,
      borderWidth: 1,
      borderColor: theme.colors.chipBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },

    /* Filter Chips Row */
    filterScroll: {
      paddingHorizontal: 20,
      paddingTop: 6,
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
      color: '#2675E8',
    },
    searchPeopleBtn: {
      backgroundColor: '#2675E8',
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

import { StyleSheet } from 'react-native';
import { Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    container: {
      flex: 1,
    },

    // Header section
    header: {
      paddingHorizontal: theme.spacing.lg,
      paddingTop: theme.spacing.sm,
      paddingBottom: theme.spacing.md,
      backgroundColor: theme.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: theme.spacing.sm,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.full,
      backgroundColor: theme.colors.surfaceVariant,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleContainer: {
      flex: 1,
      marginLeft: theme.spacing.md,
    },
    headerTitle: {
      fontSize: 22,
      fontWeight: '700',
      color: theme.colors.textPrimary,
      letterSpacing: -0.5,
    },
    headerSubtitle: {
      fontSize: 13,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    requestsBadgePill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.isDark ? '#1E293B' : '#EFF6FF',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: theme.radius.full,
      borderWidth: 1,
      borderColor: theme.isDark ? '#2563EB' : '#BFDBFE',
      gap: 5,
    },
    requestsBadgeText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.colors.primary,
    },

    // Tabs Bar
    tabsContainer: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceVariant,
      borderRadius: theme.radius.md,
      padding: 4,
      marginTop: theme.spacing.sm,
      marginBottom: theme.spacing.sm,
    },
    tabButton: {
      flex: 1,
      paddingVertical: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radius.sm,
      flexDirection: 'row',
      gap: 6,
    },
    tabButtonActive: {
      backgroundColor: theme.colors.surface,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.3 : 0.08,
      shadowRadius: 4,
      elevation: 2,
    },
    tabText: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    tabTextActive: {
      color: theme.colors.primary,
      fontWeight: '700',
    },
    tabCountBadge: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 10,
      minWidth: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabCountText: {
      color: theme.colors.white,
      fontSize: 10,
      fontWeight: '700',
    },

    // Search Box
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.inputBackground,
      borderRadius: theme.radius.md,
      paddingHorizontal: theme.spacing.md,
      height: 44,
      borderWidth: 1,
      borderColor: theme.colors.border,
      marginTop: theme.spacing.xs,
    },
    searchContainerFocused: {
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors.surface,
    },
    searchInput: {
      flex: 1,
      marginLeft: theme.spacing.sm,
      fontSize: 14,
      color: theme.colors.textPrimary,
      paddingVertical: 0,
    },
    clearSearchBtn: {
      padding: 4,
    },

    // List Content
    listContent: {
      padding: theme.spacing.lg,
      paddingBottom: 40,
    },

    // User Card
    userCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: theme.spacing.md,
      marginBottom: theme.spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.2 : 0.04,
      shadowRadius: 4,
      elevation: 1,
    },
    userCardLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: theme.spacing.md,
    },
    avatarContainer: {
      position: 'relative',
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: theme.radius.full,
    },
    avatarPlaceholder: {
      width: 48,
      height: 48,
      borderRadius: theme.radius.full,
      backgroundColor: theme.isDark ? '#1E293B' : '#DBEAFE',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitials: {
      fontSize: 17,
      fontWeight: '700',
      color: theme.colors.primary,
    },
    userInfo: {
      marginLeft: theme.spacing.md,
      flex: 1,
    },
    userName: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.colors.textPrimary,
      letterSpacing: -0.2,
    },
    userNumber: {
      fontSize: 13,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 4,
      gap: 4,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusLabel: {
      fontSize: 11,
      fontWeight: '500',
    },

    // Action Buttons
    actionContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    connectBtn: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    connectBtnText: {
      color: theme.colors.white,
      fontSize: 12,
      fontWeight: '600',
    },
    requestedBtn: {
      backgroundColor: theme.colors.surfaceVariant,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 4,
    },
    requestedBtnText: {
      color: theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '500',
    },
    acceptBtn: {
      backgroundColor: '#10B981',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    acceptBtnText: {
      color: theme.colors.white,
      fontSize: 12,
      fontWeight: '600',
    },
    rejectBtn: {
      backgroundColor: theme.isDark ? '#331D24' : '#FEE2E2',
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.isDark ? '#991B1B' : '#FECACA',
    },
    rejectBtnText: {
      color: '#EF4444',
      fontSize: 12,
      fontWeight: '600',
    },
    messageBtn: {
      backgroundColor: theme.isDark ? '#1E293B' : '#EFF6FF',
      borderWidth: 1,
      borderColor: theme.colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: theme.radius.full,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    messageBtnText: {
      color: theme.colors.primary,
      fontSize: 12,
      fontWeight: '600',
    },

    // Empty States
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
      paddingHorizontal: theme.spacing.xl,
    },
    emptyIconCircle: {
      width: 76,
      height: 76,
      borderRadius: 38,
      backgroundColor: theme.isDark ? '#1E293B' : '#EFF6FF',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: theme.spacing.lg,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.colors.textPrimary,
      textAlign: 'center',
      marginBottom: theme.spacing.xs,
    },
    emptySubtitle: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
    },
  });

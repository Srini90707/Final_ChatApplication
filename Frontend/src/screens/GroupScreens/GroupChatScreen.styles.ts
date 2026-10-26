import { StyleSheet } from 'react-native';
import { Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: theme.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderLight,
    },
    backButton: {
      padding: 6,
      marginRight: 6,
    },
    headerProfile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    headerAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: '#EBF3FF',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 10,
      borderWidth: 1,
      borderColor: '#BFDBFE',
    },
    headerAvatarImage: {
      width: 40,
      height: 40,
      borderRadius: 20,
    },
    headerInfo: {
      flex: 1,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.colors.textPrimary,
    },
    headerSubtitle: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    headerActionBtn: {
      padding: 8,
      borderRadius: 20,
    },
    // Messages Area
    messagesContainer: {
      flex: 1,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    messageRow: {
      marginVertical: 4,
      maxWidth: '82%',
    },
    messageRowOutgoing: {
      alignSelf: 'flex-end',
    },
    messageRowIncoming: {
      alignSelf: 'flex-start',
    },
    bubble: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 16,
    },
    bubbleOutgoing: {
      backgroundColor: theme.colors.primary,
      borderBottomRightRadius: 4,
    },
    bubbleIncoming: {
      backgroundColor: theme.colors.surface,
      borderBottomLeftRadius: 4,
      borderWidth: 1,
      borderColor: theme.colors.borderLight,
    },
    senderName: {
      fontSize: 11,
      fontWeight: '700',
      color: '#2563EB',
      marginBottom: 3,
    },
    messageText: {
      fontSize: 15,
      lineHeight: 20,
    },
    messageTextOutgoing: {
      color: '#FFFFFF',
    },
    messageTextIncoming: {
      color: theme.colors.textPrimary,
    },
    timestampRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      marginTop: 4,
    },
    timestamp: {
      fontSize: 10,
    },
    timestampOutgoing: {
      color: 'rgba(255, 255, 255, 0.75)',
    },
    timestampIncoming: {
      color: theme.colors.textMuted,
    },
    // Group Info Modal
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: theme.colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      maxHeight: '80%',
      paddingBottom: 30,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderLight,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.colors.textPrimary,
    },
    modalCloseBtn: {
      padding: 4,
    },
    groupProfileCard: {
      alignItems: 'center',
      paddingVertical: 20,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderLight,
    },
    modalGroupAvatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: '#EBF3FF',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 10,
    },
    modalGroupName: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.colors.textPrimary,
    },
    modalGroupDesc: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 4,
      paddingHorizontal: 20,
    },
    modalSectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      paddingHorizontal: 20,
      marginTop: 16,
      marginBottom: 8,
    },
    addMemberBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderLight,
    },
    addMemberIconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: '#EFF6FF',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    addMemberText: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderLight,
    },
    memberAvatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.surfaceVariant,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    memberAvatarText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    memberInfo: {
      flex: 1,
    },
    memberName: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.colors.textPrimary,
    },
    memberPhone: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    adminBadge: {
      backgroundColor: '#EFF6FF',
      borderWidth: 1,
      borderColor: '#BFDBFE',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 10,
    },
    adminBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.colors.primary,
    },
    leaveGroupBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginHorizontal: 20,
      marginTop: 20,
      paddingVertical: 14,
      borderRadius: 12,
      backgroundColor: '#FEF2F2',
      borderWidth: 1,
      borderColor: '#FECDD3',
    },
    leaveGroupText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#EF4444',
      marginLeft: 8,
    },
  });

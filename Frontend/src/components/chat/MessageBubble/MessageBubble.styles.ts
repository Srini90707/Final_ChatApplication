import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      paddingHorizontal: 12,
      marginVertical: 4,
      flexDirection: 'row',
      width: '100%',
    },
    rowGrouped: {
      marginVertical: 1.5,
    },
    rowOutgoing: {
      justifyContent: 'flex-end',
    },
    rowIncoming: {
      justifyContent: 'flex-start',
    },
    bubbleWrapper: {
      maxWidth: '78%',
      minWidth: 70,
    },
    gradientBubble: {
      borderRadius: 18,
      overflow: 'hidden',
      shadowColor: '#2575E6',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.22,
      shadowRadius: 4,
      elevation: 2,
    },
    incomingBubble: {
      backgroundColor: theme.colors.surface,
      borderRadius: 18,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: theme.isDark ? 0.35 : 0.06,
      shadowRadius: 3,
      elevation: 1,
    },
    // Tail corners
    tailOutgoing: {
      borderBottomRightRadius: 4,
    },
    tailIncoming: {
      borderBottomLeftRadius: 4,
    },
    bubbleContent: {
      paddingHorizontal: 13,
      paddingTop: 9,
      paddingBottom: 7,
    },
    bubbleContentNoText: {
      padding: 0,
    },
    messageText: {
      fontSize: 15,
      lineHeight: 21,
      letterSpacing: -0.15,
    },
    messageTextOutgoing: {
      color: '#FFFFFF',
      fontWeight: '400',
    },
    messageTextIncoming: {
      color: theme.colors.textPrimary,
      fontWeight: '400',
    },
    captionText: {
      marginTop: 6,
      paddingHorizontal: 13,
      paddingBottom: 4,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      marginTop: 3,
      gap: 4,
    },
    timestampText: {
      fontSize: 11,
      letterSpacing: -0.1,
    },
    timestampOutgoing: {
      color: 'rgba(255, 255, 255, 0.75)',
    },
    timestampIncoming: {
      color: theme.colors.textMuted,
    },
    statusContainer: {
      marginLeft: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deletedContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 4,
      paddingHorizontal: 4,
    },
    deletedText: {
      fontStyle: 'italic',
      fontSize: 14,
      opacity: 0.75,
      marginLeft: 6,
    },
    // Media & Image Elements
    imageBox: {
      width: 250,
      height: 240,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: theme.isDark ? '#16233B' : '#E2E8F0',
      position: 'relative',
    },
    image: {
      width: '100%',
      height: '100%',
    },
    imageLoadingOverlay: {
      ...StyleSheet.absoluteFill,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    imageSendingPill: {
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    imageSendingText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '500',
    },
    imageOverlayPill: {
      position: 'absolute',
      bottom: 8,
      right: 8,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    imageOverlayTimestamp: {
      fontSize: 11,
      color: '#FFFFFF',
      fontWeight: '500',
    },
    // Document card
    docCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 10,
      borderRadius: 12,
      backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
      minWidth: 210,
      maxWidth: 260,
    },
    docIconBox: {
      width: 40,
      height: 40,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    docInfo: {
      flex: 1,
      marginLeft: 10,
    },
    docName: {
      fontSize: 13,
      fontWeight: '600',
    },
    docMeta: {
      fontSize: 11,
      marginTop: 2,
    },
    // Actions sheet reaction pill
    reactionRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 6,
      paddingHorizontal: 10,
      backgroundColor: theme.isDark ? '#16233B' : '#F1F5F9',
      borderRadius: 24,
      marginBottom: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
    },
    reactionButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reactionEmoji: {
      fontSize: 24,
    },
  });

export const styles = createStyles(defaultTheme);

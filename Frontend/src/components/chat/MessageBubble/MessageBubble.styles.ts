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
      minWidth: 76,
    },
    gradientBubble: {
      borderRadius: 20,
      overflow: 'hidden',
      shadowColor: '#4F5FE6',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.18 : 0.12,
      shadowRadius: 6,
      elevation: 2,
    },
    incomingBubble: {
      backgroundColor: theme.isDark ? '#1A2440' : '#FFFFFF',
      borderRadius: 20,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.08)' : '#E6E8F5',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: theme.isDark ? 0.24 : 0.06,
      shadowRadius: 6,
      elevation: 1,
    },
    // Tail corners
    tailOutgoing: {
      borderBottomRightRadius: 6,
    },
    tailIncoming: {
      borderBottomLeftRadius: 6,
    },
    replyQuote: {
      flexDirection: 'row',
      marginHorizontal: 6,
      marginTop: 6,
      borderRadius: 10,
      overflow: 'hidden',
      minWidth: 140,
    },
    replyQuoteOutgoing: {
      backgroundColor: 'rgba(255, 255, 255, 0.18)',
    },
    replyQuoteIncoming: {
      backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(84, 101, 240, 0.08)',
    },
    replyQuoteBar: {
      width: 4,
    },
    replyQuoteBody: {
      flex: 1,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    replyQuoteName: {
      fontSize: 12.5,
      fontWeight: '700',
      marginBottom: 1,
    },
    replyQuoteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    replyQuoteText: {
      fontSize: 13,
      lineHeight: 17,
      flexShrink: 1,
    },
    bubbleContent: {
      paddingHorizontal: 13,
      paddingTop: 8,
      paddingBottom: 6,
    },
    bubbleContentNoText: {
      padding: 0,
    },
    messageText: {
      fontSize: 15,
      lineHeight: 21,
      letterSpacing: 0,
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
      marginTop: 2,
      gap: 4,
    },
    timestampText: {
      fontSize: 10.5,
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
      backgroundColor: theme.isDark ? '#1C2135' : '#E3E6F2',
      position: 'relative',
    },
    image: {
      width: '100%',
      height: '100%',
    },
    // Same box and colour as VideoMessagePlayer, so the bubble neither changes size (which shifts
    // the whole list) nor flashes light-to-dark when the decrypted video replaces it.
    videoPlaceholder: {
      width: 250,
      height: 170,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: '#1E1E24',
    },
    encryptedPlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    imageLoadingOverlay: {
      ...StyleSheet.absoluteFill,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: 'rgba(31, 36, 64, 0.45)',
    },
    imageSendingPill: {
      backgroundColor: 'rgba(31, 36, 64, 0.75)',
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
      justifyContent: 'space-around',
      alignItems: 'center',
      paddingVertical: 4,
      paddingHorizontal: 8,
      backgroundColor: theme.isDark ? '#2A2F4F' : '#F5F6FC',
      borderRadius: 20,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: theme.isDark ? '#3A4063' : '#EEF0F8',
    },
    reactionButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reactionEmoji: {
      fontSize: 24,
    },
    reactionButtonSelected: {
      backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.28)' : '#E0E4FD',
    },
    // Reactions shown under a bubble, overlapping its bottom edge (WhatsApp-style)
    reactionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: -6,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 12,
      backgroundColor: theme.isDark ? '#2A2F4F' : '#FFFFFF',
      borderWidth: 1,
      borderColor: theme.isDark ? '#3A4063' : '#E6E8F5',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: theme.isDark ? 0.3 : 0.08,
      shadowRadius: 3,
      elevation: 2,
      gap: 2,
    },
    reactionPillOutgoing: {
      alignSelf: 'flex-end',
      marginRight: 10,
    },
    reactionPillIncoming: {
      alignSelf: 'flex-start',
      marginLeft: 10,
    },
    reactionPillEmoji: {
      fontSize: 14,
    },
    reactionPillCount: {
      fontSize: 11.5,
      fontWeight: '600',
      marginLeft: 2,
      color: theme.colors.textSecondary,
    },
  });

export const styles = createStyles(defaultTheme);

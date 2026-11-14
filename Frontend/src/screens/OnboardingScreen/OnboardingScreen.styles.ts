import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },

    // Top Navigation Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 4,
      zIndex: 10,
    },
    brandBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
      borderWidth: 1,
      borderColor: theme.isDark ? '#1E2D4A' : '#E8EEF5',
      gap: 6,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.25 : 0.05,
      shadowRadius: 4,
      elevation: 1,
    },
    brandBadgeText: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.colors.primary,
      letterSpacing: 0.2,
    },
    skipBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: theme.radius.full,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      borderWidth: 1,
      borderColor: theme.isDark ? '#1E2D4A' : '#E8EEF5',
      gap: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.25 : 0.05,
      shadowRadius: 4,
      elevation: 1,
    },
    skipBtnText: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },

    // Pager & Slides
    pagerContainer: {
      flex: 1,
      justifyContent: 'center',
    },
    slideItem: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 20,
    },

    // Hero Image Card
    heroContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    ambientGlow: {
      position: 'absolute',
      width: 260,
      height: 260,
      borderRadius: 130,
      backgroundColor: theme.isDark ? 'rgba(29, 117, 253, 0.16)' : 'rgba(29, 117, 253, 0.10)',
    },
    heroCard: {
      borderRadius: 28,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      borderWidth: 1.5,
      borderColor: theme.isDark ? '#1E2D4A' : '#F1F5F9',
      shadowColor: '#1D75FD',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: theme.isDark ? 0.35 : 0.12,
      shadowRadius: 20,
      elevation: 8,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    image: {
      width: '100%',
      height: '100%',
    },

    // Slide Typography Block Below Image
    textContainer: {
      alignItems: 'center',
      paddingHorizontal: 24,
      marginTop: 22,
    },
    slideTitle: {
      fontSize: 24,
      fontWeight: '800',
      color: theme.colors.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.4,
    },
    slideSubtitle: {
      fontSize: 14,
      lineHeight: 20,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 8,
      maxWidth: 320,
    },

    // Bottom Navigation Bar
    footer: {
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: 24,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    paginationDots: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dot: {
      height: 6,
      borderRadius: 3,
    },
    dotInactive: {
      width: 6,
      backgroundColor: theme.isDark ? '#1E2D4A' : '#CBD5E1',
    },
    dotActive: {
      width: 24,
      backgroundColor: '#1D68FD',
    },

    // Action Buttons
    actionButtonsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    backBtn: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: theme.isDark ? '#111C35' : '#FFFFFF',
      borderWidth: 1,
      borderColor: theme.isDark ? '#1E2D4A' : '#E8EEF5',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.isDark ? 0.25 : 0.05,
      shadowRadius: 4,
      elevation: 1,
    },
    nextBtnContainer: {
      width: 50,
      height: 50,
      borderRadius: 25,
      overflow: 'hidden',
      shadowColor: '#1D75FD',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35,
      shadowRadius: 10,
      elevation: 6,
    },
    nextBtnGradient: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    startBtnContainer: {
      borderRadius: 25,
      overflow: 'hidden',
      shadowColor: '#1D75FD',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.38,
      shadowRadius: 10,
      elevation: 6,
    },
    startBtnGradient: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 22,
      paddingVertical: 13,
    },
    startBtnText: {
      fontSize: 15,
      fontWeight: '800',
      color: '#FFFFFF',
      letterSpacing: 0.2,
    },
  });

export const styles = createStyles(defaultTheme);

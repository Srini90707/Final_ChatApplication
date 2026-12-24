import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: 'transparent',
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
      width: 300,
      height: 300,
      borderRadius: 150,
      backgroundColor: theme.isDark ? 'rgba(84, 101, 240, 0.16)' : 'rgba(84, 101, 240, 0.10)',
    },
    heroCard: {
      borderRadius: 28,
      backgroundColor: theme.isDark ? '#171B2E' : '#FFFFFF',
      borderWidth: 1.5,
      borderColor: theme.isDark ? '#272D46' : '#EEF0F8',
      shadowColor: '#5465F0',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: theme.isDark ? 0.35 : 0.12,
      shadowRadius: 20,
      elevation: 8,
      overflow: 'hidden',
    },

    // Slide Typography Block Below Image
    textContainer: {
      alignItems: 'center',
      paddingHorizontal: 24,
      marginTop: 32,
    },
    slideTitle: {
      fontSize: 27,
      fontWeight: '800',
      color: theme.colors.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.4,
    },
    slideSubtitle: {
      fontSize: 15,
      lineHeight: 22,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 10,
      maxWidth: 300,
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
      backgroundColor: theme.isDark ? '#272D46' : '#D3D7EA',
    },
    dotActive: {
      width: 24,
      backgroundColor: '#5465F0',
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
      backgroundColor: theme.isDark ? '#171B2E' : '#FFFFFF',
      borderWidth: 1,
      borderColor: theme.isDark ? '#272D46' : '#ECEEF7',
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
      shadowColor: '#5465F0',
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
      shadowColor: '#5465F0',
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

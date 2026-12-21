import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      position: 'relative',
    },
    // The list is inverted, so these are visually swapped:
    // paddingTop is the space below the newest message, paddingBottom the space above the oldest.
    contentContainer: {
      paddingTop: 24,
      paddingBottom: 16,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    scrollToBottomButton: {
      position: 'absolute',
      bottom: 16,
      right: 16,
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: theme.isDark ? 0.4 : 0.12,
      shadowRadius: 5,
      elevation: 4,
      zIndex: 20,
    },
  });

export const styles = createStyles(defaultTheme);

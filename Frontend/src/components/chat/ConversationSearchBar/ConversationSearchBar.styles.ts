import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) => {
  const isDark = theme.isDark;

  return StyleSheet.create({
    container: {
      paddingHorizontal: 16,
      paddingTop: 4,
      paddingBottom: 8,
    },
    searchWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#162036' : '#FFFFFF',
      borderRadius: 24,
      borderWidth: 1,
      borderColor: isDark ? '#22314E' : '#E5EAF5',
      paddingHorizontal: 16,
      height: 48,
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: isDark ? 0.2 : 0.05,
      shadowRadius: 3,
      elevation: 2,
    },
    searchWrapperFocused: {
      borderColor: '#2563EB',
      backgroundColor: isDark ? '#1A2644' : '#FFFFFF',
      shadowColor: '#2563EB',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.25 : 0.08,
      shadowRadius: 6,
      elevation: 2,
    },
    searchIcon: {
      marginRight: 8,
    },
    input: {
      flex: 1,
      fontSize: 14,
      fontWeight: '400',
      color: isDark ? '#F8FAFC' : '#0F172A',
      paddingVertical: 0,
      paddingHorizontal: 0,
      alignSelf: 'stretch',
    },
    clearBtn: {
      padding: 4,
      marginLeft: 4,
    },
  });
};

export const styles = createStyles(defaultTheme);

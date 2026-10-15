import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 20,
      paddingTop: 4,
      paddingBottom: 8,
    },
    searchWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.isDark ? '#192646' : '#EEF4FC',
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.isDark ? '#23355C' : '#E2ECF8',
      paddingHorizontal: 16,
      height: 48,
    },
    searchWrapperFocused: {
      borderColor: '#2675E8',
      backgroundColor: theme.isDark ? '#1E2D52' : '#FFFFFF',
      shadowColor: '#2675E8',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 1,
    },
    searchIcon: {
      marginRight: 10,
    },
    input: {
      flex: 1,
      fontSize: 15,
      fontWeight: '500',
      color: theme.isDark ? '#F8FAFC' : '#172033',
      paddingVertical: 0,
    },
    clearBtn: {
      padding: 4,
      marginLeft: 6,
    },
  });

export const styles = createStyles(defaultTheme);

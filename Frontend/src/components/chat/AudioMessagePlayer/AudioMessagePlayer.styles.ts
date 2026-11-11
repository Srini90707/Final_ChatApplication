import { StyleSheet } from 'react-native';
import { Theme } from '@/theme';

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 8,
      minWidth: 230,
      maxWidth: 290,
    },
    playBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 10,
    },
    playBtnOutgoing: {
      backgroundColor: 'rgba(255, 255, 255, 0.22)',
    },
    playBtnIncoming: {
      backgroundColor: theme.colors.primary,
    },
    body: {
      flex: 1,
      justifyContent: 'center',
    },
    trackContainer: {
      height: 26,
      justifyContent: 'center',
    },
    waveformRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 20,
    },
    waveBar: {
      width: 3,
      borderRadius: 1.5,
      marginHorizontal: 1,
    },
    metaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 2,
    },
    timeText: {
      fontSize: 11,
      fontWeight: '500',
    },
    speedBadge: {
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 6,
    },
    speedText: {
      fontSize: 10,
      fontWeight: '700',
    },
  });


import { StyleSheet } from 'react-native';
import { theme as defaultTheme, Theme } from '@/theme';

export const createStyles = (theme: Theme) => {
  const isDark = theme.isDark;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDark ? '#0B1120' : '#F7F8FF',
    },
    scrollContent: {
      flexGrow: 1,
    },

    /* Top Back Navigation Bar (Only shown when not tab) */
    navBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 10,
      zIndex: 10,
    },
    backButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: isDark ? '#192646' : '#FFFFFF',
      borderWidth: 1,
      borderColor: isDark ? '#23355C' : '#ECEEF7',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },
    navTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: isDark ? '#F5F6FC' : '#1F2440',
      letterSpacing: -0.3,
    },
    navRightSpacer: {
      width: 42,
    },

    /* Centered Avatar Hero Section */
    avatarHeroSection: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: 8,
      paddingBottom: 2,
    },
    avatarWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    avatarCircle: {
      width: 88,
      height: 88,
      borderRadius: 44,
      backgroundColor: '#4F5FE6',
      borderWidth: 3,
      borderColor: isDark ? '#1E2D4A' : '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#1F2440',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 10,
      elevation: 5,
      overflow: 'hidden',
    },
    avatarGradient: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImage: {
      width: '100%',
      height: '100%',
    },
    avatarInitials: {
      fontSize: 28,
      fontWeight: '700',
      color: '#FFFFFF',
      letterSpacing: 0.5,
    },
    cameraBadge: {
      position: 'absolute',
      bottom: 0,
      right: -2,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: '#5465F0',
      borderWidth: 2,
      borderColor: isDark ? '#0B1120' : '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 5,
    },
    avatarLoadingOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10,
    },

    /* User Info (Name & Phone) */
    userInfoSection: {
      alignItems: 'center',
      marginTop: 10,
      paddingHorizontal: 20,
    },
    userName: {
      fontSize: 20,
      fontWeight: '800',
      color: isDark ? '#F5F6FC' : '#1F2440',
      letterSpacing: -0.3,
      textAlign: 'center',
    },
    userPhone: {
      fontSize: 13,
      fontWeight: '500',
      color: isDark ? '#9AA0BD' : '#646B8C',
      marginTop: 2,
    },

    /* Section label above each card */
    sectionLabel: {
      fontSize: 11.5,
      fontWeight: '700',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: isDark ? '#646B8C' : '#9AA0BD',
      marginHorizontal: 28,
      marginTop: 16,
      marginBottom: 6,
    },

    /* Shared card surface */
    card: {
      backgroundColor: isDark ? '#111C35' : '#FFFFFF',
      borderRadius: 16,
      marginHorizontal: 16,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: isDark ? '#1E2D4A' : '#EEF0F8',
      shadowColor: '#1F2440',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 8,
      elevation: 2,
    },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
    },
    menuDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: isDark ? '#1E2D4A' : '#E3E6F2',
      marginLeft: 48,
    },
    menuIconContainer: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: isDark ? '#192646' : '#EEF0FE',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    menuContent: {
      flex: 1,
    },
    menuTitle: {
      fontSize: 14.5,
      fontWeight: '600',
      color: isDark ? '#F5F6FC' : '#1F2440',
    },
    menuSubtitle: {
      fontSize: 12,
      color: isDark ? '#9AA0BD' : '#646B8C',
      marginTop: 1,
    },

    /* Log Out */
    logoutCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FFFFFF',
      borderRadius: 16,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(239, 68, 68, 0.28)' : '#FDE2E2',
      marginHorizontal: 16,
      marginTop: 16,
      paddingVertical: 10,
      paddingHorizontal: 12,
      shadowColor: '#1F2440',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.2 : 0.04,
      shadowRadius: 8,
      elevation: 2,
    },
    logoutIconContainer: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.22)' : '#FEE2E2',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    logoutText: {
      flex: 1,
      fontSize: 14.5,
      fontWeight: '700',
      color: '#DC2626',
    },

    /* Footer */
    footerContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 16,
      marginBottom: 4,
      gap: 5,
    },
    footerText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: isDark ? '#646B8C' : '#9AA0BD',
    },

    /* Modals (Theme, Edit Name, Photo, Status, Blocked) */
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 20,
    },
    modalContainer: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: isDark ? '#111C35' : '#FFFFFF',
      borderRadius: 24,
      padding: 24,
      borderWidth: 1,
      borderColor: isDark ? '#1E2D4A' : '#E3E6F2',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 20,
      elevation: 8,
    },
    modalHeader: {
      marginBottom: 20,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: isDark ? '#F5F6FC' : '#1F2440',
    },
    modalSubtitle: {
      fontSize: 13,
      color: isDark ? '#9AA0BD' : '#646B8C',
      marginTop: 4,
    },
    themeOptionList: {
      gap: 12,
      marginBottom: 20,
    },
    themeOption: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: isDark ? '#1E2D4A' : '#E3E6F2',
      backgroundColor: isDark ? '#192646' : '#F5F6FC',
    },
    themeOptionSelected: {
      borderColor: '#5465F0',
      backgroundColor: isDark ? '#2A2F4F' : '#EEF0FE',
    },
    themeOptionContent: {
      flex: 1,
    },
    themeOptionLabel: {
      fontSize: 16,
      fontWeight: '700',
      color: isDark ? '#F5F6FC' : '#1F2440',
    },
    themeOptionDesc: {
      fontSize: 12.5,
      color: isDark ? '#9AA0BD' : '#646B8C',
      marginTop: 2,
    },
    radioCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: isDark ? '#646B8C' : '#D3D7EA',
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioCircleSelected: {
      borderColor: '#5465F0',
      backgroundColor: '#5465F0',
    },

    /* Edit Modal */
    editModalContainer: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: isDark ? '#111C35' : '#FFFFFF',
      borderRadius: 24,
      padding: 24,
      borderWidth: 1,
      borderColor: isDark ? '#1E2D4A' : '#E3E6F2',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.35,
      shadowRadius: 20,
      elevation: 8,
    },
    editModalIconBadge: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: isDark ? '#192646' : '#EEF0FE',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    editModalTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: isDark ? '#F5F6FC' : '#1F2440',
      marginBottom: 4,
    },
    editModalSubtitle: {
      fontSize: 13,
      color: isDark ? '#9AA0BD' : '#646B8C',
      lineHeight: 18,
      marginBottom: 16,
    },
    editModalInputWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: isDark ? '#192646' : '#F5F6FC',
      borderWidth: 1.5,
      borderColor: isDark ? '#1E2D4A' : '#E3E6F2',
      borderRadius: 14,
      paddingHorizontal: 14,
      height: 50,
      marginBottom: 16,
    },
    editModalInputWrapperFocused: {
      borderColor: '#5465F0',
      backgroundColor: isDark ? '#2A2F4F' : '#FFFFFF',
    },
    editModalInput: {
      flex: 1,
      fontSize: 15,
      color: isDark ? '#F5F6FC' : '#1F2440',
      marginLeft: 10,
    },
    editModalErrorText: {
      fontSize: 12.5,
      color: '#EF4444',
      marginTop: -10,
      marginBottom: 14,
      marginLeft: 4,
    },
    editModalButtonsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    editModalCancelBtn: {
      flex: 1,
      height: 48,
      borderRadius: 14,
      backgroundColor: isDark ? '#192646' : '#EEF0F8',
      alignItems: 'center',
      justifyContent: 'center',
    },
    editModalCancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: isDark ? '#9AA0BD' : '#646B8C',
    },
    editModalSaveBtn: {
      flex: 1,
      height: 48,
      borderRadius: 14,
      backgroundColor: '#5465F0',
      alignItems: 'center',
      justifyContent: 'center',
    },
    editModalSaveText: {
      fontSize: 15,
      fontWeight: '700',
      color: '#FFFFFF',
    },

    /* Photo Options Items */
    photoOptionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 14,
      backgroundColor: isDark ? '#192646' : '#F5F6FC',
      marginBottom: 10,
    },
    photoOptionIcon: {
      marginRight: 14,
    },
    photoOptionText: {
      fontSize: 16,
      fontWeight: '600',
      color: isDark ? '#F5F6FC' : '#1F2440',
    },
    photoOptionDestructiveText: {
      color: '#EF4444',
    },
  });
};

export const styles = createStyles(defaultTheme);

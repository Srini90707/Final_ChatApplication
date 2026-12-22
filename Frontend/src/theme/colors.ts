export interface ThemeColors {
  // Brand
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primaryPressed: string;
  primaryGradient: readonly [string, string, ...string[]];
  /** Soft wash behind screen headers and empty states (decorative, never behind body text on its own). */
  headerGradient: readonly [string, string, ...string[]];
  /** Whole-screen background grading, top to bottom. */
  backgroundGradient: readonly [string, string, ...string[]];
  /** Sent message bubbles. */
  sentBubbleGradient: readonly [string, string, ...string[]];
  /** Secondary accent (online, success, Meet Safe safe state). */
  accent: string;

  // Surfaces & Backgrounds
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceVariant: string;
  card: string;

  // Chips & Tab Bar
  chipBackground: string;
  chipActiveBackground: string;
  chipBorder: string;
  tabBarBackground: string;
  tabBarBorder: string;
  glowColor: string;

  // Typography
  text: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textTertiary: string;

  // Form Controls & Borders
  border: string;
  borderLight: string;
  inputBackground: string;
  placeholder: string;

  // Chat Bubbles & Content
  messageSent: string;
  messageSentText: string;
  messageReceived: string;
  messageReceivedText: string;
  incomingMessage: string;
  incomingMessageText: string;
  outgoingMessage: string;
  outgoingMessageText: string;
  timestampIncoming: string;
  timestampOutgoing: string;
  dateSeparatorBg: string;
  dateSeparatorText: string;

  // Status & Feedback
  success: string;
  danger: string;
  error: string;
  warning: string;
  online: string;
  offline: string;
  typing: string;

  // Interactive & Badges
  badge: string;
  badgeText: string;
  icon: string;
  iconSecondary: string;
  ripple: string;

  // Invariants
  white: string;
  black: string;
}

export const lightColors: ThemeColors = {
  // "Morning mist": periwinkle -> lavender for actions, misty cool surfaces, indigo ink.
  primary: '#5465F0',
  primaryDark: '#4352D8',
  primaryLight: '#EEF0FE',
  primaryPressed: '#4352D8',
  primaryGradient: ['#5465F0', '#8B6CF0'] as const,
  headerGradient: ['#EAEDFF', '#F3EEFF', '#F5F6FC'] as const,
  backgroundGradient: ['#F1F3FF', '#F7F5FF', '#F5F6FC'] as const,
  sentBubbleGradient: ['#5C6DF2', '#8670F0'] as const,
  accent: '#14B8A6',

  // Surfaces
  background: '#F5F6FC',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceVariant: '#EEF0F8',
  card: '#FFFFFF',

  // Chips & Tab Bar
  chipBackground: '#EEF0F8',
  chipActiveBackground: '#5465F0',
  chipBorder: '#E3E6F2',
  tabBarBackground: 'rgba(255, 255, 255, 0.94)',
  tabBarBorder: 'rgba(227, 230, 242, 0.9)',
  glowColor: 'rgba(84, 101, 240, 0.28)',

  // Indigo ink typography
  text: '#1F2440',
  textPrimary: '#1F2440',
  textSecondary: '#646B8C',
  textMuted: '#9AA0BD',
  textTertiary: '#9AA0BD',

  // Form Controls & Borders
  border: '#E3E6F2',
  borderLight: '#EEF0F8',
  inputBackground: '#F5F6FC',
  placeholder: '#9AA0BD',

  // Chat: periwinkle sent / white received on the misty chat background
  messageSent: '#5C6DF2',
  messageSentText: '#FFFFFF',
  messageReceived: '#FFFFFF',
  messageReceivedText: '#1F2440',
  incomingMessage: '#FFFFFF',
  incomingMessageText: '#1F2440',
  outgoingMessage: '#5C6DF2',
  outgoingMessageText: '#FFFFFF',
  timestampIncoming: '#8A90AE',
  timestampOutgoing: 'rgba(255, 255, 255, 0.85)',
  dateSeparatorBg: '#E6E8F7',
  dateSeparatorText: '#4A5175',

  // Status & Feedback
  success: '#14B8A6',
  danger: '#E5484D',
  error: '#E5484D',
  warning: '#F2A93B',
  online: '#14B8A6',
  offline: '#9AA0BD',
  typing: '#5465F0',

  // Badges & Actions
  badge: '#5465F0',
  badgeText: '#FFFFFF',
  icon: '#5465F0',
  iconSecondary: '#646B8C',
  ripple: 'rgba(84, 101, 240, 0.12)',

  // Invariants
  white: '#FFFFFF',
  black: '#000000',
};

export const darkColors: ThemeColors = {
  // Electric Royal Blue on Dark Navy & Gradient
  primary: '#7B86F7',
  primaryDark: '#4352D8',
  primaryLight: '#1E293B',
  primaryPressed: '#4352D8',
  primaryGradient: ['#5465F0', '#8B6CF0'] as const,
  headerGradient: ['#141E3A', '#171C3A', '#0B1120'] as const,
  backgroundGradient: ['#0E1630', '#0D1328', '#0B1120'] as const,
  sentBubbleGradient: ['#5465F0', '#7A62E8'] as const,
  accent: '#2DD4BF',

  // Deep Navy Charcoal Surfaces (NOT pitch black)
  background: '#0B1120',
  surface: '#111C35',
  surfaceElevated: '#192646',
  surfaceVariant: '#192646',
  card: '#111C35',

  // Chips & Tab Bar
  chipBackground: '#192646',
  chipActiveBackground: '#5465F0',
  chipBorder: '#1E2D4A',
  tabBarBackground: 'rgba(17, 28, 53, 0.92)',
  tabBarBorder: 'rgba(30, 45, 74, 0.8)',
  glowColor: 'rgba(139, 108, 240, 0.45)',

  // High-Contrast Clean White / Slate Typography
  text: '#F8FAFC',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textTertiary: '#64748B',

  // Dark Slate Borders & Inputs
  border: '#1E2D4A',
  borderLight: '#16233B',
  inputBackground: '#16233B',
  placeholder: '#64748B',

  // Chat Colors: Electric Blue Sent / Dark Navy Slate Received
  messageSent: '#5465F0',
  messageSentText: '#FFFFFF',
  messageReceived: '#192646',
  messageReceivedText: '#F8FAFC',
  incomingMessage: '#192646',
  incomingMessageText: '#F8FAFC',
  outgoingMessage: '#5465F0',
  outgoingMessageText: '#FFFFFF',
  timestampIncoming: '#94A3B8',
  timestampOutgoing: 'rgba(255, 255, 255, 0.85)',
  dateSeparatorBg: '#192646',
  dateSeparatorText: '#94A3B8',

  // Status & Feedback
  success: '#2DD4BF',
  danger: '#F87171',
  error: '#F87171',
  warning: '#FBBF24',
  online: '#2DD4BF',
  offline: '#64748B',
  typing: '#7B86F7',

  // Badges & Actions
  badge: '#5465F0',
  badgeText: '#FFFFFF',
  icon: '#7B86F7',
  iconSecondary: '#94A3B8',
  ripple: 'rgba(84, 101, 240, 0.2)',

  // Invariants
  white: '#FFFFFF',
  black: '#000000',
};

// Backwards-compatibility alias with existing src/constants/colors.ts
export const colors = lightColors;
export type ColorTokens = ThemeColors;

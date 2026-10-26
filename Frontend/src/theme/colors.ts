export interface ThemeColors {
  // Brand
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primaryPressed: string;
  primaryGradient: readonly [string, string, ...string[]];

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
  // Primary Blue Brand & Gradient
  primary: '#2575E6',
  primaryDark: '#1558B5',
  primaryLight: '#EFF6FF',
  primaryPressed: '#175CD3',
  primaryGradient: ['#2575E6', '#5B5BF0'] as const,

  // Clean White / Soft Cool-Gray Surfaces
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceVariant: '#F1F5F9',
  card: '#FFFFFF',

  // Chips & Tab Bar
  chipBackground: '#F1F5F9',
  chipActiveBackground: '#2575E6',
  chipBorder: '#E2E8F0',
  tabBarBackground: 'rgba(255, 255, 255, 0.92)',
  tabBarBorder: 'rgba(226, 232, 240, 0.8)',
  glowColor: 'rgba(37, 117, 230, 0.35)',

  // High-Contrast Modern Slate Typography
  text: '#0F172A',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  textMuted: '#94A3B8',
  textTertiary: '#94A3B8',

  // Crisp Form Controls & Borders
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  inputBackground: '#F8FAFC',
  placeholder: '#94A3B8',

  // Chat Colors: Brand Blue Sent / Soft Cool-Slate Received
  messageSent: '#2575E6',
  messageSentText: '#FFFFFF',
  messageReceived: '#F1F5F9',
  messageReceivedText: '#0F172A',
  incomingMessage: '#F1F5F9',
  incomingMessageText: '#0F172A',
  outgoingMessage: '#2575E6',
  outgoingMessageText: '#FFFFFF',
  timestampIncoming: '#64748B',
  timestampOutgoing: 'rgba(255, 255, 255, 0.85)',
  dateSeparatorBg: '#E2E8F0',
  dateSeparatorText: '#475569',

  // Status & Feedback
  success: '#10B981',
  danger: '#EF4444',
  error: '#EF4444',
  warning: '#F59E0B',
  online: '#10B981',
  offline: '#94A3B8',
  typing: '#2575E6',

  // Badges & Actions
  badge: '#2575E6',
  badgeText: '#FFFFFF',
  icon: '#2575E6',
  iconSecondary: '#64748B',
  ripple: 'rgba(37, 117, 230, 0.12)',

  // Invariants
  white: '#FFFFFF',
  black: '#000000',
};

export const darkColors: ThemeColors = {
  // Electric Royal Blue on Dark Navy & Gradient
  primary: '#3B82F6',
  primaryDark: '#1D4ED8',
  primaryLight: '#1E293B',
  primaryPressed: '#1D4ED8',
  primaryGradient: ['#2575E6', '#5B5BF0'] as const,

  // Deep Navy Charcoal Surfaces (NOT pitch black)
  background: '#0B1120',
  surface: '#111C35',
  surfaceElevated: '#192646',
  surfaceVariant: '#192646',
  card: '#111C35',

  // Chips & Tab Bar
  chipBackground: '#192646',
  chipActiveBackground: '#2575E6',
  chipBorder: '#1E2D4A',
  tabBarBackground: 'rgba(17, 28, 53, 0.92)',
  tabBarBorder: 'rgba(30, 45, 74, 0.8)',
  glowColor: 'rgba(91, 91, 240, 0.45)',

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
  messageSent: '#2575E6',
  messageSentText: '#FFFFFF',
  messageReceived: '#192646',
  messageReceivedText: '#F8FAFC',
  incomingMessage: '#192646',
  incomingMessageText: '#F8FAFC',
  outgoingMessage: '#2563EB',
  outgoingMessageText: '#FFFFFF',
  timestampIncoming: '#94A3B8',
  timestampOutgoing: 'rgba(255, 255, 255, 0.85)',
  dateSeparatorBg: '#192646',
  dateSeparatorText: '#94A3B8',

  // Status & Feedback
  success: '#10B981',
  danger: '#F87171',
  error: '#F87171',
  warning: '#FBBF24',
  online: '#10B981',
  offline: '#64748B',
  typing: '#3B82F6',

  // Badges & Actions
  badge: '#2563EB',
  badgeText: '#FFFFFF',
  icon: '#3B82F6',
  iconSecondary: '#94A3B8',
  ripple: 'rgba(37, 99, 235, 0.18)',

  // Invariants
  white: '#FFFFFF',
  black: '#000000',
};

// Backwards-compatibility alias with existing src/constants/colors.ts
export const colors = lightColors;
export type ColorTokens = ThemeColors;

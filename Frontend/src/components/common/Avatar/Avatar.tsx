import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

export type AvatarSize =
  | number
  | 'xs'
  | 'sm'
  | 'md'
  | 'lg'
  | 'xl'
  | 'xxl'
  | 'small'
  | 'medium'
  | 'large'
  | 'xlarge';

export interface AvatarProps {
  name?: string | null;
  imageUri?: string | null;
  uri?: string | null;
  size?: AvatarSize;
  isOnline?: boolean;
  showOnlineDot?: boolean;
  showStatus?: boolean;
  isGroup?: boolean;
  showEditBadge?: boolean;
  onEditPress?: () => void;
  onPress?: () => void;
}

const SIZE_MAP: Record<string, number> = {
  xs: 28,
  sm: 36,
  small: 36,
  md: 44,
  medium: 48,
  lg: 52,
  large: 64,
  xl: 64,
  xlarge: 96,
  xxl: 96,
};

const GRADIENT_PALETTES: [string, string][] = [
  ['#5465F0', '#8B6CF0'], // Blue to Indigo
  ['#9B7CF3', '#EC4899'], // Purple to Pink
  ['#22B8C9', '#6B7AF5'], // Cyan to Blue
  ['#14B8A6', '#0F9488'], // Emerald to Forest
  ['#F59E0B', '#EF4444'], // Amber to Rose
  ['#EC4899', '#F43F5E'], // Pink to Rose
  ['#6A66EE', '#A855F7'], // Indigo to Purple
];

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

const getGradientForName = (name?: string | null): [string, string] => {
  if (!name || !name.trim()) return GRADIENT_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % GRADIENT_PALETTES.length;
  return GRADIENT_PALETTES[index];
};

const AvatarComponent: React.FC<AvatarProps> = ({
  name,
  imageUri,
  uri,
  size = 52,
  isOnline = false,
  showOnlineDot,
  showStatus,
  isGroup = false,
  showEditBadge = false,
  onEditPress,
  onPress,
}) => {
  const { theme } = useTheme();

  const finalImageUri = useMemo(() => {
    const raw = imageUri || uri;
    if (!raw) return null;
    if (raw.startsWith('http') || raw.startsWith('data:') || raw.startsWith('file:') || raw.startsWith('blob:')) {
      return raw;
    }
    return `data:image/jpeg;base64,${raw}`;
  }, [imageUri, uri]);
  // Stable source object: only changes when the image itself changes.
  const imageSource = useMemo(() => (finalImageUri ? { uri: finalImageUri } : null), [finalImageUri]);
  const shouldShowOnline = (showOnlineDot ?? showStatus ?? true) && isOnline;
  const resolvedSize = typeof size === 'number' ? size : SIZE_MAP[size] || 52;
  const initials = useMemo(() => getInitials(name), [name]);
  const gradient = useMemo(() => getGradientForName(name), [name]);

  const dotSize = Math.max(12, Math.round(resolvedSize * 0.25));
  const dotBorderSize = 2.5;

  const content = (
    <View style={[styles.container, { width: resolvedSize, height: resolvedSize }]}>
      {finalImageUri ? (
        // expo-image keeps decoded images in a memory/disk cache and does not reload when the
        // parent re-renders with the same source, so avatars no longer flash on list updates.
        <Image
          source={imageSource}
          style={{ width: resolvedSize, height: resolvedSize, borderRadius: resolvedSize / 2 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={finalImageUri}
          transition={0}
        />
      ) : isGroup ? (
        <LinearGradient
          colors={['#5465F0', '#8B6CF0']}
          style={[styles.gradientFallback, { width: resolvedSize, height: resolvedSize, borderRadius: resolvedSize / 2 }]}
        >
          <Ionicons name="people" size={Math.round(resolvedSize * 0.44)} color="#FFFFFF" />
        </LinearGradient>
      ) : (
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.gradientFallback, { width: resolvedSize, height: resolvedSize, borderRadius: resolvedSize / 2 }]}
        >
          <Text style={[styles.initialsText, { fontSize: Math.round(resolvedSize * 0.38) }]}>
            {initials}
          </Text>
        </LinearGradient>
      )}

      {shouldShowOnline && (
        <View
          style={[
            styles.onlineBadge,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              borderWidth: dotBorderSize,
              borderColor: theme.colors.surface,
              backgroundColor: theme.colors.online,
              bottom: 0,
              right: 0,
            },
          ]}
        />
      )}

      {showEditBadge && (
        <View
          style={[
            styles.editBadge,
            {
              width: Math.max(24, Math.round(resolvedSize * 0.3)),
              height: Math.max(24, Math.round(resolvedSize * 0.3)),
              borderRadius: Math.max(12, Math.round(resolvedSize * 0.15)),
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.surface,
            },
          ]}
        >
          <Ionicons name="pencil" size={Math.max(12, Math.round(resolvedSize * 0.16))} color="#FFFFFF" />
        </View>
      )}
    </View>
  );

  if (onPress || onEditPress) {
    return (
      <View style={{ position: 'relative' }}>
        {content}
      </View>
    );
  }

  return content;
};

/** Memoized: rows re-render often, the avatar only when its own props change. */
export const Avatar = React.memo(AvatarComponent);
Avatar.displayName = 'Avatar';

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradientFallback: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsText: {
    color: '#FFFFFF',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  onlineBadge: {
    position: 'absolute',
  },
  editBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
});

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme';

export interface AttachmentOption {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Two-stop gradient for the icon tile. */
  colors: [string, string];
  onPress: () => void;
}

interface AttachmentGridProps {
  options: AttachmentOption[];
}

/** Attachment picker laid out as a 3-column grid of gradient icon tiles with labels. */
export const AttachmentGrid: React.FC<AttachmentGridProps> = ({ options }) => {
  const { theme } = useTheme();

  return (
    <View style={styles.grid}>
      {options.map((option) => (
        <TouchableOpacity
          key={option.key}
          style={styles.cell}
          onPress={option.onPress}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={option.label}
        >
          <LinearGradient
            colors={option.colors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.tile, { shadowColor: option.colors[1] }]}
          >
            <Ionicons name={option.icon} size={26} color="#FFFFFF" />
          </LinearGradient>
          <Text
            style={[styles.label, { color: theme.colors.textPrimary }]}
            numberOfLines={1}
          >
            {option.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingTop: 12,
    paddingBottom: 4,
  },
  cell: {
    width: '33.333%',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  tile: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  label: {
    marginTop: 9,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});

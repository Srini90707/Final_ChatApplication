import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '@/theme';

/** Matches the link the app sends for "Current Location" (and pasted Google Maps links). */
export const MAPS_LINK_REGEX = /https:\/\/(?:maps\.google\.com\/\?q=[^\s]+|www\.google\.com\/maps[^\s]*)/i;

export interface LocationCardProps {
  url: string;
  isOutgoing: boolean;
}

function parseCoords(url: string): { lat: number; lng: number } | null {
  const match = url.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) || url.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

const formatCoord = (value: number, positive: string, negative: string) =>
  `${Math.abs(value).toFixed(5)}° ${value >= 0 ? positive : negative}`;

/**
 * Location message card, for sender and receiver. The "map" is drawn locally rather than loaded
 * from a tile server: fetching a map image would send the coordinates to a third party, which the
 * end-to-end encrypted chat is meant to avoid.
 */
export const LocationCard: React.FC<LocationCardProps> = ({ url, isOutgoing }) => {
  const { theme } = useTheme();
  const dark = theme.isDark;
  const coords = parseCoords(url);

  const mapBg = isOutgoing ? 'rgba(255,255,255,0.92)' : dark ? '#1E2540' : '#E9EDFB';
  const road = isOutgoing ? '#FFFFFF' : dark ? '#2E3860' : '#FFFFFF';
  const block = isOutgoing ? '#E4E7FB' : dark ? '#252D4D' : '#DDE3F7';
  const park = isOutgoing ? '#D5F2E6' : dark ? '#1F3A3A' : '#D3F0E3';
  const water = isOutgoing ? '#D6E6FB' : dark ? '#1D2E4E' : '#D2E3FA';
  const titleColor = isOutgoing ? '#FFFFFF' : theme.colors.textPrimary;
  const subColor = isOutgoing ? 'rgba(255,255,255,0.8)' : theme.colors.textSecondary;
  const accent = isOutgoing ? '#FFFFFF' : theme.colors.primary;
  const divider = isOutgoing ? 'rgba(255,255,255,0.22)' : theme.colors.border;

  const open = () => {
    Linking.openURL(url).catch(() => {});
  };

  return (
    <TouchableOpacity
      onPress={open}
      activeOpacity={0.85}
      accessibilityRole="link"
      accessibilityLabel="Shared location. Open in Maps"
      style={styles.card}
    >
      <View style={[styles.map, { backgroundColor: mapBg }]}>
        <View style={[styles.blockA, { backgroundColor: block }]} />
        <View style={[styles.blockB, { backgroundColor: block }]} />
        <View style={[styles.park, { backgroundColor: park }]} />
        <View style={[styles.water, { backgroundColor: water }]} />
        <View style={[styles.roadH, { backgroundColor: road }]} />
        <View style={[styles.roadV, { backgroundColor: road }]} />
        <View style={[styles.roadDiag, { backgroundColor: road }]} />

        <View style={styles.pinWrap} pointerEvents="none">
          <View style={[styles.pulse, { backgroundColor: theme.colors.primary }]} />
          <View style={[styles.pin, { backgroundColor: theme.colors.primary }]}>
            <Ionicons name="location" size={18} color="#FFFFFF" />
          </View>
          <View style={[styles.pinShadow]} />
        </View>
      </View>

      <View style={styles.info}>
        <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
          Location
        </Text>
        <Text style={[styles.coords, { color: subColor }]} numberOfLines={1}>
          {coords
            ? `${formatCoord(coords.lat, 'N', 'S')}, ${formatCoord(coords.lng, 'E', 'W')}`
            : 'Shared location'}
        </Text>
      </View>

      <View style={[styles.action, { borderTopColor: divider }]}>
        <Ionicons name="navigate-outline" size={15} color={accent} />
        <Text style={[styles.actionText, { color: accent }]}>Open in Maps</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: 236,
    marginTop: 2,
  },
  map: {
    height: 118,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockA: { position: 'absolute', top: 10, left: 12, width: 70, height: 34, borderRadius: 6 },
  blockB: { position: 'absolute', bottom: 12, right: 18, width: 64, height: 30, borderRadius: 6 },
  park: { position: 'absolute', top: 12, right: 14, width: 58, height: 40, borderRadius: 14 },
  water: { position: 'absolute', bottom: -18, left: -16, width: 90, height: 56, borderRadius: 30 },
  roadH: { position: 'absolute', top: 58, left: 0, right: 0, height: 8 },
  roadV: { position: 'absolute', top: 0, bottom: 0, left: 104, width: 8 },
  roadDiag: {
    position: 'absolute',
    top: 40,
    left: -20,
    width: 300,
    height: 5,
    transform: [{ rotate: '-24deg' }],
  },
  pinWrap: { alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 54, height: 54, borderRadius: 27, opacity: 0.18 },
  pin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  pinShadow: {
    width: 12,
    height: 4,
    borderRadius: 2,
    marginTop: 3,
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  info: { paddingTop: 10, paddingHorizontal: 2 },
  title: { fontSize: 15, fontWeight: '700' },
  coords: { fontSize: 12, marginTop: 2 },
  action: {
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionText: { fontSize: 14, fontWeight: '600' },
});

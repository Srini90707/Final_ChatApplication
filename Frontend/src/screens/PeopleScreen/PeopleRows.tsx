import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '@/components/common';
import { useTheme, useThemedStyles } from '@/theme';
import { ConnectionDto, DiscoverUserDto } from '@/types/connection';
import { formatPreviewTime } from '@/utils/dateUtils';
import { createStyles } from './PeopleScreen.styles';
import { toImageUri } from '@/utils/imageUri';

/** Profile photos arrive as a storage URL (/avatars/...); older data may still be base64. */
export const toAvatarUri = (image?: string | null): string | null => toImageUri(image) ?? null;

const displayName = (name?: string | null, fallback?: string | null) =>
  (name && name.trim()) || fallback || 'Unknown';

interface StatusLineProps {
  color: string;
  label: string;
  badgeStyle: object;
}

const StatusLine: React.FC<StatusLineProps> = ({ color, label, badgeStyle }) => {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.statusLineRow}>
      <View style={[styles.badgeRow, badgeStyle]}>
        <View style={[styles.statusDot, { backgroundColor: color }]} />
        <Text style={[styles.statusLabel, { color }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
};

/** Name with an optional relative time beside it (like a chat list row). */
const NameRow: React.FC<{ name: string; time?: string }> = ({ name, time }) => {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.nameRow}>
      <Text style={styles.userNameFlex} numberOfLines={1}>
        {name}
      </Text>
      {time ? (
        <Text style={styles.statusTime} numberOfLines={1}>
          {time}
        </Text>
      ) : null}
    </View>
  );
};

/* Explore */

export interface DiscoverRowProps {
  item: DiscoverUserDto;
  busy: boolean;
  onConnect: (item: DiscoverUserDto) => void;
  onCancel: (item: DiscoverUserDto) => void;
  onAccept: (connectionId: string | null | undefined, number: string) => void;
  onDecline: (connectionId: string | null | undefined, number: string) => void;
}

export const DiscoverRow = React.memo<DiscoverRowProps>(
  ({ item, busy, onConnect, onCancel, onAccept, onDecline }) => {
    const { theme } = useTheme();
    const styles = useThemedStyles(createStyles);
    const name = displayName(item.name, item.number);
    const status = item.connectionStatus;

    return (
      <View style={styles.userCard}>
        <View style={styles.userCardLeft}>
          <Avatar uri={toAvatarUri(item.profileImage)} name={name} size={48} />
          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {name}
            </Text>
            {status === 'PENDING_SENT' ? (
              <StatusLine color="#EA580C" label="Request sent" badgeStyle={styles.pendingBadge} />
            ) : status === 'PENDING_RECEIVED' ? (
              <StatusLine color="#6A66EE" label="Wants to connect" badgeStyle={styles.requestedBadge} />
            ) : (
              <Text style={styles.userNumber} numberOfLines={1}>
                New on the app
              </Text>
            )}
          </View>
        </View>

        <View style={styles.actionContainer}>
          {busy ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : status === 'PENDING_SENT' ? (
            <TouchableOpacity
              style={styles.pendingBtn}
              onPress={() => onCancel(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Cancel request to ${name}`}
            >
              <Ionicons name="time" size={13} color="#F97316" />
              <Text style={styles.pendingBtnText}>Pending</Text>
            </TouchableOpacity>
          ) : status === 'PENDING_RECEIVED' ? (
            <>
              <TouchableOpacity
                onPress={() => onAccept(item.connectionId, item.number)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`Accept ${name}`}
              >
                <LinearGradient
                  colors={['#14B8A6', '#0F9488']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.acceptBtnGradient}
                >
                  <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  <Text style={styles.acceptBtnText}>Accept</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconRejectBtn}
                onPress={() => onDecline(item.connectionId, item.number)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`Decline ${name}`}
              >
                <Ionicons name="close" size={15} color="#EF4444" />
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              onPress={() => onConnect(item)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Connect with ${name}`}
            >
              <LinearGradient
                colors={['#5465F0', '#8B6CF0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.connectBtnGradient}
              >
                <Ionicons name="person-add" size={13} color="#FFFFFF" />
                <Text style={styles.connectBtnText}>Connect</Text>
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }
);
DiscoverRow.displayName = 'DiscoverRow';

/* Requests (incoming) */

export interface IncomingRowProps {
  item: ConnectionDto;
  busy: boolean;
  onAccept: (connectionId: string | null | undefined, number: string) => void;
  onDecline: (connectionId: string | null | undefined, number: string) => void;
}

export const IncomingRow = React.memo<IncomingRowProps>(({ item, busy, onAccept, onDecline }) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const name = displayName(item.senderName, item.senderId);

  return (
    <View style={styles.userCard}>
      <View style={styles.userCardLeft}>
        <Avatar uri={toAvatarUri(item.senderProfileImage)} name={name} size={48} />
        <View style={styles.userInfo}>
          <NameRow name={name} time={formatPreviewTime(item.createdAt)} />
          <StatusLine
            color={theme.isDark ? '#A5B4FC' : '#5A55E0'}
            label="Wants to connect"
            badgeStyle={styles.requestedBadge}
          />
        </View>
      </View>

      <View style={styles.actionContainer}>
        {busy ? (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        ) : (
          <>
            <TouchableOpacity
              onPress={() => onAccept(item.id, item.senderId)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Accept ${name}`}
            >
              <LinearGradient
                colors={['#14B8A6', '#0F9488']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.acceptBtnGradient}
              >
                <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                <Text style={styles.acceptBtnText}>Accept</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconRejectBtn}
              onPress={() => onDecline(item.id, item.senderId)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Decline ${name}`}
            >
              <Ionicons name="close" size={15} color="#EF4444" />
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
});
IncomingRow.displayName = 'IncomingRow';

/* Pending (outgoing) */

export interface OutgoingRowProps {
  item: ConnectionDto;
  busy: boolean;
  onCancel: (connectionId: string | null | undefined, number: string) => void;
}

export const OutgoingRow = React.memo<OutgoingRowProps>(({ item, busy, onCancel }) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const name = displayName(item.receiverName, item.receiverId);

  return (
    <View style={styles.userCard}>
      <View style={styles.userCardLeft}>
        <Avatar uri={toAvatarUri(item.receiverProfileImage)} name={name} size={48} />
        <View style={styles.userInfo}>
          <NameRow name={name} time={formatPreviewTime(item.createdAt)} />
          <StatusLine
            color={theme.isDark ? '#FB923C' : '#EA580C'}
            label="Awaiting reply"
            badgeStyle={styles.pendingBadge}
          />
        </View>
      </View>

      <View style={styles.actionContainer}>
        {busy ? (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        ) : (
          <TouchableOpacity
            style={styles.rejectBtn}
            onPress={() => onCancel(item.id, item.receiverId)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Cancel request to ${name}`}
          >
            <Ionicons name="close" size={13} color="#DC2626" />
            <Text style={styles.rejectBtnText}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
});
OutgoingRow.displayName = 'OutgoingRow';

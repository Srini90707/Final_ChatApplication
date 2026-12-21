import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import { AtmosphericBackground } from '@/components/common';
import { connectionApi } from '@/services/connection/connectionApi';
import { websocketService } from '@/services/websocket/websocketService';
import { useTheme, useThemedStyles } from '@/theme';
import { ConnectionDto, DiscoverUserDto } from '@/types/connection';
import { createStyles } from './PeopleScreen.styles';

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

interface PeopleScreenProps {
  onOpenChat?: (userId: string) => void;
  /**
   * Whether this screen is currently visible. When embedded as a hidden tab it must not refetch
   * on every navigation focus (e.g. each time the user comes back from a chat). Defaults to true
   * for the standalone route.
   */
  isActive?: boolean;
}

export const PeopleScreen: React.FC<PeopleScreenProps> = ({ onOpenChat, isActive = true }) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [activeTab, setActiveTab] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const [discoverUsers, setDiscoverUsers] = useState<DiscoverUserDto[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ConnectionDto[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<ConnectionDto[]>([]);
  const [pendingCount, setPendingCount] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<Record<string, boolean>>({});

  // Overlapping triggers (mount, focus, socket events, pull-to-refresh) share one in-flight load.
  const loadInFlightRef = useRef<Promise<void> | null>(null);
  const loadData = useCallback((): Promise<void> => {
    if (loadInFlightRef.current) return loadInFlightRef.current;
    const run = (async () => {
    try {
      const [users, incoming, outgoing, count, blockedList] = await Promise.all([
        connectionApi.getDiscoverUsers().catch(() => []),
        connectionApi.getIncomingRequests().catch(() => []),
        connectionApi.getOutgoingRequests().catch(() => []),
        connectionApi.getRequestCount().catch(() => 0),
        connectionApi.getBlockedUsers().catch(() => []),
      ]);

      const blockedPhoneSet = new Set(
        blockedList.map((b) => (b.number || '').replace(/\D/g, '').slice(-10)).filter(Boolean)
      );

      // Filter out users who are already connected/accepted OR blocked
      const availableUsers = users.filter((u) => {
        if (u.connectionStatus === 'ACCEPTED' || u.connectionStatus === 'BLOCKED') {
          return false;
        }
        const phone = (u.number || '').replace(/\D/g, '').slice(-10);
        if (phone && blockedPhoneSet.has(phone)) {
          return false;
        }
        return true;
      });

      setDiscoverUsers(availableUsers);
      setIncomingRequests(incoming);
      setOutgoingRequests(outgoing);
      setPendingCount(count);
    } catch {
      // Handled gracefully with fallback empty arrays
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    })().finally(() => {
      loadInFlightRef.current = null;
    });
    loadInFlightRef.current = run;
    return run;
  }, []);

  // Refresh on navigation focus only while visible (a hidden tab must not refetch each time the
  // user returns from a chat), and whenever the tab becomes visible.
  const isActiveRef = useRef(isActive);
  useEffect(() => {
    const becameActive = isActive && !isActiveRef.current;
    isActiveRef.current = isActive;
    if (becameActive) loadData();
  }, [isActive, loadData]);

  useFocusEffect(
    useCallback(() => {
      if (isActiveRef.current) loadData();
    }, [loadData])
  );

  useEffect(() => {
    loadData();

    // Subscribe to live connection STOMP WebSocket frames
    const unsubscribe = websocketService.subscribeToConnections((payload: any) => {
      if (payload?.status === 'REJECTED') {
        const name = payload.receiverName || payload.receiverId || 'The user';
        Alert.alert('Request Rejected', `${name} rejected your connection request.`);
      }
      loadData();
    });

    return () => {
      unsubscribe();
    };
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  // Action: Send connection request
  const handleConnect = async (targetUser: DiscoverUserDto) => {
    const key = targetUser.number;
    if (actionInProgress[key]) return;

    setActionInProgress((prev) => ({ ...prev, [key]: true }));

    // Optimistic UI update
    setDiscoverUsers((prev) =>
      prev.map((u) =>
        u.number === targetUser.number
          ? { ...u, connectionStatus: 'PENDING_SENT' }
          : u
      )
    );

    try {
      const connection = await connectionApi.sendRequest(targetUser.number);
      const isAccepted = connection.status === 'ACCEPTED';
      if (isAccepted) {
        setDiscoverUsers((prev) => prev.filter((u) => u.number !== targetUser.number));
        websocketService.emitConnectionChange(connection);
      } else {
        setDiscoverUsers((prev) =>
          prev.map((u) =>
            u.number === targetUser.number
              ? {
                ...u,
                connectionStatus: 'PENDING_SENT',
                connectionId: connection.id,
              }
              : u
          )
        );
      }
      // Reload outgoing requests
      const outgoing = await connectionApi.getOutgoingRequests();
      setOutgoingRequests(outgoing);
    } catch {
      // Revert optimistic update
      setDiscoverUsers((prev) =>
        prev.map((u) =>
          u.number === targetUser.number
            ? { ...u, connectionStatus: 'NONE' }
            : u
        )
      );
    } finally {
      setActionInProgress((prev) => ({ ...prev, [key]: false }));
    }
  };

  // Action: Accept incoming connection request
  const handleAccept = async (connectionId?: string | null, senderNumber?: string) => {
    if (!connectionId) return;
    const key = connectionId;
    if (actionInProgress[key]) return;

    setActionInProgress((prev) => ({ ...prev, [key]: true }));

    // Optimistic update
    setIncomingRequests((prev) => prev.filter((r) => r.id !== connectionId));
    setPendingCount((prev) => Math.max(0, prev - 1));
    if (senderNumber) {
      setDiscoverUsers((prev) => prev.filter((u) => u.number !== senderNumber));
    }

    try {
      await connectionApi.acceptRequest(connectionId);
      websocketService.emitConnectionChange({
        id: connectionId,
        senderId: senderNumber || '',
        receiverId: '',
        status: 'ACCEPTED',
      });
    } catch {
      loadData();
    } finally {
      setActionInProgress((prev) => ({ ...prev, [key]: false }));
    }
  };

  // Action: Decline or Cancel request
  const handleReject = async (connectionId?: string | null, targetNumber?: string) => {
    if (!connectionId) return;
    const key = connectionId;
    if (actionInProgress[key]) return;

    setActionInProgress((prev) => ({ ...prev, [key]: true }));

    // Optimistic update
    setIncomingRequests((prev) => prev.filter((r) => r.id !== connectionId));
    setOutgoingRequests((prev) => prev.filter((r) => r.id !== connectionId));
    if (targetNumber) {
      setDiscoverUsers((prev) =>
        prev.map((u) =>
          u.number === targetNumber
            ? { ...u, connectionStatus: 'NONE', connectionId: null }
            : u
        )
      );
    }

    try {
      await connectionApi.rejectRequest(connectionId);
      websocketService.emitConnectionChange({
        id: connectionId,
        senderId: targetNumber || '',
        receiverId: '',
        status: 'REJECTED',
      });
    } catch {
      loadData();
    } finally {
      setActionInProgress((prev) => ({ ...prev, [key]: false }));
    }
  };

  // Action: Unblock contact
  const handleUnblock = async (targetNumber: string, targetName?: string) => {
    const key = targetNumber;
    if (actionInProgress[key]) return;

    setActionInProgress((prev) => ({ ...prev, [key]: true }));
    try {
      await connectionApi.unblockUser(targetNumber);
      setDiscoverUsers((prev) =>
        prev.map((u) =>
          u.number === targetNumber ? { ...u, connectionStatus: 'NONE' } : u
        )
      );
      loadData();
    } catch {
      loadData();
    } finally {
      setActionInProgress((prev) => ({ ...prev, [key]: false }));
    }
  };

  // Search filtering (excluding already accepted connections)
  const filteredDiscoverUsers = useMemo(() => {
    const unaccepted = discoverUsers.filter((u) => u.connectionStatus !== 'ACCEPTED' && u.connectionStatus !== 'BLOCKED');
    const q = searchQuery.trim().toLowerCase();
    if (!q) return unaccepted;
    return unaccepted.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.number.toLowerCase().includes(q)
    );
  }, [discoverUsers, searchQuery]);

  const filteredIncoming = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return incomingRequests;
    return incomingRequests.filter(
      (r) =>
        r.senderName.toLowerCase().includes(q) ||
        r.senderId.toLowerCase().includes(q)
    );
  }, [incomingRequests, searchQuery]);

  const filteredOutgoing = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return outgoingRequests;
    return outgoingRequests.filter(
      (r) =>
        r.receiverName.toLowerCase().includes(q) ||
        r.receiverId.toLowerCase().includes(q)
    );
  }, [outgoingRequests, searchQuery]);

  // Render Discover user item
  const renderDiscoverItem = ({ item }: { item: DiscoverUserDto }) => {
    const isBusy =
      !!actionInProgress[item.number] ||
      (item.connectionId ? !!actionInProgress[item.connectionId] : false);
    const initials = getInitials(item.name);
    const avatarUri = item.profileImage
      ? item.profileImage.startsWith('data:')
        ? item.profileImage
        : `data:image/jpeg;base64,${item.profileImage}`
      : null;

    return (
      <View style={styles.userCard}>
        <View style={styles.userCardLeft}>
          <View style={styles.avatarContainer}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {item.name}
            </Text>
          </View>
        </View>

        <View style={styles.actionContainer}>
          {isBusy ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : item.connectionStatus === 'NONE' ? (
            <TouchableOpacity
              onPress={() => handleConnect(item)}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={['#1D75FD', '#7A22FD']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.connectBtnGradient}
              >
                <Ionicons name="person-add" size={13} color="#FFFFFF" />
                <Text style={styles.connectBtnText}>Connect</Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : item.connectionStatus === 'PENDING_SENT' ? (
            <TouchableOpacity
              style={styles.pendingBtn}
              onPress={() => handleReject(item.connectionId, item.number)}
              activeOpacity={0.7}
            >
              <Ionicons name="time" size={13} color="#F97316" />
              <Text style={styles.pendingBtnText}>Pending</Text>
            </TouchableOpacity>
          ) : item.connectionStatus === 'PENDING_RECEIVED' ? (
            <>
              <TouchableOpacity
                onPress={() => handleAccept(item.connectionId, item.number)}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#10B981', '#059669']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.acceptBtnGradient}
                >
                  <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  <Text style={styles.acceptBtnText}>Accept</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rejectBtn}
                onPress={() => handleReject(item.connectionId, item.number)}
                activeOpacity={0.8}
              >
                <Ionicons name="close" size={13} color="#EF4444" />
              </TouchableOpacity>
            </>
          ) : item.connectionStatus === 'BLOCKED' ? (
            <TouchableOpacity
              style={styles.unblockBtn}
              onPress={() => handleUnblock(item.number, item.name)}
              activeOpacity={0.8}
            >
              <Ionicons name="lock-open-outline" size={13} color="#10B981" />
              <Text style={styles.unblockBtnText}>Unblock</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.messageBtn}
              onPress={() => onOpenChat?.(item.number)}
              activeOpacity={0.8}
            >
              <Ionicons name="chatbubble-ellipses" size={13} color={theme.colors.primary} />
              <Text style={styles.messageBtnText}>Message</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  // Render incoming request item
  const renderIncomingItem = ({ item }: { item: ConnectionDto }) => {
    const isBusy = !!actionInProgress[item.id];
    const initials = getInitials(item.senderName);
    const avatarUri = item.senderProfileImage
      ? item.senderProfileImage.startsWith('data:')
        ? item.senderProfileImage
        : `data:image/jpeg;base64,${item.senderProfileImage}`
      : null;

    return (
      <View style={styles.userCard}>
        <View style={styles.userCardLeft}>
          <View style={styles.avatarContainer}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {item.senderName}
            </Text>
            <View style={[styles.badgeRow, styles.requestedBadge]}>
              <View style={[styles.statusDot, { backgroundColor: '#6366F1' }]} />
              <Text
                style={[styles.statusLabel, { color: theme.isDark ? '#A5B4FC' : '#4F46E5' }]}
                numberOfLines={1}
              >
                Requested
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.actionContainer}>
          {isBusy ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <>
              <TouchableOpacity
                onPress={() => handleAccept(item.id, item.senderId)}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#10B981', '#059669']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.acceptBtnGradient}
                >
                  <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  <Text style={styles.acceptBtnText}>Accept</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.rejectBtn}
                onPress={() => handleReject(item.id, item.senderId)}
                activeOpacity={0.8}
              >
                <Ionicons name="close" size={13} color="#DC2626" />
                <Text style={styles.rejectBtnText}>Decline</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  // Render outgoing request item
  const renderOutgoingItem = ({ item }: { item: ConnectionDto }) => {
    const isBusy = !!actionInProgress[item.id];
    const initials = getInitials(item.receiverName);
    const avatarUri = item.receiverProfileImage
      ? item.receiverProfileImage.startsWith('data:')
        ? item.receiverProfileImage
        : `data:image/jpeg;base64,${item.receiverProfileImage}`
      : null;

    return (
      <View style={styles.userCard}>
        <View style={styles.userCardLeft}>
          <View style={styles.avatarContainer}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {item.receiverName}
            </Text>
            <View style={[styles.badgeRow, styles.pendingBadge]}>
              <View style={[styles.statusDot, { backgroundColor: '#F97316' }]} />
              <Text
                style={[styles.statusLabel, { color: theme.isDark ? '#FB923C' : '#EA580C' }]}
                numberOfLines={1}
              >
                Pending reply
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.actionContainer}>
          {isBusy ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <TouchableOpacity
              style={styles.rejectBtn}
              onPress={() => handleReject(item.id, item.receiverId)}
              activeOpacity={0.8}
            >
              <Ionicons name="close" size={13} color="#DC2626" />
              <Text style={styles.rejectBtnText}>Cancel</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Ambient Watercolor Background matching Chats & Profile */}
      <AtmosphericBackground />

      {/* Modern Transparent Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleContainer}>
            <View style={styles.headerTitleRow}>
              <Text style={styles.headerTitle}>People</Text>
            </View>
            {/* Organic Curved Gradient Accent Underline */}
            <Svg width={60} height={8} viewBox="0 0 60 8" style={styles.headerTitleUnderline}>
              <Defs>
                <SvgLinearGradient id="peopleAccentStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#06B6D4" />
                  <Stop offset="50%" stopColor="#3B82F6" />
                  <Stop offset="100%" stopColor="#8B5CF6" />
                </SvgLinearGradient>
              </Defs>
              <Path
                d="M 2,4 C 14,1 26,7 40,4 C 48,2 53,3 58,4"
                stroke="url(#peopleAccentStrokeGrad)"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
              />
            </Svg>
          </View>

          <View style={styles.headerActions}>
            {pendingCount > 0 && (
              <View
                style={[
                  styles.requestsBadgePill,
                  {
                    backgroundColor: theme.isDark ? 'rgba(249, 115, 22, 0.2)' : '#FFF7ED',
                    borderColor: theme.isDark ? 'rgba(249, 115, 22, 0.4)' : '#FED7AA',
                  },
                ]}
              >
                <Ionicons name="notifications" size={13} color="#F97316" />
                <Text style={[styles.requestsBadgeText, { color: '#EA580C' }]}>{pendingCount}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.headerIconButton}
              onPress={() => router.push('/(main)/scan-qr' as any)}
              accessibilityRole="button"
              accessibilityLabel="Scan QR Code"
              activeOpacity={0.75}
            >
              <Ionicons
                name="scan-outline"
                size={20}
                color={theme.isDark ? '#F8FAFC' : '#1E293B'}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Bar */}
        <View style={[styles.searchContainer, isSearchFocused && styles.searchContainerFocused]}>
          <Ionicons
            name="search-outline"
            size={18}
            color={isSearchFocused ? theme.colors.primary : theme.colors.textSecondary}
          />
          <TextInput
            style={styles.searchInput}
            placeholder={
              activeTab === 'all'
                ? 'Search by name or number...'
                : activeTab === 'incoming'
                  ? 'Search incoming requests...'
                  : 'Search sent requests...'
            }
            placeholderTextColor={theme.colors.placeholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearSearchBtn}>
              <Ionicons name="close-circle" size={18} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Tab Pills (Explore | Requests | Sent) */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => setActiveTab('all')}
            activeOpacity={0.8}
          >
            {activeTab === 'all' ? (
              <LinearGradient
                colors={['#1D75FD', '#7A22FD']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.tabButtonInnerActive}
              >
                <Text style={styles.tabTextActive}>Explore</Text>
                <View style={[styles.tabCountBadge, styles.tabCountBadgeActive]}>
                  <Text style={styles.tabCountTextActive}>
                    {filteredDiscoverUsers.length}
                  </Text>
                </View>
              </LinearGradient>
            ) : (
              <View style={styles.tabButtonInner}>
                <Text style={styles.tabText}>Explore</Text>
                <View style={styles.tabCountBadge}>
                  <Text style={styles.tabCountText}>
                    {filteredDiscoverUsers.length}
                  </Text>
                </View>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => setActiveTab('incoming')}
            activeOpacity={0.8}
          >
            {activeTab === 'incoming' ? (
              <LinearGradient
                colors={['#6366F1', '#8B5CF6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.tabButtonInnerActivePurple}
              >
                <Text style={styles.tabTextActive}>Requests</Text>
                {incomingRequests.length > 0 && (
                  <View style={[styles.tabCountBadge, styles.tabCountBadgeActive]}>
                    <Text style={styles.tabCountTextActive}>
                      {incomingRequests.length}
                    </Text>
                  </View>
                )}
              </LinearGradient>
            ) : (
              <View style={styles.tabButtonInner}>
                <Text style={styles.tabText}>Requests</Text>
                {incomingRequests.length > 0 && (
                  <View
                    style={[
                      styles.tabCountBadge,
                      {
                        backgroundColor: theme.isDark
                          ? 'rgba(99, 102, 241, 0.2)'
                          : '#EEF2FF',
                      },
                    ]}
                  >
                    <Text style={[styles.tabCountText, { color: '#6366F1' }]}>
                      {incomingRequests.length}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => setActiveTab('outgoing')}
            activeOpacity={0.8}
          >
            {activeTab === 'outgoing' ? (
              <LinearGradient
                colors={['#F97316', '#EA580C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.tabButtonInnerActiveOrange}
              >
                <Text style={styles.tabTextActive}>Pending</Text>
                {outgoingRequests.length > 0 && (
                  <View style={[styles.tabCountBadge, styles.tabCountBadgeActive]}>
                    <Text style={styles.tabCountTextActive}>
                      {outgoingRequests.length}
                    </Text>
                  </View>
                )}
              </LinearGradient>
            ) : (
              <View style={styles.tabButtonInner}>
                <Text style={styles.tabText}>Pending</Text>
                {outgoingRequests.length > 0 && (
                  <View
                    style={[
                      styles.tabCountBadge,
                      {
                        backgroundColor: theme.isDark
                          ? 'rgba(249, 115, 22, 0.2)'
                          : '#FFF7ED',
                      },
                    ]}
                  >
                    <Text style={[styles.tabCountText, { color: '#EA580C' }]}>
                      {outgoingRequests.length}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Content Area */}
      <View style={styles.container}>
        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
        ) : activeTab === 'all' ? (
          <FlatList
            data={filteredDiscoverUsers}
            keyExtractor={(item) => item.number}
            renderItem={renderDiscoverItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 140 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="people-outline" size={38} color="#1D68FD" />
                </View>
                <Text style={styles.emptyTitle}>
                  {searchQuery ? 'No matching people found' : 'No new people to discover'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery
                    ? `No one found matching "${searchQuery}"`
                    : 'All your connections are in Chats! New users will appear here.'}
                </Text>
              </View>
            }
          />
        ) : activeTab === 'incoming' ? (
          <FlatList
            data={filteredIncoming}
            keyExtractor={(item) => item.id}
            renderItem={renderIncomingItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 140 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View
                  style={[
                    styles.emptyIconCircle,
                    {
                      backgroundColor: theme.isDark
                        ? 'rgba(99, 102, 241, 0.15)'
                        : '#EEF2FF',
                    },
                  ]}
                >
                  <Ionicons name="mail-unread-outline" size={38} color="#6366F1" />
                </View>
                <Text style={styles.emptyTitle}>
                  {searchQuery ? 'No matching requests' : 'No connection requests'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery
                    ? `No requests matching "${searchQuery}"`
                    : 'When someone invites you to connect, their request appears here.'}
                </Text>
              </View>
            }
          />
        ) : (
          <FlatList
            data={filteredOutgoing}
            keyExtractor={(item) => item.id}
            renderItem={renderOutgoingItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 140 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View
                  style={[
                    styles.emptyIconCircle,
                    {
                      backgroundColor: theme.isDark
                        ? 'rgba(249, 115, 22, 0.15)'
                        : '#FFF7ED',
                    },
                  ]}
                >
                  <Ionicons name="time-outline" size={38} color="#F97316" />
                </View>
                <Text style={styles.emptyTitle}>
                  {searchQuery ? 'No matching pending requests' : 'No pending requests'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery
                    ? `No pending requests matching "${searchQuery}"`
                    : 'Requests you send will stay pending here until they are accepted.'}
                </Text>
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  ListRenderItem,
  Platform,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import { AtmosphericBackground, ChatSkeletonList, ErrorView } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/services/api/apiError';
import { connectionApi } from '@/services/connection/connectionApi';
import { websocketService } from '@/services/websocket/websocketService';
import { useTheme, useThemedStyles } from '@/theme';
import { ConnectionDto, DiscoverUserDto } from '@/types/connection';
import { DiscoverRow, IncomingRow, OutgoingRow } from './PeopleRows';
import { createStyles } from './PeopleScreen.styles';

type PeopleTab = 'all' | 'incoming' | 'outgoing';

interface PeopleScreenProps {
  onOpenChat?: (userId: string) => void;
  /**
   * Whether this screen is currently visible. When embedded as a hidden tab it must not refetch
   * on every navigation focus (e.g. each time the user comes back from a chat). Defaults to true
   * for the standalone route.
   */
  isActive?: boolean;
  /** Receives the number of incoming requests whenever it changes (People tab badge). */
  onRequestCountChange?: (count: number) => void;
}

interface PeopleData {
  discover: DiscoverUserDto[];
  discoverHasMore?: boolean;
  incoming: ConnectionDto[];
  outgoing: ConnectionDto[];
}

/**
 * Last loaded lists, kept for the session so opening People again (the tab, or the standalone
 * Discover route) paints instantly instead of showing a spinner. Scoped to the signed-in user.
 */
let peopleSnapshot: { owner: string; data: PeopleData } | null = null;

/** Focus-triggered refreshes are skipped if the lists were loaded this recently. */
const FOCUS_REFRESH_MIN_INTERVAL_MS = 10_000;
/** Bursts of connection events (both users are notified, plus local echoes) cause one reload. */
const EVENT_RELOAD_DEBOUNCE_MS = 300;
/** Server search runs once typing pauses this long (no request per keystroke). */
const SEARCH_DEBOUNCE_MS = 350;
/**
 * Waits before retrying a request that failed for a passing reason (timeout, no network, server
 * busy). One failed request used to show "Couldn't load people" straight away, most often right
 * after the app started or the phone woke, while its network was still coming up.
 */
const RETRY_DELAYS_MS = [800, 2000];

/** Failures worth retrying: no answer, a timeout, a garbled reply or a busy/failing server. */
const isTransient = (err: unknown) => {
  if (!ApiError.isApiError(err)) return true;
  const status = err.statusCode ?? 0;
  return status === 0 || status === 408 || status === 429 || status >= 500 || err.code === 'INVALID_RESPONSE';
};

async function withRetry<T>(request: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (err) {
      if (attempt >= RETRY_DELAYS_MS.length || !isTransient(err)) throw err;
      // A timeout already waited the full request time: one more try, not two.
      if (ApiError.isApiError(err) && err.statusCode === 408 && attempt >= 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }
}

const last10 = (value?: string | null) => (value || '').replace(/\D/g, '').slice(-10);
const samePhone = (a?: string | null, b?: string | null) => {
  const x = last10(a);
  return x.length > 0 && x === last10(b);
};

/** Discover never lists friends or blocked users (the server already excludes them). */
const visibleDiscover = (users: DiscoverUserDto[]) =>
  users.filter((u) => u && u.connectionStatus !== 'ACCEPTED' && u.connectionStatus !== 'BLOCKED');

const matches = (query: string, ...fields: (string | null | undefined)[]) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const qDigits = q.replace(/\D/g, '');
  return fields.some((f) => {
    if (!f) return false;
    if (f.toLowerCase().includes(q)) return true;
    return qDigits.length >= 3 && f.replace(/\D/g, '').includes(qDigits);
  });
};

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { message?: string })?.message;
  return message && !/^Request failed with status/.test(message) ? message : fallback;
};

export const PeopleScreen: React.FC<PeopleScreenProps> = ({ isActive = true, onRequestCountChange }) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { user: currentUser } = useAuth();
  const me = currentUser?.mobileNumber || currentUser?.id || '';

  const initial = peopleSnapshot && peopleSnapshot.owner === me ? peopleSnapshot.data : null;

  const [activeTab, setActiveTab] = useState<PeopleTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const [discoverUsers, setDiscoverUsers] = useState<DiscoverUserDto[]>(initial?.discover ?? []);
  /**
   * Discover is paged and searched on the server. serverQuery trails the search box by
   * SEARCH_DEBOUNCE_MS; until then the loaded rows are filtered locally for instant feedback.
   */
  const [serverQuery, setServerQuery] = useState('');
  const [discoverHasMore, setDiscoverHasMore] = useState(Boolean(initial?.discoverHasMore));
  const [loadingMore, setLoadingMore] = useState(false);
  const serverQueryRef = useRef('');
  const discoverPageRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const [incomingRequests, setIncomingRequests] = useState<ConnectionDto[]>(initial?.incoming ?? []);
  const [outgoingRequests, setOutgoingRequests] = useState<ConnectionDto[]>(initial?.outgoing ?? []);

  const [hasLoaded, setHasLoaded] = useState(Boolean(initial));
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  /** A load is running: after a failure, a loader shows instead of the error while it retries. */
  const [isLoading, setIsLoading] = useState(false);
  /** Keys (phone number or connection id) of rows whose action is in progress. */
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  const mountedRef = useRef(true);
  const isActiveRef = useRef(isActive);
  // Latest values for stable handlers (rollback snapshots, id lookups, busy checks), so they are
  // not re-created on every change and the memoised rows do not re-render.
  const meRef = useRef(me);
  const busyRef = useRef(busy);
  const incomingRef = useRef(incomingRequests);
  const outgoingRef = useRef(outgoingRequests);
  const discoverRef = useRef(discoverUsers);
  useEffect(() => {
    meRef.current = me;
    busyRef.current = busy;
    incomingRef.current = incomingRequests;
    outgoingRef.current = outgoingRequests;
    discoverRef.current = discoverUsers;
  }, [me, busy, incomingRequests, outgoingRequests, discoverUsers]);

  // Keep the session snapshot current so the next visit paints instantly.
  useEffect(() => {
    if (!hasLoaded || !me) return;
    peopleSnapshot = {
      owner: me,
      data: {
        // Only the unsearched list is worth showing instantly next time.
        discover: serverQuery ? peopleSnapshot?.data.discover ?? [] : discoverUsers,
        discoverHasMore: serverQuery ? peopleSnapshot?.data.discoverHasMore ?? false : discoverHasMore,
        incoming: incomingRequests,
        outgoing: outgoingRequests,
      },
    };
  }, [hasLoaded, me, discoverUsers, discoverHasMore, serverQuery, incomingRequests, outgoingRequests]);

  /* Loading */

  const inFlightRef = useRef<Promise<void> | null>(null);
  const rerunRef = useRef(false);
  const lastLoadedAtRef = useRef(0);
  /**
   * Bumped by every local action. A load that started before an action finished must not paint its
   * (older) lists over the optimistic change: it is discarded and loaded again.
   */
  const mutationSeqRef = useRef(0);

  const loadOnce = useCallback(async () => {
    const seq = mutationSeqRef.current;
    // Discover already excludes friends and blocked users on the server, and the request count is
    // just the number of incoming requests, so three requests are enough (previously five).
    const query = serverQueryRef.current;
    const [discoverRes, incomingRes, outgoingRes] = await Promise.allSettled([
      withRetry(() => connectionApi.getDiscoverPage({ page: 0, query })),
      withRetry(() => connectionApi.getIncomingRequests()),
      withRetry(() => connectionApi.getOutgoingRequests()),
    ]);
    if (!mountedRef.current) return;
    if (seq !== mutationSeqRef.current) {
      rerunRef.current = true; // an action happened meanwhile: load again for the latest state
      return;
    }

    // Apply each part that loaded; keep the last known list for a part that failed instead of
    // replacing it with an empty one.
    let failed = false;
    if (query !== serverQueryRef.current) {
      rerunRef.current = true; // the search changed meanwhile: load the new one
      return;
    }
    if (discoverRes.status === 'fulfilled') {
      setDiscoverUsers(visibleDiscover(discoverRes.value.content));
      setDiscoverHasMore(discoverRes.value.hasMore);
      discoverPageRef.current = 0;
    } else failed = true;
    if (incomingRes.status === 'fulfilled' && Array.isArray(incomingRes.value)) {
      setIncomingRequests(incomingRes.value.filter(Boolean));
    } else failed = true;
    if (outgoingRes.status === 'fulfilled' && Array.isArray(outgoingRes.value)) {
      setOutgoingRequests(outgoingRes.value.filter(Boolean));
    } else failed = true;

    setLoadFailed(failed);
    if (!failed) lastLoadedAtRef.current = Date.now();
    setHasLoaded(true);
  }, []);

  /** One load at a time; a trigger during a load schedules exactly one more load afterwards. */
  const loadData = useCallback((): Promise<void> => {
    if (inFlightRef.current) {
      rerunRef.current = true;
      return inFlightRef.current;
    }
    setIsLoading(true);
    const run = (async () => {
      do {
        rerunRef.current = false;
        try {
          await loadOnce();
        } catch {
          if (mountedRef.current) setLoadFailed(true);
        }
      } while (rerunRef.current && mountedRef.current);
    })().finally(() => {
      inFlightRef.current = null;
      if (mountedRef.current) {
        setRefreshing(false);
        setIsLoading(false);
      }
    });
    inFlightRef.current = run;
    return run;
  }, [loadOnce]);

  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleReload = useCallback(() => {
    if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    reloadTimerRef.current = setTimeout(() => {
      reloadTimerRef.current = null;
      if (mountedRef.current) loadData();
    }, EVENT_RELOAD_DEBOUNCE_MS);
  }, [loadData]);

  // Reload whenever the tab becomes visible.
  useEffect(() => {
    const becameActive = isActive && !isActiveRef.current;
    isActiveRef.current = isActive;
    if (becameActive) loadData();
  }, [isActive, loadData]);

  // Search on the server once typing pauses; the list is replaced by the matching page.
  useEffect(() => {
    const next = searchQuery.trim();
    if (next === serverQueryRef.current) return;
    const timer = setTimeout(() => {
      serverQueryRef.current = next;
      setServerQuery(next);
      loadData();
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery, loadData]);

  /** Next page of Discover when the list is scrolled near its end. */
  const loadMoreDiscover = useCallback(async () => {
    if (!discoverHasMore || loadingMoreRef.current || inFlightRef.current) return;
    const query = serverQueryRef.current;
    const seq = mutationSeqRef.current;
    const page = discoverPageRef.current + 1;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const res = await connectionApi.getDiscoverPage({ page, query });
      if (!mountedRef.current || query !== serverQueryRef.current || seq !== mutationSeqRef.current) return;
      discoverPageRef.current = page;
      setDiscoverHasMore(res.hasMore);
      setDiscoverUsers((prev) => {
        const known = new Set(prev.map((u) => last10(u.number)));
        const added = visibleDiscover(res.content).filter((u) => !known.has(last10(u.number)));
        return added.length ? [...prev, ...added] : prev;
      });
    } catch {
      // Scrolling again retries.
    } finally {
      loadingMoreRef.current = false;
      if (mountedRef.current) setLoadingMore(false);
    }
  }, [discoverHasMore]);

  // Navigation focus (e.g. back from a chat or the QR scanner) while visible: refresh, throttled.
  useFocusEffect(
    useCallback(() => {
      if (isActiveRef.current && Date.now() - lastLoadedAtRef.current >= FOCUS_REFRESH_MIN_INTERVAL_MS) {
        loadData();
      }
    }, [loadData])
  );

  /** Connections this device declined or cancelled itself: their REJECTED echo is not news. */
  const locallyClosedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    loadData();

    const unsubscribe = websocketService.subscribeToConnections((event) => {
      if (event.local) return; // our own action: lists were already updated optimistically

      // Only the requester is told about a decline, and not when they cancelled it themselves.
      // (The server notifies both users of every REJECTED change.)
      if (
        event.status === 'REJECTED' &&
        event.id &&
        !locallyClosedIdsRef.current.has(event.id) &&
        samePhone(event.senderId, meRef.current)
      ) {
        const name = event.receiverName || 'The user';
        Alert.alert('Request declined', `${name} declined your connection request.`);
      }

      // While hidden, skip: the tab reloads when it becomes visible.
      if (isActiveRef.current) scheduleReload();
      else lastLoadedAtRef.current = 0;
    });

    return () => {
      mountedRef.current = false;
      unsubscribe();
      if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    };
  }, [loadData, scheduleReload]);

  // After a failed load, try again by itself once the app is back in front or reconnected.
  const loadFailedRef = useRef(loadFailed);
  useEffect(() => {
    loadFailedRef.current = loadFailed;
  }, [loadFailed]);
  useEffect(() => {
    const retryIfFailed = () => {
      if (loadFailedRef.current && isActiveRef.current && mountedRef.current) loadData();
    };
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') retryIfFailed();
    });
    const unsubConnection = websocketService.onConnectionChange((connected) => {
      if (connected) retryIfFailed();
    });
    return () => {
      appSub.remove();
      unsubConnection();
    };
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  /* Actions (optimistic, with rollback) */

  const setRowBusy = useCallback((key: string, value: boolean) => {
    setBusy((prev) => {
      if (value) return { ...prev, [key]: true };
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleConnect = useCallback(
    async (target: DiscoverUserDto) => {
      const key = target.number;
      if (busyRef.current[key]) return;
      setRowBusy(key, true);
      mutationSeqRef.current += 1;
      setDiscoverUsers((prev) =>
        prev.map((u) => (u.number === key ? { ...u, connectionStatus: 'PENDING_SENT' } : u))
      );

      try {
        const connection = await connectionApi.sendRequest(key);
        mutationSeqRef.current += 1;
        if (connection?.status === 'ACCEPTED') {
          // They had already asked us: the request became a friendship straight away.
          setDiscoverUsers((prev) => prev.filter((u) => u.number !== key));
          setIncomingRequests((prev) => prev.filter((r) => !samePhone(r.senderId, key)));
          websocketService.emitConnectionChange(connection); // refreshes the Chats list
        } else {
          setDiscoverUsers((prev) =>
            prev.map((u) =>
              u.number === key
                ? { ...u, connectionStatus: 'PENDING_SENT', connectionId: connection?.id ?? u.connectionId }
                : u
            )
          );
          if (connection?.id) {
            const sent: ConnectionDto = {
              ...connection,
              receiverName: connection.receiverName || target.name,
              receiverProfileImage: connection.receiverProfileImage ?? target.profileImage ?? null,
            };
            setOutgoingRequests((prev) => [sent, ...prev.filter((r) => r.id !== sent.id)]);
          }
        }
      } catch (err) {
        mutationSeqRef.current += 1;
        setDiscoverUsers((prev) =>
          prev.map((u) => (u.number === key ? { ...u, connectionStatus: 'NONE' } : u))
        );
        Alert.alert('Request not sent', errorMessage(err, 'Could not send the request. Please try again.'));
      } finally {
        setRowBusy(key, false);
      }
    },
    [setRowBusy]
  );

  const handleAccept = useCallback(
    async (connectionId: string | null | undefined, senderNumber: string) => {
      if (!connectionId || busyRef.current[connectionId]) return;
      setRowBusy(connectionId, true);
      mutationSeqRef.current += 1;
      const prevIncoming = incomingRef.current;
      const prevDiscover = discoverRef.current;
      setIncomingRequests((prev) => prev.filter((r) => r.id !== connectionId));
      setDiscoverUsers((prev) => prev.filter((u) => !samePhone(u.number, senderNumber)));

      try {
        const connection = await connectionApi.acceptRequest(connectionId);
        websocketService.emitConnectionChange(
          connection?.id ? connection : { id: connectionId, senderId: senderNumber, status: 'ACCEPTED' }
        );
      } catch (err) {
        mutationSeqRef.current += 1;
        setIncomingRequests(prevIncoming);
        setDiscoverUsers(prevDiscover);
        Alert.alert('Could not accept', errorMessage(err, 'Please check your connection and try again.'));
        loadData();
      } finally {
        setRowBusy(connectionId, false);
      }
    },
    [loadData, setRowBusy]
  );

  /** Decline an incoming request or cancel an outgoing one (same server call). */
  const closeRequest = useCallback(
    async (connectionId: string | null | undefined, otherNumber: string, failTitle: string) => {
      const id =
        connectionId ||
        outgoingRef.current.find((r) => samePhone(r.receiverId, otherNumber))?.id ||
        incomingRef.current.find((r) => samePhone(r.senderId, otherNumber))?.id;
      if (!id) {
        loadData(); // unknown request id: resync instead of doing nothing
        return;
      }
      if (busyRef.current[id]) return;
      setRowBusy(id, true);
      mutationSeqRef.current += 1;
      locallyClosedIdsRef.current.add(id);
      const prevIncoming = incomingRef.current;
      const prevOutgoing = outgoingRef.current;
      const prevDiscover = discoverRef.current;
      setIncomingRequests((prev) => prev.filter((r) => r.id !== id));
      setOutgoingRequests((prev) => prev.filter((r) => r.id !== id));
      setDiscoverUsers((prev) =>
        prev.map((u) =>
          samePhone(u.number, otherNumber) ? { ...u, connectionStatus: 'NONE', connectionId: null } : u
        )
      );

      try {
        await connectionApi.rejectRequest(id);
      } catch (err) {
        mutationSeqRef.current += 1;
        locallyClosedIdsRef.current.delete(id);
        setIncomingRequests(prevIncoming);
        setOutgoingRequests(prevOutgoing);
        setDiscoverUsers(prevDiscover);
        Alert.alert(failTitle, errorMessage(err, 'Please check your connection and try again.'));
        // The other person may have acted first (accepted, cancelled): show the real state.
        loadData();
      } finally {
        setRowBusy(id, false);
      }
    },
    [loadData, setRowBusy]
  );

  const handleDecline = useCallback(
    (connectionId: string | null | undefined, senderNumber: string) =>
      closeRequest(connectionId, senderNumber, 'Could not decline'),
    [closeRequest]
  );

  const handleCancel = useCallback(
    (connectionId: string | null | undefined, receiverNumber: string) =>
      closeRequest(connectionId, receiverNumber, 'Could not cancel'),
    [closeRequest]
  );

  // In Explore, "Pending" looks like a status, so cancelling from there asks first.
  const handleCancelFromExplore = useCallback(
    (item: DiscoverUserDto) => {
      Alert.alert('Cancel request?', `Withdraw your connection request to ${item.name || item.number}?`, [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: () => void handleCancel(item.connectionId, item.number),
        },
      ]);
    },
    [handleCancel]
  );

  /* Derived lists and totals */

  const filteredDiscover = useMemo(
    () => discoverUsers.filter((u) => matches(searchQuery, u.name, u.number)),
    [discoverUsers, searchQuery]
  );
  const filteredIncoming = useMemo(
    () => incomingRequests.filter((r) => matches(searchQuery, r.senderName, r.senderId)),
    [incomingRequests, searchQuery]
  );
  const filteredOutgoing = useMemo(
    () => outgoingRequests.filter((r) => matches(searchQuery, r.receiverName, r.receiverId)),
    [outgoingRequests, searchQuery]
  );

  // Section totals: the size of each section, independent of the search box.
  const totals = {
    all: discoverUsers.length,
    incoming: incomingRequests.length,
    outgoing: outgoingRequests.length,
  };

  // Report the Requests total for the People tab badge (only once real data is loaded).
  useEffect(() => {
    if (hasLoaded) onRequestCountChange?.(totals.incoming);
  }, [hasLoaded, totals.incoming, onRequestCountChange]);

  /* Rendering */

  const renderDiscover = useCallback<ListRenderItem<DiscoverUserDto>>(
    ({ item }) => (
      <DiscoverRow
        item={item}
        busy={Boolean(busy[item.number] || (item.connectionId && busy[item.connectionId]))}
        onConnect={handleConnect}
        onCancel={handleCancelFromExplore}
        onAccept={handleAccept}
        onDecline={handleDecline}
      />
    ),
    [busy, handleConnect, handleCancelFromExplore, handleAccept, handleDecline]
  );

  const renderIncoming = useCallback<ListRenderItem<ConnectionDto>>(
    ({ item }) => (
      <IncomingRow
        item={item}
        busy={Boolean(busy[item.id])}
        onAccept={handleAccept}
        onDecline={handleDecline}
      />
    ),
    [busy, handleAccept, handleDecline]
  );

  const renderOutgoing = useCallback<ListRenderItem<ConnectionDto>>(
    ({ item }) => <OutgoingRow item={item} busy={Boolean(busy[item.id])} onCancel={handleCancel} />,
    [busy, handleCancel]
  );

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={theme.colors.primary}
      colors={[theme.colors.primary]}
    />
  );

  const listProps = {
    contentContainerStyle: [styles.listContent, { paddingBottom: insets.bottom + 140 }],
    showsVerticalScrollIndicator: false,
    keyboardShouldPersistTaps: 'handled' as const,
    keyboardDismissMode: 'on-drag' as const,
    refreshControl,
    initialNumToRender: 10,
    maxToRenderPerBatch: 8,
    windowSize: 7,
    removeClippedSubviews: Platform.OS === 'android',
  };

  const renderEmpty = (icon: keyof typeof Ionicons.glyphMap, color: string, tint: string, title: string, subtitle: string) => (
    <View style={styles.emptyContainer}>
      <View style={[styles.emptyIconCircle, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={38} color={color} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySubtitle}>{subtitle}</Text>
    </View>
  );

  const q = searchQuery.trim();
  const hasAnyData = totals.all + totals.incoming + totals.outgoing > 0;

  const renderTab = (
    tab: PeopleTab,
    label: string,
    gradient: readonly [string, string],
    activeStyle: object,
    inactiveCountColor: string,
    inactiveCountBg: string
  ) => {
    const isOn = activeTab === tab;
    const count = totals[tab];
    // Explore loads one page at a time: say "30+" rather than a total that isn't one.
    const more = tab === 'all' && discoverHasMore;
    const countLabel = count > 99 ? '99+' : `${count}${more ? '+' : ''}`;
    return (
      <TouchableOpacity
        style={styles.tabButton}
        onPress={() => setActiveTab(tab)}
        activeOpacity={0.8}
        accessibilityRole="tab"
        accessibilityState={{ selected: isOn }}
        accessibilityLabel={count > 0 ? `${label}, ${count}` : label}
      >
        {isOn ? (
          <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={activeStyle}>
            <Text style={styles.tabTextActive}>{label}</Text>
            {count > 0 && (
              <View style={[styles.tabCountBadge, styles.tabCountBadgeActive]}>
                <Text style={styles.tabCountTextActive}>{countLabel}</Text>
              </View>
            )}
          </LinearGradient>
        ) : (
          <View style={styles.tabButtonInner}>
            <Text style={styles.tabText}>{label}</Text>
            {count > 0 && (
              <View style={[styles.tabCountBadge, { backgroundColor: inactiveCountBg }]}>
                <Text style={[styles.tabCountText, { color: inactiveCountColor }]}>
                  {countLabel}
                </Text>
              </View>
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <AtmosphericBackground />

      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleContainer}>
            <View style={styles.headerTitleRow}>
              <Text style={styles.headerTitle}>People</Text>
            </View>
            <Svg width={60} height={8} viewBox="0 0 60 8" style={styles.headerTitleUnderline}>
              <Defs>
                <SvgLinearGradient id="peopleAccentStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#22B8C9" />
                  <Stop offset="50%" stopColor="#6B7AF5" />
                  <Stop offset="100%" stopColor="#9B7CF3" />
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
            {totals.incoming > 0 && (
              <TouchableOpacity
                style={[
                  styles.requestsBadgePill,
                  {
                    backgroundColor: theme.isDark ? 'rgba(249, 115, 22, 0.2)' : '#FFF7ED',
                    borderColor: theme.isDark ? 'rgba(249, 115, 22, 0.4)' : '#FED7AA',
                  },
                ]}
                onPress={() => setActiveTab('incoming')}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`${totals.incoming} connection requests`}
              >
                <Ionicons name="notifications" size={13} color="#F97316" />
                <Text style={[styles.requestsBadgeText, { color: '#EA580C' }]}>{totals.incoming}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.headerIconButton}
              onPress={() => router.push('/(main)/scan-qr' as any)}
              accessibilityRole="button"
              accessibilityLabel="Scan QR Code"
              activeOpacity={0.75}
            >
              <Ionicons name="scan-outline" size={20} color={theme.isDark ? '#F5F6FC' : '#2A2F4F'} />
            </TouchableOpacity>
          </View>
        </View>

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
                  ? 'Search requests...'
                  : 'Search pending requests...'
            }
            placeholderTextColor={theme.colors.placeholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={styles.clearSearchBtn}
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={18} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.tabsContainer}>
          {renderTab(
            'all',
            'Explore',
            ['#5465F0', '#8B6CF0'],
            styles.tabButtonInnerActive,
            theme.isDark ? '#93C5FD' : '#4352D8',
            theme.isDark ? 'rgba(84, 101, 240, 0.2)' : '#EEF0FE'
          )}
          {renderTab(
            'incoming',
            'Requests',
            ['#6A66EE', '#9B7CF3'],
            styles.tabButtonInnerActivePurple,
            '#6A66EE',
            theme.isDark ? 'rgba(106, 102, 238, 0.2)' : '#EEF0FE'
          )}
          {renderTab(
            'outgoing',
            'Pending',
            ['#F97316', '#EA580C'],
            styles.tabButtonInnerActiveOrange,
            '#EA580C',
            theme.isDark ? 'rgba(249, 115, 22, 0.2)' : '#FFF7ED'
          )}
        </View>
      </View>

      {loadFailed && hasAnyData && (
        <TouchableOpacity style={styles.errorBanner} onPress={onRefresh} activeOpacity={0.8}>
          <Ionicons name="cloud-offline-outline" size={16} color={theme.isDark ? '#FCA5A5' : '#B91C1C'} />
          <Text style={styles.errorBannerText} numberOfLines={1}>
            {"Couldn't refresh. Showing the last loaded list."}
          </Text>
          <Text style={styles.errorBannerAction}>Retry</Text>
        </TouchableOpacity>
      )}

      <View style={styles.container}>
        {!hasLoaded || (loadFailed && !hasAnyData && isLoading) ? (
          <ChatSkeletonList count={7} />
        ) : loadFailed && !hasAnyData ? (
          <ErrorView
            title="Couldn't load people"
            message="Please check your connection and try again."
            onRetry={onRefresh}
            retryText="Try Again"
          />
        ) : activeTab === 'all' ? (
          <FlatList
            key="all"
            data={filteredDiscover}
            keyExtractor={(item) => item.number}
            renderItem={renderDiscover}
            {...listProps}
            onEndReached={loadMoreDiscover}
            onEndReachedThreshold={0.6}
            ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.loadMoreSpinner} color={theme.colors.primary} /> : undefined}
            ListEmptyComponent={renderEmpty(
              'people-outline',
              '#5465F0',
              theme.isDark ? '#171B2E' : '#ECEFFD',
              q ? 'No matching people' : 'No new people to discover',
              q ? `No one found matching "${q}"` : 'Everyone you know is already in Chats. New people will appear here.'
            )}
          />
        ) : activeTab === 'incoming' ? (
          <FlatList
            key="incoming"
            data={filteredIncoming}
            keyExtractor={(item) => item.id}
            renderItem={renderIncoming}
            {...listProps}
            ListEmptyComponent={renderEmpty(
              'mail-unread-outline',
              '#6A66EE',
              theme.isDark ? 'rgba(106, 102, 238, 0.15)' : '#EEF0FE',
              q ? 'No matching requests' : 'No connection requests',
              q ? `No requests matching "${q}"` : 'When someone wants to connect with you, their request appears here.'
            )}
          />
        ) : (
          <FlatList
            key="outgoing"
            data={filteredOutgoing}
            keyExtractor={(item) => item.id}
            renderItem={renderOutgoing}
            {...listProps}
            ListEmptyComponent={renderEmpty(
              'time-outline',
              '#F97316',
              theme.isDark ? 'rgba(249, 115, 22, 0.15)' : '#FFF7ED',
              q ? 'No matching pending requests' : 'No pending requests',
              q
                ? `No pending requests matching "${q}"`
                : 'Requests you send stay here until they are accepted.'
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
};

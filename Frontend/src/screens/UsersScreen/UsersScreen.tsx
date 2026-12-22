import React, { useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import {
  ConversationItem,
  ConversationSearchBar,
  EmptyChatsState,
  EmptyOnlineState,
} from '@/components/chat';
import { AtmosphericBackground, ChatSkeletonList, ErrorView, FilterChip } from '@/components/common';
import { MeetSafeActiveBanner } from '@/components/meetsafe';
import { useAuth } from '@/hooks/useAuth';
import { useChat } from '@/hooks/useChat';
import { useTheme, useThemedStyles } from '@/theme';
import { User } from '@/types/chat';
import { createStyles } from './UsersScreen.styles';

export interface UsersScreenProps {
  isActive?: boolean;
  onNavigateToPeople?: () => void;
  onUnreadCountChange?: (count: number) => void;
}

export const UsersScreen: React.FC<UsersScreenProps> = ({
  isActive = true,
  onNavigateToPeople,
  onUnreadCountChange,
}) => {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { user: currentUser } = useAuth();
  const {
    users,
    filteredUsers,
    loading,
    refreshing,
    error,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    unreadCountTotal,
    onlineCountTotal,
    refreshUsers,
    refreshUsersSilently,
  } = useChat();

  // Notify parent of unread counts
  React.useEffect(() => {
    onUnreadCountChange?.(unreadCountTotal);
  }, [unreadCountTotal, onUnreadCountChange]);

  // When the tab becomes active again (e.g. switched from People to Chats), refresh conversations
  // in the background. Skipped on first mount: useChat already loads on mount, and the previous
  // version fetched twice and flashed the pull-to-refresh spinner on every tab switch.
  const wasActiveRef = React.useRef(isActive);
  React.useEffect(() => {
    const becameActive = isActive && !wasActiveRef.current;
    wasActiveRef.current = isActive;
    if (becameActive) {
      refreshUsersSilently();
    }
  }, [isActive, refreshUsersSilently]);

  React.useEffect(() => {
    const phone = currentUser?.mobileNumber || currentUser?.id;
    if (phone) {
      import('@/services/notification/notifeeService').then(async ({ requestNotificationPermission }) => {
        // Notification permission first, then (once per install) the background-restriction
        // prompt that lets incoming calls ring while the app is closed.
        if (await requestNotificationPermission()) {
          const { promptForReliableCallsOnce } = await import('@/services/call/callReliability');
          promptForReliableCallsOnce();
        }
      });
      import('@/services/notification/notificationService').then(({ notificationService }) => {
        notificationService.registerForPushNotificationsAsync(phone);
      });
    }
  }, [currentUser]);

  const handleUserPress = React.useCallback(
    (user: User) => {
      if (user.isGroup && user.groupId) {
        router.push({
          pathname: '/(main)/groups/[groupId]' as any,
          params: { groupId: user.groupId },
        });
      } else {
        router.push({
          pathname: '/(main)/chat/[userId]',
          params: { userId: user.id },
        });
      }
    },
    [router]
  );

  const renderConversation = React.useCallback(
    ({ item }: { item: User }) => (
      <ConversationItem user={item} onPress={handleUserPress} filterMode={activeFilter} />
    ),
    [handleUserPress, activeFilter]
  );

  const keyExtractor = React.useCallback((item: User) => item.id, []);

  const handleProfilePress = () => {
    router.push('/(main)/profile');
  };

  // Shared by the list and the empty state, so a failed or stale load can always be retried.
  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={refreshUsers}
      tintColor={theme.colors.primary}
      colors={[theme.colors.primary]}
    />
  );

  const hasConversations = users.length > 0;
  const isSearching = searchQuery.trim().length > 0;
  const isSearchEmpty = isSearching && filteredUsers.length === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Diffuse Watercolor Ambient Background */}
      <AtmosphericBackground />

      {/* Global Active Safety Session Banner */}
      <MeetSafeActiveBanner />

      {/* Seamless Modern Header */}
      <View style={styles.header}>
        {/* Header Top Row: Title + Underline Accent on left, Settings button on right */}
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleContainer}>
            <View style={styles.headerTitleRow}>
              <Text style={styles.headerLargeTitle}>Chats</Text>
            </View>
            {/* Organic Curved Gradient Accent Underline */}
            <Svg width={60} height={8} viewBox="0 0 60 8" style={styles.headerTitleUnderline}>
              <Defs>
                <SvgLinearGradient id="accentStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#22B8C9" />
                  <Stop offset="50%" stopColor="#6B7AF5" />
                  <Stop offset="100%" stopColor="#9B7CF3" />
                </SvgLinearGradient>
              </Defs>
              <Path
                d="M 2,4 C 14,1 26,7 40,4 C 48,2 53,3 58,4"
                stroke="url(#accentStrokeGrad)"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
              />
            </Svg>
          </View>
        </View>

        {/* Full-width Search Bar with Focus Glow */}
        <View style={styles.searchContainer}>
          <ConversationSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search chats or messages..."
          />
        </View>

        {/* Filter Chips (All | Unread | Online) with Distinct Themed UI */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
          keyboardShouldPersistTaps="handled"
        >
          <FilterChip
            label="All"
            isActive={activeFilter === 'all'}
            onPress={() => setActiveFilter('all')}
          />
          <FilterChip
            label="Online"
            count={onlineCountTotal}
            showCount={onlineCountTotal > 0}
            isActive={activeFilter === 'online'}
            onPress={() => setActiveFilter('online')}
            showDot={true}
          />
        </ScrollView>

        {/* Live Search Feedback Bar */}
        {isSearching && (
          <View style={styles.searchFeedbackRow}>
            <Text style={styles.searchFeedbackText}>
              {filteredUsers.length === 1
                ? '1 conversation found'
                : `${filteredUsers.length} conversations found`}
            </Text>
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.searchFeedbackClear}>Clear</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Main Content Area */}
      {loading ? (
        <ChatSkeletonList count={7} />
      ) : error ? (
        <ErrorView
          title="Couldn't Load Chats"
          message={error}
          onRetry={refreshUsers}
          retryText="Try Again"
        />
      ) : isSearchEmpty ? (
        /* Empty Search State */
        <View style={styles.emptySearchContainer}>
          <View style={styles.emptySearchIconCircle}>
            <Ionicons
              name="search-outline"
              size={32}
              color={theme.colors.primary}
            />
          </View>
          <Text style={styles.emptySearchTitle}>No conversations found</Text>
          <Text style={styles.emptySearchSubtitle}>
            {`No contacts or chats match "${searchQuery.trim()}"`}
          </Text>
          <View style={styles.emptySearchActionsRow}>
            <TouchableOpacity
              style={styles.clearSearchBtn}
              onPress={() => setSearchQuery('')}
              activeOpacity={0.75}
            >
              <Text style={styles.clearSearchBtnText}>Clear Search</Text>
            </TouchableOpacity>
            {onNavigateToPeople && (
              <TouchableOpacity
                style={styles.searchPeopleBtn}
                onPress={onNavigateToPeople}
                activeOpacity={0.8}
              >
                <Ionicons name="people" size={15} color="#FFFFFF" />
                <Text style={styles.searchPeopleBtnText}>Find in People</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : !hasConversations ? (
        /* Initial Empty State: Distinct dedicated UI for All vs Online */
        activeFilter === 'online' ? (
          <View style={styles.emptyStateContainer}>
            <EmptyOnlineState
              onFindFriends={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
              onViewAll={() => setActiveFilter('all')}
            />
          </View>
        ) : (
          <EmptyChatsState
            onDiscoverPress={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
            refreshControl={refreshControl}
          />
        )
      ) : filteredUsers.length === 0 && !isSearching ? (
        /* Filtered Empty State: Dedicated UI when zero online contacts exist */
        activeFilter === 'online' ? (
          <View style={styles.emptyStateContainer}>
            <EmptyOnlineState
              onFindFriends={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
              onViewAll={() => setActiveFilter('all')}
            />
          </View>
        ) : (
          <EmptyChatsState
            onDiscoverPress={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
            refreshControl={refreshControl}
          />
        )
      ) : (
        /* Polished Conversation List */
        <View style={styles.contentArea}>
          <FlatList
            data={filteredUsers}
            keyExtractor={keyExtractor}
            renderItem={renderConversation}
            contentContainerStyle={styles.listContent}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={7}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={refreshControl}
          />
        </View>
      )}
    </SafeAreaView>
  );
};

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
  EmptyUnreadState,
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
  } = useChat();

  // Notify parent of unread counts
  React.useEffect(() => {
    onUnreadCountChange?.(unreadCountTotal);
  }, [unreadCountTotal, onUnreadCountChange]);

  // When tab becomes active (e.g. switched from People to Chats), refresh conversations
  React.useEffect(() => {
    if (isActive) {
      refreshUsers();
    }
  }, [isActive, refreshUsers]);

  React.useEffect(() => {
    const phone = currentUser?.mobileNumber || currentUser?.id;
    if (phone) {
      import('@/services/notification/notifeeService').then(({ requestNotificationPermission }) => {
        requestNotificationPermission();
      });
      import('@/services/notification/notificationService').then(({ notificationService }) => {
        notificationService.registerForPushNotificationsAsync(phone);
      });
    }
  }, [currentUser]);

  const handleUserPress = (user: User) => {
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
  };

  const handleProfilePress = () => {
    router.push('/(main)/profile');
  };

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
              {hasConversations && (
                <View style={styles.headerCountBadge}>
                  <Text style={styles.headerCountText}>{users.length}</Text>
                </View>
              )}
            </View>
            {/* Organic Curved Gradient Accent Underline */}
            <Svg width={60} height={8} viewBox="0 0 60 8" style={styles.headerTitleUnderline}>
              <Defs>
                <SvgLinearGradient id="accentStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#06B6D4" />
                  <Stop offset="50%" stopColor="#3B82F6" />
                  <Stop offset="100%" stopColor="#8B5CF6" />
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

          {/* Top-Right Settings Card */}
          <TouchableOpacity
            style={styles.headerSettingsButton}
            onPress={handleProfilePress}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Ionicons
              name="settings-sharp"
              size={20}
              color={theme.isDark ? '#F8FAFC' : '#1E293B'}
            />
          </TouchableOpacity>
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
            label="Unread"
            count={unreadCountTotal}
            showCount={unreadCountTotal > 0}
            isActive={activeFilter === 'unread'}
            onPress={() => setActiveFilter('unread')}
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
        /* Initial Empty State: Distinct dedicated UI for All vs Unread vs Online */
        activeFilter === 'unread' ? (
          <View style={styles.emptyStateContainer}>
            <EmptyUnreadState
              onStartChat={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
              onViewAll={() => setActiveFilter('all')}
            />
          </View>
        ) : activeFilter === 'online' ? (
          <View style={styles.emptyStateContainer}>
            <EmptyOnlineState
              onFindFriends={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
              onViewAll={() => setActiveFilter('all')}
            />
          </View>
        ) : (
          <EmptyChatsState
            onDiscoverPress={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
          />
        )
      ) : filteredUsers.length === 0 && !isSearching ? (
        /* Filtered Empty State: Dedicated UI when zero unread or zero online contacts exist */
        activeFilter === 'unread' ? (
          <View style={styles.emptyStateContainer}>
            <EmptyUnreadState
              onStartChat={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
              onViewAll={() => setActiveFilter('all')}
            />
          </View>
        ) : activeFilter === 'online' ? (
          <View style={styles.emptyStateContainer}>
            <EmptyOnlineState
              onFindFriends={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
              onViewAll={() => setActiveFilter('all')}
            />
          </View>
        ) : (
          <EmptyChatsState
            onDiscoverPress={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
          />
        )
      ) : (
        /* Polished Conversation List */
        <View style={styles.contentArea}>
          <FlatList
            data={filteredUsers}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <ConversationItem
                user={item}
                onPress={handleUserPress}
                filterMode={activeFilter}
              />
            )}
            contentContainerStyle={styles.listContent}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={true}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refreshUsers}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
          />
        </View>
      )}
    </SafeAreaView>
  );
};

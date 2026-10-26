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
import {
  ConversationItem,
  ConversationSearchBar,
  EmptyChatsState,
} from '@/components/chat';
import { ChatSkeletonList, ErrorView, FilterChip } from '@/components/common';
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
      {/* Global Active Safety Session Banner */}
      <MeetSafeActiveBanner />

      {/* Modern Header */}
      <View style={styles.header}>
        {/* Header Top Row: Title + Total Chats on left, Settings gear on right */}
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerLargeTitle}>Chats</Text>
            {hasConversations && (
              <View style={styles.headerCountBadge}>
                <Text style={styles.headerCountText}>{users.length}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Full-width Search Bar with Focus Glow */}
        <ConversationSearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          onClear={() => setSearchQuery('')}
          placeholder="Search chats or messages..."
        />

        {/* Filter Chips (All | Unread | Online) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
          keyboardShouldPersistTaps="handled"
        >
          <FilterChip
            label="All"
            count={users.length}
            isActive={activeFilter === 'all'}
            onPress={() => setActiveFilter('all')}
          />
          <FilterChip
            label="Unread"
            count={unreadCountTotal}
            isActive={activeFilter === 'unread'}
            onPress={() => setActiveFilter('unread')}
          />
          <FilterChip
            label="Online"
            count={onlineCountTotal}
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
        /* Premium Empty State */
        <EmptyChatsState
          onDiscoverPress={onNavigateToPeople || (() => router.push('/(main)/discover' as any))}
        />
      ) : (
        /* Polished Conversation List */
        <View style={styles.contentArea}>
          <FlatList
            data={filteredUsers}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <ConversationItem user={item} onPress={handleUserPress} />
            )}
            contentContainerStyle={styles.listContent}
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

import React from 'react';
import {
  FlatList,
  RefreshControl,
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
import { AtmosphericBackground, ChatSkeletonList, ErrorView } from '@/components/common';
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
    unreadCountTotal,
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

  const lastIndex = filteredUsers.length - 1;
  const renderConversation = React.useCallback(
    ({ item, index }: { item: User; index: number }) => (
      <ConversationItem
        user={item}
        onPress={handleUserPress}
        isFirst={index === 0}
        isLast={index === lastIndex}
      />
    ),
    [handleUserPress, lastIndex]
  );

  const keyExtractor = React.useCallback((item: User) => item.id, []);

  const handleFindPeople = React.useCallback(() => {
    if (onNavigateToPeople) onNavigateToPeople();
    else router.push('/(main)/discover' as any);
  }, [onNavigateToPeople, router]);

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
        {/* Header: title (with unread count) on the left, start-a-chat button on the right */}
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerLargeTitle}>Chats</Text>
            {unreadCountTotal > 0 && (
              <View style={styles.headerCountBadge}>
                <Text style={styles.headerCountText}>
                  {unreadCountTotal > 99 ? '99+' : unreadCountTotal} unread
                </Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            style={styles.headerSettingsButton}
            onPress={handleFindPeople}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Start a new chat"
          >
            <Ionicons name="create-outline" size={20} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Full-width Search Bar with Focus Glow */}
        <View style={styles.searchContainer}>
          <ConversationSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search by name..."
          />
        </View>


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
            {`No chats with a name matching "${searchQuery.trim()}"`}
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
                onPress={handleFindPeople}
                activeOpacity={0.8}
              >
                <Ionicons name="people" size={15} color="#FFFFFF" />
                <Text style={styles.searchPeopleBtnText}>Find in People</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : !hasConversations ? (
        <EmptyChatsState
          onDiscoverPress={handleFindPeople}
          onScanQrPress={() => router.push('/(main)/scan-qr' as any)}
          refreshControl={refreshControl}
        />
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

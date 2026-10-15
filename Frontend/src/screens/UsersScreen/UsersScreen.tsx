import React, { useMemo } from 'react';
import {
  FlatList,
  Image,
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
import { ChatSkeletonList, ErrorView } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { useChat } from '@/hooks/useChat';
import { useTheme, useThemedStyles } from '@/theme';
import { User } from '@/types/chat';
import { createStyles } from './UsersScreen.styles';

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

export const UsersScreen: React.FC = () => {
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
    refreshUsers,
  } = useChat();

  React.useEffect(() => {
    const phone = currentUser?.mobileNumber || currentUser?.id;
    if (phone) {
      import('@/services/notification/notificationService').then(({ notificationService }) => {
        notificationService.registerForPushNotificationsAsync(phone);
      });
    }
  }, [currentUser]);

  const currentUserImageUri = useMemo(() => {
    if (!currentUser) return null;
    if (currentUser.profileImage) {
      return currentUser.profileImage.startsWith('data:')
        ? currentUser.profileImage
        : `data:image/jpeg;base64,${currentUser.profileImage}`;
    }
    if (currentUser.avatar) {
      return currentUser.avatar;
    }
    return null;
  }, [currentUser]);

  const currentUserInitials = useMemo(
    () => getInitials(currentUser?.name),
    [currentUser?.name]
  );

  const handleUserPress = (user: User) => {
    router.push({
      pathname: '/(main)/chat/[userId]',
      params: { userId: user.id },
    });
  };

  const handleNewChatPress = () => {
    router.push('/(main)/new-chat');
  };

  const handleProfilePress = () => {
    router.push('/(main)/profile');
  };

  const hasConversations = users.length > 0;
  const isSearchEmpty = hasConversations && filteredUsers.length === 0 && searchQuery.trim().length > 0;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* 2. Redesigned Chat Header */}
      <View style={styles.header}>
        {/* Top Bar: User Profile Avatar, Name, Online Indicator, and Action Buttons */}
        <View style={styles.headerTopBar}>
          <TouchableOpacity
            style={styles.headerUserProfile}
            onPress={handleProfilePress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="View profile"
          >
            <View style={styles.headerAvatarContainer}>
              {currentUserImageUri ? (
                <Image
                  source={{ uri: currentUserImageUri }}
                  style={styles.headerAvatarImage}
                />
              ) : (
                <View style={styles.headerAvatarPlaceholder}>
                  <Text style={styles.headerAvatarInitials}>
                    {currentUserInitials}
                  </Text>
                </View>
              )}
              {/* Online Indicator Dot on Avatar */}
              <View style={styles.headerOnlineDot} />
            </View>

            <View style={styles.headerUserTextCol}>
              <View style={styles.headerGreetingRow}>
                <Text style={styles.headerGreeting}>Hey,</Text>
                <View style={styles.headerOnlinePill}>
                  <View style={styles.headerOnlinePillDot} />
                  <Text style={styles.headerOnlinePillText}>Online</Text>
                </View>
              </View>
              <Text style={styles.headerUserName} numberOfLines={1}>
                {currentUser?.name || 'You'}
              </Text>
            </View>
          </TouchableOpacity>

          {/* Right Status Pill to balance top bar */}
          <View style={styles.headerStatusBadge}>
            <Ionicons name="chatbubbles" size={13} color="#2675E8" />
            <Text style={styles.headerStatusText}>
              {hasConversations ? `${users.length} Active` : 'All Chats'}
            </Text>
          </View>
        </View>

        {/* Screen Title: "Chats" with Count Badge */}
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerLargeTitle}>Chats</Text>
          {hasConversations && (
            <View style={styles.headerCountBadge}>
              <Text style={styles.headerCountText}>{users.length}</Text>
            </View>
          )}
        </View>

        {/* 3. Search Bar */}
        <ConversationSearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search conversations"
        />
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
      ) : !hasConversations ? (
        /* 4. Premium Empty State (Centered when no conversations) */
        <EmptyChatsState onStartNewChat={handleNewChatPress} />
      ) : isSearchEmpty ? (
        /* Empty Search State */
        <View style={styles.emptySearchContainer}>
          <View style={styles.emptySearchIconCircle}>
            <Ionicons
              name="search-outline"
              size={30}
              color={theme.isDark ? '#94A3B8' : '#78869A'}
            />
          </View>
          <Text style={styles.emptySearchTitle}>No conversations found</Text>
          <Text style={styles.emptySearchSubtitle}>
            {`No contacts match "${searchQuery}"`}
          </Text>
          <TouchableOpacity
            style={styles.clearSearchBtn}
            onPress={() => setSearchQuery('')}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <Text style={styles.clearSearchBtnText}>Clear Search</Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* 5. Polished Conversation List */
        <View style={styles.contentArea}>
          <FlatList
            data={filteredUsers}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <ConversationItem user={item} onPress={handleUserPress} />
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refreshUsers}
                tintColor="#2675E8"
                colors={['#2675E8']}
              />
            }
          />

          {/* 6. Floating Action Button (Only shown when conversations exist) */}
          <TouchableOpacity
            style={styles.fab}
            onPress={handleNewChatPress}
            activeOpacity={0.85}
            accessibilityLabel="Start New Chat"
            accessibilityRole="button"
          >
            <Ionicons name="chatbubble-ellipses" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
};

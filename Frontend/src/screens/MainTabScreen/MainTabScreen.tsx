import React, { useCallback, useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BottomNavBar, MainTabType } from '@/components/common/BottomNavBar/BottomNavBar';
import { PeopleScreen } from '@/screens/PeopleScreen';
import { ProfileScreen } from '@/screens/ProfileScreen/ProfileScreen';
import { UsersScreen } from '@/screens/UsersScreen/UsersScreen';
import { connectionApi } from '@/services/connection/connectionApi';
import { websocketService } from '@/services/websocket/websocketService';
import { useTheme } from '@/theme';

/** Delay before the hidden People/Profile tabs mount in the background. */
const DEFERRED_TAB_MOUNT_MS = 2500;

export const MainTabScreen: React.FC = () => {
  const router = useRouter();
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState<MainTabType>('chats');
  const [pendingRequestCount, setPendingRequestCount] = useState<number>(0);
  const [unreadChatsCount, setUnreadChatsCount] = useState<number>(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  // Hidden tabs are mounted lazily: on first visit, or in the background once the chat list has
  // had a head start. Mounting them at launch made People's requests (including the expensive
  // Discover list) compete with loading the chats. Once mounted, a tab stays mounted.
  const [deferredTabsReady, setDeferredTabsReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDeferredTabsReady(true), DEFERRED_TAB_MOUNT_MS);
    return () => clearTimeout(timer);
  }, []);
  const [visitedTabs, setVisitedTabs] = useState<Record<string, boolean>>({ chats: true });
  const handleTabChange = useCallback((tab: MainTabType) => {
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
    setActiveTab(tab);
  }, []);
  const mountedTabs = {
    people: deferredTabsReady || !!visitedTabs.people || activeTab === 'people',
    profile: deferredTabsReady || !!visitedTabs.profile || activeTab === 'profile',
  };

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Badge on the People tab. Once People is mounted it reports its live Requests total
  // (onRequestCountChange), so badge and list always agree. Until then (People mounts lazily) the
  // count comes from the server, refreshed when another user's request change is pushed.
  const peopleMounted = mountedTabs.people;
  useEffect(() => {
    if (peopleMounted) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const fetchCount = () => {
      connectionApi
        .getRequestCount()
        .then((count) => {
          if (!cancelled) setPendingRequestCount(count);
        })
        .catch(() => {});
    };
    fetchCount();
    const unsub = websocketService.subscribeToConnections((event) => {
      if (event.local) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(fetchCount, 300); // one request per burst of events
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      unsub();
    };
  }, [peopleMounted]);

  const handleOpenChat = useCallback(
    (userId: string) => {
      setActiveTab('chats');
      router.push({
        pathname: '/(main)/chat/[userId]' as any,
        params: { userId },
      });
    },
    [router]
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* 1. Chats Tab (All Accepted Friends & Conversations) */}
      <View
        style={[
          styles.tabContent,
          { display: activeTab === 'chats' ? 'flex' : 'none' },
        ]}
      >
        <UsersScreen
          isActive={activeTab === 'chats'}
          onNavigateToPeople={() => handleTabChange('people')}
          onUnreadCountChange={setUnreadChatsCount}
        />
      </View>

      {/* 2. People Tab (Top: Pending Requests, Below: All Users) */}
      <View
        style={[
          styles.tabContent,
          { display: activeTab === 'people' ? 'flex' : 'none' },
        ]}
      >
        {mountedTabs.people && (
          <PeopleScreen
            onOpenChat={handleOpenChat}
            isActive={activeTab === 'people'}
            onRequestCountChange={setPendingRequestCount}
          />
        )}
      </View>

      {/* 3. Profile Tab (New-Gen Profile Screen) */}
      <View
        style={[
          styles.tabContent,
          { display: activeTab === 'profile' ? 'flex' : 'none' },
        ]}
      >
        {mountedTabs.profile && <ProfileScreen isTab={true} />}
      </View>

      {/* Bottom 3-Section Navigation Bar: [Chats] [People] [Profile] (Hidden when keyboard is active) */}
      {!isKeyboardVisible && (
        <BottomNavBar
          activeTab={activeTab}
          onTabChange={handleTabChange}
          pendingRequestCount={pendingRequestCount}
          unreadChatsCount={unreadChatsCount}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabContent: {
    flex: 1,
  },
});

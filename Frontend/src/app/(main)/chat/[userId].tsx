import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ChatScreen } from '@/screens';
import { toChatRouteId } from '@/utils/chatIds';

export default function MainChatRoute() {
  const { userId } = useLocalSearchParams<{ userId: string }>();

  // If '+' was converted to space by router parameter decoding, restore '+'
  const cleanUserId = toChatRouteId(userId);

  // Keyed by user so switching conversations always starts from that conversation's cached state.
  return <ChatScreen key={cleanUserId} userId={cleanUserId} />;
}

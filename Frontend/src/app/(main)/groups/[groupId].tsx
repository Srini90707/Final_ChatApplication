import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { GroupChatScreen } from '@/screens';

export default function GroupChatRoute() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  // Keyed by group so switching groups always starts from that group's cached state.
  return <GroupChatScreen key={groupId || ''} groupId={groupId || ''} />;
}

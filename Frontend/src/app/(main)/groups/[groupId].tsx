import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { GroupChatScreen } from '@/screens';

export default function GroupChatRoute() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return <GroupChatScreen groupId={groupId || ''} />;
}

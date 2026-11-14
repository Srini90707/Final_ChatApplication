import React from 'react';
import { useRouter } from 'expo-router';
import { PeopleScreen } from '@/screens/PeopleScreen';

export default function DiscoverRoute() {
  const router = useRouter();
  return (
    <PeopleScreen
      onOpenChat={(userId) => {
        router.push({
          pathname: '/(main)/chat/[userId]',
          params: { userId },
        });
      }}
    />
  );
}

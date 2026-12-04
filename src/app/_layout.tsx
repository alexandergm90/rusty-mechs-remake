import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useGameCenter } from '@/services/gameCenter';

export default function RootLayout() {
  useGameCenter();
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#14171c' } }} />
    </>
  );
}

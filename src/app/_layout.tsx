import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { useGameCenter } from '@/services/gameCenter';
import { ProfileProvider, useProfile } from '@/state/ProfileProvider';

const BG = '#14171c';

function Screens() {
  const { ready } = useProfile();
  // Hold on a blank workshop for the few ms the save takes, so the garage never flashes the default machine.
  if (!ready) return <View style={{ flex: 1, backgroundColor: BG }} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: BG } }} />;
}

export default function RootLayout() {
  useGameCenter();
  return (
    <ProfileProvider>
      <StatusBar style="light" />
      <Screens />
    </ProfileProvider>
  );
}

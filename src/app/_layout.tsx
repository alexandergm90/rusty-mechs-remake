import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { loadSprites } from '@/render/spriteStore';
import { useGameCenter } from '@/services/gameCenter';
import { LeagueProvider, useLeague } from '@/state/LeagueProvider';
import { ProfileProvider, useProfile } from '@/state/ProfileProvider';

const BG = '#14171c';

function Screens({ spritesReady }: { spritesReady: boolean }) {
  const { ready } = useProfile();
  const { ready: leagueReady } = useLeague();
  // Hold on a blank workshop while the saves and part art load, so the garage never flashes the wrong machine.
  if (!ready || !leagueReady || !spritesReady) return <View style={{ flex: 1, backgroundColor: BG }} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: BG } }} />;
}

export default function RootLayout() {
  useGameCenter();
  const [spritesReady, setSpritesReady] = useState(false);
  useEffect(() => {
    loadSprites().finally(() => setSpritesReady(true));
  }, []);
  return (
    <ProfileProvider>
      <LeagueProvider>
        <StatusBar style="light" />
        <Screens spritesReady={spritesReady} />
      </LeagueProvider>
    </ProfileProvider>
  );
}

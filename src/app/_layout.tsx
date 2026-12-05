import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { loadSprites } from '@/render/spriteStore';
import { useGameCenter } from '@/services/gameCenter';
import { initSound } from '@/services/sound';
import { LeagueProvider, useLeague } from '@/state/LeagueProvider';
import { ProfileProvider, useProfile } from '@/state/ProfileProvider';
import { SettingsProvider, useSettings } from '@/state/SettingsProvider';
import { ShopProvider, useShop } from '@/state/ShopProvider';

const BG = '#14171c';

function Screens({ spritesReady }: { spritesReady: boolean }) {
  const { ready } = useProfile();
  const { ready: leagueReady } = useLeague();
  const { ready: settingsReady, reduceMotion } = useSettings();
  const { ready: shopReady } = useShop();
  // Hold on a blank workshop while the saves and part art load, so the garage never flashes the wrong machine.
  if (!ready || !leagueReady || !settingsReady || !shopReady || !spritesReady) return <View style={{ flex: 1, backgroundColor: BG }} />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: BG }, animation: reduceMotion ? 'fade' : 'default' }} />
  );
}

export default function RootLayout() {
  useGameCenter();
  const [spritesReady, setSpritesReady] = useState(false);
  useEffect(() => {
    initSound();
    loadSprites().finally(() => setSpritesReady(true));
  }, []);
  return (
    <SettingsProvider>
      <ProfileProvider>
        <ShopProvider>
          <LeagueProvider>
            <StatusBar style="light" />
            <Screens spritesReady={spritesReady} />
          </LeagueProvider>
        </ShopProvider>
      </ProfileProvider>
    </SettingsProvider>
  );
}

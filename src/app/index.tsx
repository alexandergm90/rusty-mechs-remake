import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PRESETS } from '@/game/presets';
import { UI } from '@/render/palette';
import { gameCenter } from '@/services/gameCenter';
import { MechPreview } from '@/ui/MechPreview';

async function openLeague() {
  const result = await gameCenter?.open().catch(() => 'unavailable' as const);
  if (result === 'dashboard' || result === 'signIn') return;
  if (result === 'requested') {
    Alert.alert('Connecting to Game Center', 'The sign-in sheet will appear in a moment.');
    return;
  }
  Alert.alert(
    'Game Center unavailable',
    'Check your connection and sign in to Game Center in Settings. You can keep building and fighting offline.',
  );
}

/** Temporary home: the player's machine, a rival picker and the arena. The garage is milestone 3. */
export default function Home() {
  const { width } = useWindowDimensions();
  const [rival, setRival] = useState(1);
  const player = PRESETS[0];
  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.title}>RUSTY MECHS</Text>
      <View style={styles.stage}>
        <MechPreview build={player.build} size={Math.min(width - 48, 300)} />
        <Text style={styles.name}>{player.name}</Text>
      </View>

      <Text style={styles.label}>Choose a rival</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rivals}>
        {PRESETS.slice(1).map((p, i) => (
          <Pressable
            key={p.name}
            accessibilityRole="button"
            accessibilityState={{ selected: rival === i + 1 }}
            onPress={() => setRival(i + 1)}
            style={[styles.chip, rival === i + 1 && styles.chipOn]}>
            <Text style={[styles.chipText, rival === i + 1 && styles.chipTextOn]}>{p.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        onPress={() => router.push(`/arena?left=0&right=${rival}`)}>
        <Text style={styles.buttonText}>Enter Arena</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={openLeague} style={styles.link}>
        <Text style={styles.linkText}>Weekly League</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 12, gap: 14, backgroundColor: UI.panelDark },
  title: { color: '#e8763a', fontSize: 40, fontWeight: '900', letterSpacing: 2, marginTop: 8 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  name: { color: UI.text, fontSize: 24, fontWeight: '800', marginTop: 4 },
  label: { color: UI.textDim, fontSize: 14, fontWeight: '700', alignSelf: 'flex-start' },
  rivals: { gap: 8 },
  chip: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  chipOn: { borderColor: UI.gold },
  chipText: { color: UI.textDim, fontSize: 16, fontWeight: '700' },
  chipTextOn: { color: UI.gold },
  button: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: UI.gold, borderRadius: 12, paddingVertical: 16, borderWidth: 3, borderColor: UI.goldDark },
  pressed: { opacity: 0.75 },
  buttonText: { color: '#1d1a14', fontSize: 24, fontWeight: '900' },
  link: { paddingVertical: 8 },
  linkText: { color: UI.text, fontSize: 16, fontWeight: '700', textDecorationLine: 'underline' },
});

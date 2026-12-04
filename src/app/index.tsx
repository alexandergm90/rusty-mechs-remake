import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { gameCenter } from '@/services/gameCenter';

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

/** Placeholder garage. The real one is described in docs/PLAN.md. */
export default function Garage() {
  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.title}>RUSTY MECHS</Text>
      <View style={styles.stage}>
        <Text style={styles.note}>Garage coming soon</Text>
      </View>
      <Pressable accessibilityRole="button" style={styles.button} onPress={openLeague}>
        <Text style={styles.buttonText}>Weekly League</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', padding: 24, gap: 24, backgroundColor: '#14171c' },
  title: { color: '#e8763a', fontSize: 40, fontWeight: '900', letterSpacing: 2 },
  stage: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  note: { color: '#8a9099', fontSize: 16 },
  button: { backgroundColor: '#f2b632', borderRadius: 12, paddingVertical: 16, paddingHorizontal: 32 },
  buttonText: { color: '#1d1a14', fontSize: 22, fontWeight: '800' },
});

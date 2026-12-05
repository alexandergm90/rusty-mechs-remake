import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { STANCES, RANGES } from '@/game/fightPlan';
import { STANCE_INFO, RANGE_INFO } from '@/game/planInfo';
import { CATALOG } from '@/game/parts';
import { PRESETS } from '@/game/presets';
import { UI } from '@/render/palette';
import { useProfile } from '@/state/ProfileProvider';
import { Header, clank, kit } from '@/ui/kit';
import { MechPreview } from '@/ui/MechPreview';

/** Pick an opponent. The Weekly League ladder replaces this in milestone 5. */
export default function Rivals() {
  const { profile } = useProfile();
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header title="Choose a rival" />
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.you}>
          <MechPreview build={profile.build} size={64} />
          <Text style={styles.youText}>{profile.name} is ready.</Text>
        </View>
        {PRESETS.map((rival, i) => {
          if (i === 0) return null;
          const b = rival.build;
          return (
            <Pressable
              key={rival.name}
              accessibilityRole="button"
              accessibilityLabel={`Fight ${rival.name}`}
              onPress={() => {
                clank();
                router.push(`/arena?right=${i}`);
              }}
              style={({ pressed }) => [styles.row, pressed && kit.pressed]}>
              <MechPreview build={b} size={84} />
              <View style={styles.info}>
                <Text style={styles.name}>{rival.name}</Text>
                <Text style={styles.parts} numberOfLines={2}>
                  {CATALOG.hull[b.hull].name} · {CATALOG.arms[b.arms].name} · {CATALOG.back[b.back].name}
                </Text>
                <Text style={styles.plan}>
                  {STANCE_INFO[STANCES[b.stance]].label}, {RANGE_INFO[RANGES[b.range] ?? 'close'].label.toLowerCase()} range
                </Text>
              </View>
              <Text style={styles.fight}>Fight ›</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  list: { padding: 16, gap: 10 },
  you: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  youText: { color: UI.textDim, fontSize: 15, fontWeight: '700' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12,
    backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge,
  },
  info: { flex: 1, gap: 2 },
  name: { color: UI.text, fontSize: 19, fontWeight: '900' },
  parts: { color: UI.textDim, fontSize: 13 },
  plan: { color: UI.text, fontSize: 13, fontWeight: '700' },
  fight: { color: UI.gold, fontSize: 16, fontWeight: '900' },
});

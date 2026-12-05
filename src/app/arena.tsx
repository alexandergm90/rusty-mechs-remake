import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PRESETS } from '@/game/presets';
import { useProfile } from '@/state/ProfileProvider';
import { UI } from '@/render/palette';
import { buildTimeline } from '@/render/timeline';
import { TICKS_PER_SECOND, simulate, type SideStats } from '@/sim/simulate';
import { ArenaView } from '@/ui/ArenaView';

const pick = (value: string | string[] | undefined, fallback: number) => {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 0 && n < PRESETS.length ? n : fallback;
};

/** Plain-language reasons from the sim's stats, most telling first. */
function explain(stats: SideStats): string[] {
  const secs = (ticks: number) => Math.round(ticks / TICKS_PER_SECOND);
  const lines: string[] = [];
  if (stats.overheats) lines.push(`Overheated ${stats.overheats}× (${secs(stats.ticksStalled)}s stalled)`);
  if (secs(stats.ticksVenting) >= 2) lines.push(`Spent ${secs(stats.ticksVenting)}s venting`);
  if (secs(stats.ticksOutOfRange) >= 4) lines.push(`Out of weapon range for ${secs(stats.ticksOutOfRange)}s`);
  if (stats.partsLost) lines.push(`Lost ${stats.partsLost} part${stats.partsLost > 1 ? 's' : ''}`);
  lines.push(`Dealt ${stats.damageDealt} · took ${stats.damageTaken}${stats.damageAbsorbed ? ` · blocked ${stats.damageAbsorbed}` : ''}`);
  return lines;
}

export default function Arena() {
  const params = useLocalSearchParams<{ left?: string; right?: string; seed?: string }>();
  const { profile } = useProfile();
  // `left` picks a preset for testing; by default the player's saved machine fights.
  const left = useMemo(
    () => (params.left === undefined ? profile : PRESETS[pick(params.left, 0)]),
    [params.left, profile],
  );
  const right = PRESETS[pick(params.right, 1)];
  const [seed, setSeed] = useState(() => Number(params.seed) || Math.floor(Math.random() * 2 ** 31));
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [playKey, setPlayKey] = useState(0);
  const [done, setDone] = useState(false);
  const insets = useSafeAreaInsets();

  const timeline = useMemo(() => {
    const result = simulate(left.build, right.build, seed, { record: true });
    return buildTimeline([left.build, right.build], result);
  }, [left, right, seed]);
  const info = useMemo(() => ({ names: [left.name, right.name] as const }), [left, right]);
  const { winner, stats } = timeline.result;

  const replay = () => {
    setDone(false);
    setPaused(false);
    setPlayKey((k) => k + 1);
  };
  const rematch = () => {
    setSeed(Math.floor(Math.random() * 2 ** 31));
    replay();
  };

  return (
    <View style={styles.screen}>
      <ArenaView timeline={timeline} info={info} paused={paused} speed={speed} playKey={playKey} onDone={() => setDone(true)} />

      <View style={[styles.controls, { bottom: insets.bottom + 12 }]}>
        <Control label="Back" onPress={() => router.back()} />
        <Control label={paused ? 'Play' : 'Pause'} onPress={() => setPaused((p) => !p)} />
        <Control label="Restart" onPress={replay} />
        <Control label={`${speed}×`} onPress={() => setSpeed((s) => (s === 1 ? 2 : 1))} accent />
      </View>

      {done && (
        <View style={styles.result}>
          <Text style={styles.resultTitle}>
            {winner === null ? 'Draw' : winner === 0 ? 'Victory' : 'Defeat'}
          </Text>
          <Text style={styles.resultSub}>{left.name} vs {right.name}</Text>
          {explain(stats[0]).map((line) => (
            <Text key={line} style={styles.resultLine}>{line}</Text>
          ))}
          <View style={styles.resultButtons}>
            <Control label="Replay" onPress={replay} />
            <Control label="Rematch" onPress={rematch} accent />
          </View>
          <View style={styles.resultButtons}>
            <Control label="Tune Fight Plan" onPress={() => router.push('/plan')} />
            <Control label="Garage" onPress={() => router.dismissTo('/')} />
          </View>
        </View>
      )}
    </View>
  );
}

function Control({ label, onPress, accent }: { label: string; onPress: () => void; accent?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.control, accent && styles.controlAccent, pressed && styles.pressed]}>
      <Text style={[styles.controlText, accent && styles.controlTextAccent]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  controls: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  control: {
    flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10,
    backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge,
  },
  controlAccent: { backgroundColor: UI.gold, borderColor: UI.goldDark },
  pressed: { opacity: 0.7 },
  controlText: { color: UI.text, fontSize: 16, fontWeight: '800' },
  controlTextAccent: { color: '#1d1a14' },
  result: {
    position: 'absolute', left: 24, right: 24, top: '30%', padding: 20, gap: 6, borderRadius: 14,
    backgroundColor: UI.panel, borderWidth: 3, borderColor: UI.gold,
  },
  resultTitle: { color: UI.gold, fontSize: 32, fontWeight: '900', textAlign: 'center' },
  resultSub: { color: UI.textDim, fontSize: 14, textAlign: 'center', marginBottom: 6 },
  resultLine: { color: UI.text, fontSize: 15 },
  resultButtons: { flexDirection: 'row', gap: 10, marginTop: 10 },
});

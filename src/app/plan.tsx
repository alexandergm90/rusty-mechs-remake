import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Build } from '@/game/buildCode';
import {
  LOW_HP_ACTIONS, LOW_HP_PERCENT, PRIORITIES, RANGES, STANCES, VENT_PERCENT, planOf, type AbilitySlot,
} from '@/game/fightPlan';
import { ARMS, BACKS, CORES } from '@/game/parts';
import { LOW_HP_INFO, RANGE_INFO, STANCE_INFO, VENT_INFO } from '@/game/planInfo';
import { reachLabel, summarize } from '@/game/stats';
import { UI } from '@/render/palette';
import { useProfile } from '@/state/ProfileProvider';
import { BigButton, Chip, Header, Section, kit, tick } from '@/ui/kit';

const SLOT_NAMES: Record<AbilitySlot, string> = { arms: 'Arms', back: 'Back', core: 'Core' };

function abilityName(build: Build, slot: AbilitySlot): string {
  const ability = slot === 'arms' ? ARMS[build.arms].ability : slot === 'back' ? BACKS[build.back].ability : CORES[build.core].ability;
  return ability ? ability.name : 'None fitted';
}

/** The Fight Plan editor. Every change saves immediately. */
export default function Plan() {
  const { profile, setBuild } = useProfile();
  const b = profile.build;
  const plan = planOf(b);
  const set = (patch: Partial<Build>) => setBuild((cur) => ({ ...cur, ...patch }));
  const s = summarize(b);
  const arms = ARMS[b.arms].ability;
  const reach = arms.kind === 'attack' ? reachLabel(arms.minRange, arms.maxRange) : '—';

  const move = (index: number, dir: -1 | 1) => {
    const order = [...plan.priority];
    const j = index + dir;
    if (j < 0 || j >= order.length) return;
    [order[index], order[j]] = [order[j], order[index]];
    const id = PRIORITIES.findIndex((p) => p.every((slot, k) => slot === order[k]));
    if (id >= 0) {
      tick();
      set({ priority: id });
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header title="Fight Plan" />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.intro}>
          Fights run themselves. This is how {profile.name} behaves in the arena.
        </Text>

        <Section title="Stance" note={STANCE_INFO[plan.stance].text}>
          <View style={kit.row}>
            {STANCES.map((st, i) => <Chip key={st} label={STANCE_INFO[st].label} on={b.stance === i} onPress={() => set({ stance: i })} />)}
          </View>
        </Section>

        <Section title="Preferred range" note={`${RANGE_INFO[plan.range].text} Your arms reach ${reach}; the machine never stands where none of its weapons can hit.`}>
          <View style={kit.row}>
            {RANGES.map((r, i) => <Chip key={r} label={RANGE_INFO[r].label} on={b.range === i} onPress={() => set({ range: i })} />)}
          </View>
        </Section>

        <Section
          title="Vent at"
          note={`${VENT_INFO} ${s.secondsToOverheat === null ? 'Your cooling keeps up with nonstop attacks.' : `Nonstop attacks overheat you in about ${s.secondsToOverheat}s.`}`}>
          <View style={kit.row}>
            {VENT_PERCENT.map((v, i) => <Chip key={v} small label={v === 100 ? 'Never' : `${v}%`} on={b.vent === i} onPress={() => set({ vent: i })} />)}
          </View>
        </Section>

        <Section title="Ability priority" note="Each moment, the first ready ability in this list is used.">
          {plan.priority.map((slot, i) => (
            <View key={slot} style={styles.priority}>
              <Text style={styles.priorityIndex}>{i + 1}</Text>
              <View style={styles.priorityText}>
                <Text style={styles.priorityName}>{abilityName(b, slot)}</Text>
                <Text style={styles.prioritySlot}>{SLOT_NAMES[slot]}</Text>
              </View>
              <Arrow label="▲" disabled={i === 0} onPress={() => move(i, -1)} />
              <Arrow label="▼" disabled={i === plan.priority.length - 1} onPress={() => move(i, 1)} />
            </View>
          ))}
        </Section>

        <Section title="When hull drops to" note="A one-time switch when the machine is badly hurt.">
          <View style={kit.row}>
            {LOW_HP_PERCENT.map((v, i) => <Chip key={v} small label={`${v}%`} on={b.lowHp === i} onPress={() => set({ lowHp: i })} />)}
          </View>
          <Text style={[kit.sectionTitle, styles.then]}>Then</Text>
          <Text style={kit.note}>{LOW_HP_INFO[plan.lowHpAction].text}</Text>
          <View style={kit.row}>
            {LOW_HP_ACTIONS.map((a, i) => <Chip key={a} small label={LOW_HP_INFO[a].label} on={b.lowHpAction === i} onPress={() => set({ lowHpAction: i })} />)}
          </View>
        </Section>
      </ScrollView>
      <BigButton label="Test in the Arena" onPress={() => router.push('/rivals')} style={styles.test} />
    </SafeAreaView>
  );
}

function Arrow({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label === '▲' ? 'Move up' : 'Move down'}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, disabled && styles.arrowOff, pressed && kit.pressed]}>
      <Text style={styles.arrowText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  body: { paddingHorizontal: 16, paddingBottom: 24 },
  intro: { color: UI.text, fontSize: 15, lineHeight: 21, marginBottom: 4 },
  priority: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10,
    backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge,
  },
  priorityIndex: { color: UI.gold, fontSize: 20, fontWeight: '900', width: 18, textAlign: 'center' },
  priorityText: { flex: 1 },
  priorityName: { color: UI.text, fontSize: 16, fontWeight: '800' },
  prioritySlot: { color: UI.textDim, fontSize: 12 },
  arrow: { width: 38, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2c3330' },
  arrowOff: { opacity: 0.3 },
  arrowText: { color: UI.gold, fontSize: 16, fontWeight: '900' },
  then: { marginTop: 6 },
  test: { marginHorizontal: 16, marginBottom: 6, alignSelf: 'auto' },
});

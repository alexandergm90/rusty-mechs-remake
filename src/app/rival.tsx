import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Build } from '@/game/buildCode';
import { planOf } from '@/game/fightPlan';
import { SLOT_LABELS } from '@/game/partInfo';
import { ARMS, BACKS, CATALOG, CORES, SLOTS } from '@/game/parts';
import { LOW_HP_INFO, RANGE_INFO, STANCE_INFO } from '@/game/planInfo';
import { readRival } from '@/game/rivals';
import { summarize } from '@/game/stats';
import { UI } from '@/render/palette';
import { useLeague } from '@/state/LeagueProvider';
import { useProfile } from '@/state/ProfileProvider';
import { BigButton, Header, Section } from '@/ui/kit';
import { MechPreview } from '@/ui/MechPreview';

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

function abilityName(b: Build, slot: 'arms' | 'back' | 'core') {
  const a = slot === 'arms' ? ARMS[b.arms].ability : slot === 'back' ? BACKS[b.back].ability : CORES[b.core].ability;
  return a?.name ?? 'nothing';
}

/** Inspect a leaderboard machine: its parts, Fight Plan and numbers against yours, then challenge it. */
export default function Rival() {
  const params = useLocalSearchParams<{ build?: string; name?: string; score?: string; rank?: string; board?: string; you?: string }>();
  const code = first(params.build).toLowerCase();
  const name = first(params.name) || 'Rival';
  const score = Number(first(params.score)) || 0;
  const you = first(params.you) === '1';
  const { profile } = useProfile();
  const { league } = useLeague();
  const rival = readRival(code);
  const beaten = league.challenges[code];

  if (!rival.ok) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <Header title={name} />
        <View style={styles.center}>
          <Text style={styles.title}>Can&apos;t open this machine</Text>
          <Text style={styles.note}>
            {rival.reason === 'update'
              ? 'It was built with parts or Fight Plan options from a newer version of Rusty Mechs. Update the app to inspect and challenge it.'
              : 'Its build code is damaged.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const b = rival.build;
  const plan = planOf(b);
  const theirs = summarize(b);
  const mine = summarize(profile.build);
  const board = first(params.board) === 'week' ? 'this week' : 'all time';

  const compare: { label: string; me: number; them: number; text: (v: number) => string; better: 'higher' | 'lower' }[] = [
    { label: 'Hull HP', me: mine.hullHp, them: theirs.hullHp, text: String, better: 'higher' },
    { label: 'Armor', me: mine.armor, them: theirs.armor, text: String, better: 'higher' },
    { label: 'DPS', me: mine.dps, them: theirs.dps, text: String, better: 'higher' },
    { label: 'Reach', me: mine.reach, them: theirs.reach, text: (v) => (v ? `${Math.round(v / 100) / 10}k` : '—'), better: 'higher' },
    { label: 'Speed', me: mine.speed, them: theirs.speed, text: String, better: 'higher' },
    {
      label: 'Overheats in', me: mine.secondsToOverheat ?? Infinity, them: theirs.secondsToOverheat ?? Infinity,
      text: (v) => (v === Infinity ? 'never' : `${v}s`), better: 'higher',
    },
  ];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header title={you ? 'Your machine' : 'Rival'} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.hero}>
          <MechPreview build={b} size={170} />
          <View style={styles.heroText}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.sub}>
              {params.rank ? `#${first(params.rank)} ${board}` : board} · {score} round{score === 1 ? '' : 's'}
            </Text>
            {!you && beaten !== undefined ? (
              <Text style={[styles.status, beaten ? styles.good : styles.dim]}>{beaten ? 'You beat this machine' : 'Not beaten yet'}</Text>
            ) : null}
            {you ? <Text style={styles.dim}>The machine that set your score.</Text> : null}
          </View>
        </View>

        <Section title="Parts">
          {SLOTS.map((slot) => (
            <View key={slot} style={styles.line}>
              <Text style={styles.label}>{SLOT_LABELS[slot]}</Text>
              <Text style={styles.value}>{CATALOG[slot][b[slot]].name}</Text>
            </View>
          ))}
        </Section>

        <Section title="Fight Plan">
          <View style={styles.line}><Text style={styles.label}>Stance</Text><Text style={styles.value}>{STANCE_INFO[plan.stance].label}</Text></View>
          <View style={styles.line}><Text style={styles.label}>Range</Text><Text style={styles.value}>{RANGE_INFO[plan.range].label}</Text></View>
          <View style={styles.line}>
            <Text style={styles.label}>Vents at</Text>
            <Text style={styles.value}>{plan.ventPercent === 100 ? 'Never' : `${plan.ventPercent}% heat`}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>Priority</Text>
            <Text style={[styles.value, styles.wrap]}>{plan.priority.map((s) => abilityName(b, s)).join(' › ')}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>Below {plan.lowHpPercent}% hull</Text>
            <Text style={styles.value}>{LOW_HP_INFO[plan.lowHpAction].label}</Text>
          </View>
        </Section>

        {!you ? (
          <Section title={`${profile.name} vs ${name}`}>
            {compare.map((c) => {
              const ahead = c.me === c.them ? 0 : (c.me > c.them) === (c.better === 'higher') ? 1 : -1;
              return (
                <View key={c.label} style={styles.line}>
                  <Text style={styles.label}>{c.label}</Text>
                  <Text style={[styles.value, ahead > 0 && styles.good, ahead < 0 && styles.bad]}>{c.text(c.me)}</Text>
                  <Text style={styles.vs}>vs</Text>
                  <Text style={[styles.value, styles.them]}>{c.text(c.them)}</Text>
                </View>
              );
            })}
          </Section>
        ) : null}

        <Text style={styles.note}>
          Your garage machine fights theirs. The same two machines always fight the same way, so change your parts or Fight Plan to change the
          result. Challenges never change leaderboard scores.
        </Text>
      </ScrollView>
      {!you ? (
        <BigButton
          label={beaten ? 'Rematch' : 'Challenge'}
          onPress={() => router.push({ pathname: '/arena', params: { rival: code, name } })}
          style={styles.challenge}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  body: { paddingHorizontal: 16, paddingBottom: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  title: { color: UI.text, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroText: { flex: 1, gap: 4 },
  name: { color: UI.text, fontSize: 26, fontWeight: '900' },
  sub: { color: UI.gold, fontSize: 15, fontWeight: '800' },
  status: { fontSize: 14, fontWeight: '900' },
  good: { color: '#7fe07a' },
  bad: { color: '#ff7a4a' },
  dim: { color: UI.textDim, fontSize: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flex: 1, color: UI.textDim, fontSize: 15 },
  value: { color: UI.text, fontSize: 15, fontWeight: '800', textAlign: 'right' },
  wrap: { flexShrink: 1 },
  vs: { color: UI.textDim, fontSize: 12, width: 18, textAlign: 'center' },
  them: { minWidth: 52 },
  note: { color: UI.textDim, fontSize: 13, lineHeight: 18, marginTop: 8 },
  challenge: { marginHorizontal: 16, marginBottom: 6, alignSelf: 'auto' },
});

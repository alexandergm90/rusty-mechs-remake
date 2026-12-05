import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { decodeBuild, encodeBuild } from '@/game/buildCode';
import { RANGES, STANCES } from '@/game/fightPlan';
import { opponent, weekEnd, weekOf, type Opponent } from '@/game/league';
import { weekBest } from '@/game/leagueSave';
import { CATALOG } from '@/game/parts';
import { RANGE_INFO, STANCE_INFO } from '@/game/planInfo';
import { UI } from '@/render/palette';
import { simulate } from '@/sim/simulate';
import { openBoards } from '@/services/gameCenter';
import { useLeague } from '@/state/LeagueProvider';
import { useProfile } from '@/state/ProfileProvider';
import { BigButton, Header, clank, kit, tick } from '@/ui/kit';
import { MechPreview } from '@/ui/MechPreview';

function resetsIn(ms: number): string {
  const h = Math.max(0, Math.floor(ms / 3_600_000));
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h >= 1 ? `${h}h` : 'under an hour';
}

/** The Weekly League: one gauntlet a week, the same for everyone. */
export default function League() {
  const { profile } = useProfile();
  const { league, startRun, recordRound, abandonRun } = useLeague();
  // The clock refreshes on focus and every minute, so the week rolls over on screen.
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      const id = setInterval(() => setNow(Date.now()), 60_000);
      return () => clearInterval(id);
    }, []),
  );
  const week = weekOf(now);
  const best = weekBest(league, week);
  const run = league.run && league.run.week === week ? league.run : null;
  const lastWeek = league.run && league.run.week !== week ? league.run : null;
  const active = run && !run.over ? run : null;
  const changed = active !== null && encodeBuild(profile.build) !== active.build;
  const next = active ? opponent(week, active.cleared + 1) : null;

  const start = () => {
    startRun(profile.build);
    router.push({ pathname: '/arena', params: { league: '1', round: '1' } });
  };

  const fight = () => {
    if (!active) return;
    router.push({ pathname: '/arena', params: { league: '1', round: String(active.cleared + 1) } });
  };

  /** Resolve rounds you've already beaten this week instantly, stopping at a loss. */
  const skipAhead = () => {
    if (!active) return;
    const build = decodeBuild(active.build);
    if (!build) return;
    clank();
    for (let round = active.cleared + 1; round <= best; round++) {
      const o = opponent(week, round);
      const { winner } = simulate(build, o.build, o.seed, { boost: [0, o.plating] });
      recordRound(round, winner === 0, o.name);
      if (winner !== 0) {
        router.push({ pathname: '/arena', params: { league: '1', round: String(round) } });
        return;
      }
    }
  };

  const restart = () =>
    Alert.alert('Restart the run?', `Your current run (${active?.cleared ?? 0} cleared) ends, and a new one starts at round 1 with the machine in your garage.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restart', style: 'destructive', onPress: start },
    ]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header
        title="Weekly League"
        right={
          <Pressable accessibilityRole="button" onPress={openBoards} style={styles.boards}>
            <Text style={styles.boardsText}>Boards</Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.scores}>
          <Score label="This week" value={best} />
          <Score label="All time" value={league.bestEver} />
          <Score label="Resets in" text={resetsIn(weekEnd(week) - now)} />
        </View>

        {active && next ? (
          <>
            <Ladder cleared={active.cleared} best={best} />
            <Text style={kit.sectionTitle}>Round {active.cleared + 1}</Text>
            <OpponentCard o={next} />
            {changed ? (
              <View style={styles.notice}>
                <Text style={kit.note}>
                  You changed your machine after this run started. The run keeps the machine it started with.
                </Text>
                <Pressable accessibilityRole="button" onPress={restart} hitSlop={8}>
                  <Text style={styles.link}>Restart with the new machine ›</Text>
                </Pressable>
              </View>
            ) : null}
            <BigButton label={`Fight round ${active.cleared + 1}`} onPress={fight} />
            {active.cleared < best ? (
              <Pressable accessibilityRole="button" onPress={skipAhead} style={({ pressed }) => [styles.secondary, pressed && kit.pressed]}>
                <Text style={styles.secondaryText}>Skip to round {best + 1}</Text>
                <Text style={styles.secondaryNote}>Resolves the rounds you already beat this week instantly</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                tick();
                abandonRun();
              }}
              hitSlop={8}>
              <Text style={styles.abandon}>End this run</Text>
            </Pressable>
          </>
        ) : (
          <>
            {run?.over ? (
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Run over: {run.cleared} round{run.cleared === 1 ? '' : 's'} cleared</Text>
                <Text style={kit.note}>{run.lostTo ? `${run.lostTo} stopped you in round ${run.cleared + 1}.` : ''} Re-engineer in the garage and go again.</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/arena', params: { league: '1', round: String(run.cleared + 1) } })}
                  hitSlop={8}>
                  <Text style={styles.link}>Watch the loss and see why ›</Text>
                </Pressable>
              </View>
            ) : lastWeek ? (
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>A new week, a new gauntlet</Text>
                <Text style={kit.note}>Last week&apos;s run ended with {lastWeek.cleared} round{lastWeek.cleared === 1 ? '' : 's'} cleared.</Text>
              </View>
            ) : null}
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>How the league works</Text>
              <Text style={kit.note}>
                Everyone faces the same opponents this week. Your machine is locked in for the whole run, and the first loss ends it.
                Your score is the rounds you clear. From round 11, opponents get extra league plating each round.
                Start again as often as you like; your best run counts.
              </Text>
            </View>
            <View style={styles.you}>
              <MechPreview build={profile.build} size={72} />
              <Text style={styles.youText}>{profile.name} enters with its current parts and Fight Plan.</Text>
            </View>
            <BigButton label={league.runs ? 'Start a new run' : 'Start your first run'} onPress={start} />
          </>
        )}

        <Pressable accessibilityRole="button" onPress={() => router.push('/rivals')} hitSlop={8} style={styles.practice}>
          <Text style={styles.link}>Practice against preset machines ›</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Score({ label, value, text }: { label: string; value?: number; text?: string }) {
  return (
    <View style={styles.score}>
      <Text style={styles.scoreValue}>{text ?? value}</Text>
      <Text style={styles.scoreLabel}>{label}</Text>
    </View>
  );
}

/** Pips for the run so far, with your weekly best marked. */
function Ladder({ cleared, best }: { cleared: number; best: number }) {
  const count = Math.max(cleared + 3, best + 1, 6);
  return (
    <View style={styles.ladder} accessibilityLabel={`${cleared} rounds cleared, best ${best}`}>
      {Array.from({ length: count }, (_, i) => {
        const round = i + 1;
        const done = round <= cleared;
        const now = round === cleared + 1;
        return (
          <View key={round} style={[styles.pip, done && styles.pipDone, now && styles.pipNow, round === best && styles.pipBest]}>
            <Text style={[styles.pipText, done && styles.pipTextDone]}>{round}</Text>
          </View>
        );
      })}
    </View>
  );
}

function OpponentCard({ o }: { o: Opponent }) {
  const b = o.build;
  return (
    <View style={styles.opponent}>
      <MechPreview build={b} size={110} />
      <View style={styles.oppInfo}>
        <Text style={styles.oppTier}>{o.tier.name}</Text>
        <Text style={styles.oppName}>{o.name}</Text>
        <Text style={styles.oppParts}>
          {CATALOG.hull[b.hull].name} · {CATALOG.arms[b.arms].name} · {CATALOG.legs[b.legs].name} · {CATALOG.back[b.back].name}
        </Text>
        <Text style={styles.oppPlan}>
          {STANCE_INFO[STANCES[b.stance]].label}, {RANGE_INFO[RANGES[b.range] ?? 'close'].label.toLowerCase()} range
        </Text>
        {o.plating !== 0 ? (
          <Text style={[styles.plating, o.plating < 0 && styles.platingSoft]}>
            {o.plating > 0 ? `League plating +${o.plating}%` : `Rookie: ${o.plating}% HP and damage`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  body: { padding: 16, gap: 12 },
  boards: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 10, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  boardsText: { color: UI.gold, fontSize: 15, fontWeight: '900' },
  scores: { flexDirection: 'row', gap: 8 },
  score: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  scoreValue: { color: UI.gold, fontSize: 22, fontWeight: '900' },
  scoreLabel: { color: UI.textDim, fontSize: 12, fontWeight: '700' },
  ladder: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pip: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  pipDone: { backgroundColor: UI.goldDark, borderColor: UI.goldDark },
  pipNow: { borderColor: UI.gold },
  pipBest: { borderStyle: 'dashed', borderColor: UI.gold },
  pipText: { color: UI.textDim, fontSize: 13, fontWeight: '800' },
  pipTextDone: { color: '#1d1a14' },
  opponent: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  oppInfo: { flex: 1, gap: 2 },
  oppTier: { color: UI.textDim, fontSize: 12, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase' },
  oppName: { color: UI.text, fontSize: 22, fontWeight: '900' },
  oppParts: { color: UI.textDim, fontSize: 13 },
  oppPlan: { color: UI.text, fontSize: 13, fontWeight: '700' },
  plating: { color: '#ff7a4a', fontSize: 13, fontWeight: '800' },
  platingSoft: { color: '#7fe07a' },
  notice: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: '#2c3330' },
  link: { color: UI.gold, fontSize: 15, fontWeight: '800' },
  secondary: { alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 2, borderColor: UI.goldDark },
  secondaryText: { color: UI.gold, fontSize: 17, fontWeight: '900' },
  secondaryNote: { color: UI.textDim, fontSize: 12 },
  abandon: { color: UI.textDim, fontSize: 14, fontWeight: '700', textAlign: 'center', paddingVertical: 4 },
  panel: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  panelTitle: { color: UI.text, fontSize: 17, fontWeight: '900' },
  you: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  youText: { flex: 1, color: UI.textDim, fontSize: 14, fontWeight: '700' },
  practice: { alignItems: 'center', paddingVertical: 6 },
});

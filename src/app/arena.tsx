import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { decodeBuild, encodeBuild, type Build } from '@/game/buildCode';
import { explainFight } from '@/game/explain';
import { opponent, type Opponent } from '@/game/league';
import { PRESETS } from '@/game/presets';
import { challengeSeed, readRival } from '@/game/rivals';
import { TUTORIAL, tutorialCallouts, type Callout } from '@/game/tutorial';
import { buildCues } from '@/render/cues';
import { UI } from '@/render/palette';
import { buildTimeline } from '@/render/timeline';
import { simulate } from '@/sim/simulate';
import { playHaptic, playSound } from '@/services/sound';
import { useLeague } from '@/state/LeagueProvider';
import { useProfile } from '@/state/ProfileProvider';
import { useSettings } from '@/state/SettingsProvider';
import { ArenaView } from '@/ui/ArenaView';

type Machine = { name: string; build: Build };
type Match = {
  key: string;
  left: Machine;
  right: Machine;
  /** Fixed for league rounds; null picks a random seed (practice). */
  seed: number | null;
  boost: readonly [number, number];
  league?: Opponent;
  /** Build code of the leaderboard machine being challenged. */
  rival?: string;
  /** The onboarding fight, with pause-and-explain callouts. */
  tutorial?: boolean;
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const pick = (value: string | string[] | undefined, fallback: number) => {
  const n = Number(first(value));
  return Number.isInteger(n) && n >= 0 && n < PRESETS.length ? n : fallback;
};

/**
 * Three modes.
 * - League: `?league=1&round=N` fights round N of the active run with the
 *   run's locked machine and records the result.
 * - Challenge: `?rival=<build code>&name=X` fights a leaderboard machine with
 *   your garage machine on a seed fixed per rival. Remembered locally, never scored.
 * - Tutorial: `?tutorial=1` is the onboarding fight (src/game/tutorial.ts).
 * - Practice: `?right=i` fights a preset (`left` swaps in a preset for testing).
 *
 * Challenge and practice fights are keyed by your build, so coming back from
 * the garage or Fight Plan starts a fresh fight with the new machine.
 */
export default function Arena() {
  const params = useLocalSearchParams<{
    left?: string; right?: string; seed?: string; league?: string; round?: string; rival?: string; name?: string; tutorial?: string;
  }>();
  const { profile } = useProfile();
  const { league } = useLeague();
  const run = league.run;

  const match = useMemo((): Match | null => {
    if (first(params.tutorial)) {
      return {
        key: 'tutorial',
        left: { name: profile.name, build: TUTORIAL.starter },
        right: { name: TUTORIAL.name, build: TUTORIAL.build },
        seed: TUTORIAL.seed,
        boost: [0, TUTORIAL.plating],
        tutorial: true,
      };
    }
    if (first(params.league)) {
      const round = Number(first(params.round));
      const build = run ? decodeBuild(run.build) : null;
      if (!run || !build || !Number.isInteger(round) || round < 1 || round > run.cleared + 1) return null;
      const o = opponent(run.week, round);
      return {
        // The run count keys a fresh run, so a run started a moment ago never shows the old run's fight.
        key: `league-${league.runs}-${round}`,
        left: { name: profile.name, build },
        right: { name: o.name, build: o.build },
        seed: o.seed,
        boost: [0, o.plating],
        league: o,
      };
    }
    const mine = encodeBuild(profile.build);
    const code = first(params.rival)?.toLowerCase();
    if (code) {
      const rival = readRival(code);
      if (!rival.ok) return null;
      return {
        key: `rival-${code}-${mine}`,
        left: profile,
        right: { name: first(params.name) || 'Rival', build: rival.build },
        seed: challengeSeed(code),
        boost: [0, 0],
        rival: code,
      };
    }
    const left = params.left === undefined ? profile : PRESETS[pick(params.left, 0)];
    const right = PRESETS[pick(params.right, 1)];
    return { key: `practice-${params.left}-${params.right}-${mine}`, left, right, seed: Number(first(params.seed)) || null, boost: [0, 0] };
  }, [params.tutorial, params.league, params.round, params.left, params.right, params.seed, params.rival, params.name, run, league.runs, profile]);

  if (!match) {
    return (
      <View style={[styles.screen, styles.missing]}>
        <Text style={styles.resultSub}>{first(params.rival) ? 'This machine needs a newer version of the app.' : 'This league round isn’t available.'}</Text>
        <Control label="Back" onPress={() => router.back()} />
      </View>
    );
  }
  return <Fight key={match.key} match={match} />;
}

function Fight({ match: initial }: { match: Match }) {
  // Frozen: recording the result updates the run, which must not rebuild the fight behind the result card.
  const [match] = useState(initial);
  const { left, right, league, rival, tutorial } = match;
  const { recordRound, recordChallenge } = useLeague();
  const { reduceMotion, update } = useSettings();
  const [seed, setSeed] = useState(() => match.seed ?? Math.floor(Math.random() * 2 ** 31));
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [playKey, setPlayKey] = useState(0);
  const [done, setDone] = useState(false);
  const insets = useSafeAreaInsets();

  const timeline = useMemo(() => {
    const result = simulate(left.build, right.build, seed, { record: true, boost: match.boost });
    return buildTimeline([left.build, right.build], result, match.boost);
  }, [left, right, seed, match.boost]);
  const info = useMemo(() => ({ names: [left.name, right.name] as const, reduceMotion }), [left, right, reduceMotion]);
  const { result } = timeline;
  const cues = useMemo(() => buildCues(timeline, 0), [timeline]);
  const callouts = useMemo(() => (tutorial ? tutorialCallouts(result, left.name) : []), [tutorial, result, left.name]);
  const [callout, setCallout] = useState<Callout | null>(null);
  const shown = useRef(new Set<number>());

  /** Fires sounds and haptics as playback passes them; the tutorial pauses on its callouts. */
  const advance = (from: number, to: number) => {
    for (const cue of cues) {
      if (cue.t <= from) continue;
      if (cue.t > to) break;
      if (cue.sound) playSound(cue.sound, cue.volume);
      if (cue.haptic) playHaptic(cue.haptic);
    }
    for (const c of callouts) {
      if (c.t > from && c.t <= to && !shown.current.has(c.t)) {
        shown.current.add(c.t);
        setCallout(c);
        setPaused(true);
        break;
      }
    }
  };
  const won = result.winner === 0;
  const why = useMemo(
    () => explainFight(result, [left.build, right.build], 0, match.boost[1]),
    [result, left, right, match.boost],
  );

  const finished = () => {
    setDone(true);
    // Idempotent: replays and already-recorded rounds are ignored.
    if (league) recordRound(league.round, won, right.name);
    if (rival) recordChallenge(rival, won);
  };
  const replay = () => {
    setDone(false);
    setPaused(false);
    setPlayKey((k) => k + 1);
  };
  const rematch = () => {
    setSeed(Math.floor(Math.random() * 2 ** 31));
    replay();
  };

  const title = tutorial
    ? 'First win!'
    : league
    ? won ? `Round ${league.round} cleared!` : 'Run over'
    : rival
      ? result.winner === null ? 'Draw' : won ? `You beat ${right.name}!` : `${right.name} wins`
      : result.winner === null ? 'Draw' : won ? 'Victory' : 'Defeat';
  const sub = tutorial
    ? `${left.name} knocked out ${right.name}.`
    : league
    ? won ? `Next up: round ${league.round + 1}` : `${left.name} cleared ${league.round - 1} round${league.round === 2 ? '' : 's'} this run`
    : rival
      ? won ? 'Challenges never change leaderboard scores.' : 'Same machines, same fight: re-engineer to change the result.'
      : `${left.name} vs ${right.name}`;

  return (
    <View style={styles.screen}>
      <ArenaView timeline={timeline} info={info} paused={paused} speed={speed} playKey={playKey} onDone={finished} onAdvance={advance} />

      {callout ? (
        <View style={[styles.callout, { top: insets.top + 110 }]}>
          <Text style={styles.calloutTitle}>{callout.title}</Text>
          <Text style={styles.calloutText}>{callout.text}</Text>
          <Control
            label="Got it"
            accent
            onPress={() => {
              setCallout(null);
              setPaused(false);
            }}
          />
        </View>
      ) : null}

      <View style={[styles.controls, { bottom: insets.bottom + 12 }, tutorial && styles.hidden]} pointerEvents={tutorial ? 'none' : 'auto'}>
        <Control label="Back" onPress={() => router.back()} />
        <Control label={paused ? 'Play' : 'Pause'} onPress={() => setPaused((p) => !p)} />
        <Control label="Restart" onPress={replay} />
        <Control label={`${speed}×`} onPress={() => setSpeed((s) => (s === 1 ? 2 : 1))} accent />
      </View>

      {done && (
        <View style={[styles.result, { top: insets.top + 70, bottom: insets.bottom + 80 }]} pointerEvents="box-none">
          <View style={styles.card}>
            <ScrollView contentContainerStyle={styles.cardBody} bounces={false}>
              <Text style={[styles.resultTitle, !won && (league || rival) && styles.lossTitle]}>{title}</Text>
              <Text style={styles.resultSub}>{sub}</Text>
              {tutorial ? (
                <Text style={styles.insightText}>
                  That&apos;s the whole game: build the machine, write its plan, and let it fight. Next, make it yours in the garage, then take it into the Weekly League.
                </Text>
              ) : (
                <Text style={styles.headline}>{why.headline}</Text>
              )}
              {!tutorial && why.insights.map((insight) => (
                <View key={insight.text} style={styles.insight}>
                  <Text style={styles.insightText}>• {insight.text}</Text>
                  {insight.fix ? <Text style={styles.fix}>{insight.fix}</Text> : null}
                </View>
              ))}
            </ScrollView>
            {tutorial ? (
              <View style={styles.resultButtons}>
                <Control
                  label="Into the garage"
                  accent
                  onPress={() => {
                    update({ onboarded: true });
                    if (router.canDismiss()) router.dismissAll();
                    router.replace('/');
                  }}
                />
              </View>
            ) : league ? (
              won ? (
                <View style={styles.resultButtons}>
                  <Control label="League" onPress={() => router.back()} />
                  <Control
                    label={`Round ${league.round + 1}`}
                    accent
                    onPress={() => router.replace({ pathname: '/arena', params: { league: '1', round: String(league.round + 1) } })}
                  />
                </View>
              ) : (
                <>
                  <View style={styles.resultButtons}>
                    <Control label="Tune Fight Plan" onPress={() => router.push('/plan')} />
                    <Control label="Garage" onPress={() => router.dismissTo('/')} />
                  </View>
                  <View style={styles.resultButtons}>
                    <Control label="Watch again" onPress={replay} />
                    <Control label="League" accent onPress={() => router.back()} />
                  </View>
                </>
              )
            ) : rival ? (
              <>
                <View style={styles.resultButtons}>
                  <Control label="Tune Fight Plan" onPress={() => router.push('/plan')} />
                  <Control label="Garage" onPress={() => router.dismissTo('/')} />
                </View>
                <View style={styles.resultButtons}>
                  <Control label="Watch again" onPress={replay} />
                  <Control label="Back" accent onPress={() => router.back()} />
                </View>
              </>
            ) : (
              <>
                <View style={styles.resultButtons}>
                  <Control label="Replay" onPress={replay} />
                  <Control label="Rematch" onPress={rematch} accent />
                </View>
                <View style={styles.resultButtons}>
                  <Control label="Tune Fight Plan" onPress={() => router.push('/plan')} />
                  <Control label="Garage" onPress={() => router.dismissTo('/')} />
                </View>
              </>
            )}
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
      <Text style={[styles.controlText, accent && styles.controlTextAccent]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  controls: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  control: {
    flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, borderRadius: 10,
    backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge,
  },
  controlAccent: { backgroundColor: UI.gold, borderColor: UI.goldDark },
  pressed: { opacity: 0.7 },
  controlText: { color: UI.text, fontSize: 16, fontWeight: '800' },
  controlTextAccent: { color: '#1d1a14' },
  result: { position: 'absolute', left: 20, right: 20, justifyContent: 'center' },
  card: { maxHeight: '100%', padding: 18, borderRadius: 14, backgroundColor: UI.panel, borderWidth: 3, borderColor: UI.gold },
  cardBody: { gap: 6 },
  resultTitle: { color: UI.gold, fontSize: 30, fontWeight: '900', textAlign: 'center' },
  lossTitle: { color: '#ff7a4a' },
  resultSub: { color: UI.textDim, fontSize: 14, textAlign: 'center' },
  headline: { color: UI.text, fontSize: 16, fontWeight: '800', textAlign: 'center', marginVertical: 6 },
  insight: { gap: 1 },
  insightText: { color: UI.text, fontSize: 15, lineHeight: 20 },
  fix: { color: UI.gold, fontSize: 14, lineHeight: 19, marginLeft: 12 },
  resultButtons: { flexDirection: 'row', gap: 10, marginTop: 10 },
  hidden: { opacity: 0 },
  callout: {
    position: 'absolute', left: 24, right: 24, padding: 16, gap: 8, borderRadius: 14,
    backgroundColor: UI.panel, borderWidth: 3, borderColor: UI.gold,
  },
  calloutTitle: { color: UI.gold, fontSize: 20, fontWeight: '900' },
  calloutText: { color: UI.text, fontSize: 16, lineHeight: 22 },
});

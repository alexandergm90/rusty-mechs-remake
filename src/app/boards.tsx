import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { weekOf } from '@/game/league';
import { BOARDS, type BoardId } from '@/game/rankings';
import { readRival, sampleRows } from '@/game/rivals';
import { UI } from '@/render/palette';
import { gameCenter, openBoards, type EntriesResult, type LeaderboardRow } from '@/services/gameCenter';
import { useLeague } from '@/state/LeagueProvider';
import { Chip, Header, kit } from '@/ui/kit';
import { MechPreview } from '@/ui/MechPreview';

type Scope = 'global' | 'friends';
type Load =
  | { status: 'loading' }
  | { status: 'ok'; total: number; local?: LeaderboardRow; entries: LeaderboardRow[]; sample?: boolean }
  | { status: 'signedOut' | 'unavailable' | 'friendsDenied' | 'missing' };

const PAGE = 25;
const BOARD_OPTIONS: { id: BoardId; label: string }[] = [
  { id: BOARDS.weeklyLeague, label: 'This week' },
  { id: BOARDS.bestRound, label: 'All time' },
];

/** In-app leaderboards: tap a machine to inspect and challenge it. */
export default function Boards() {
  const { league } = useLeague();
  const [board, setBoard] = useState<BoardId>(BOARDS.weeklyLeague);
  const [scope, setScope] = useState<Scope>('global');
  const [more, setMore] = useState(false);
  const [reload, setReload] = useState(0);
  // Each response is tagged with the query it answers, so a slow reply for a
  // board or scope the player already left is never shown.
  const query = `${board}|${scope}|${reload}`;
  const [fetched, setFetched] = useState<{ query: string; load: Load } | null>(null);
  const [sampleWeek] = useState(() => weekOf(Date.now()));

  useEffect(() => {
    const api = gameCenter;
    if (!api) return;
    let live = true;
    api
      .entries(board, scope, 1, PAGE)
      .catch((): EntriesResult => ({ status: 'unavailable' }))
      .then((result) => {
        if (live) setFetched({ query, load: result });
      });
    return () => {
      live = false;
    };
  }, [board, scope, query]);

  let load: Load;
  if (!gameCenter) {
    // No native module (Expo Go or the simulator): sample rows in development only.
    const rows = __DEV__ ? sampleRows(sampleWeek + (board === BOARDS.bestRound ? 1 : 0)) : null;
    load = rows ? { status: 'ok', total: rows.length, entries: rows, sample: true } : { status: 'missing' };
  } else {
    load = fetched?.query === query ? fetched.load : { status: 'loading' };
  }

  const loadMore = useCallback(() => {
    const api = gameCenter;
    if (!api || load.status !== 'ok' || load.sample || more || load.entries.length >= load.total) return;
    setMore(true);
    api
      .entries(board, scope, load.entries.length + 1, PAGE)
      .catch((): EntriesResult => ({ status: 'unavailable' }))
      .then((result) => {
        setMore(false);
        if (result.status !== 'ok') return;
        setFetched((cur) =>
          cur && cur.query === query && cur.load.status === 'ok'
            ? { query, load: { ...cur.load, entries: [...cur.load.entries, ...result.entries] } }
            : cur,
        );
      });
  }, [board, scope, query, load, more]);

  const me = load.status === 'ok' ? load.local : undefined;
  const open = (row: LeaderboardRow) =>
    router.push({
      pathname: '/rival',
      params: {
        build: row.build, name: row.name, score: String(row.score), rank: String(row.rank),
        board: board === BOARDS.weeklyLeague ? 'week' : 'all', you: row.player === me?.player ? '1' : '',
      },
    });

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header
        title="Leaderboards"
        right={
          gameCenter ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Open Game Center" onPress={openBoards} style={styles.gc}>
              <Text style={styles.gcText}>Game Center</Text>
            </Pressable>
          ) : null
        }
      />
      <View style={styles.filters}>
        <View style={kit.row}>
          {BOARD_OPTIONS.map((b) => <Chip key={b.id} small label={b.label} on={board === b.id} onPress={() => setBoard(b.id)} />)}
        </View>
        <View style={kit.row}>
          <Chip small label="Global" on={scope === 'global'} onPress={() => setScope('global')} />
          <Chip small label="Friends" on={scope === 'friends'} onPress={() => setScope('friends')} />
        </View>
      </View>

      {load.status === 'loading' ? (
        <View style={styles.center}><ActivityIndicator color={UI.gold} /></View>
      ) : load.status !== 'ok' ? (
        <Problem status={load.status} onRetry={() => setReload((r) => r + 1)} />
      ) : (
        <FlatList
          data={load.entries}
          keyExtractor={(row) => `${row.rank}-${row.player}`}
          contentContainerStyle={styles.list}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <>
              {load.sample ? (
                <Text style={styles.sample}>Sample machines: Game Center isn&apos;t in this build. A development build shows real players.</Text>
              ) : null}
              {me && !load.entries.some((r) => r.player === me.player) ? (
                <Row row={me} you beaten={league.challenges[me.build]} onPress={() => open(me)} />
              ) : null}
            </>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              {scope === 'friends'
                ? 'None of your Game Center friends has a score here yet. Challenge them to a run!'
                : 'No scores yet. Clear a league round to be the first.'}
            </Text>
          }
          ListFooterComponent={more ? <ActivityIndicator color={UI.gold} style={styles.more} /> : undefined}
          renderItem={({ item }) => (
            <Row row={item} you={item.player === me?.player} beaten={league.challenges[item.build]} onPress={() => open(item)} />
          )}
        />
      )}
    </SafeAreaView>
  );
}

function Row({ row, you, beaten, onPress }: { row: LeaderboardRow; you?: boolean; beaten?: boolean; onPress: () => void }) {
  const rival = readRival(row.build);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Rank ${row.rank}, ${row.name}, ${row.score} rounds${you ? ', you' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, you && styles.rowYou, pressed && kit.pressed]}>
      <Text style={styles.rank}>{row.rank}</Text>
      {rival.ok ? <MechPreview build={rival.build} size={56} /> : <View style={styles.unknown}><Text style={styles.unknownText}>?</Text></View>}
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>{you ? `${row.name} (you)` : row.name}</Text>
        {!you && beaten !== undefined ? (
          <Text style={[styles.badge, beaten ? styles.beaten : styles.lost]}>{beaten ? 'Beaten' : 'Not beaten yet'}</Text>
        ) : !rival.ok ? (
          <Text style={styles.badgeDim}>Needs a newer app</Text>
        ) : null}
      </View>
      <View style={styles.scoreBox}>
        <Text style={styles.score}>{row.score}</Text>
        <Text style={styles.scoreUnit}>{row.score === 1 ? 'round' : 'rounds'}</Text>
      </View>
    </Pressable>
  );
}

function Problem({ status, onRetry }: { status: 'signedOut' | 'unavailable' | 'friendsDenied' | 'missing'; onRetry: () => void }) {
  const copy = {
    signedOut: {
      title: 'Sign in to Game Center',
      text: 'Leaderboards and rivals use Game Center. You can keep building and fighting the league offline.',
      action: 'Sign in',
      run: openBoards,
    },
    unavailable: {
      title: "Couldn't load the leaderboard",
      text: 'Check your connection and try again.',
      action: 'Try again',
      run: onRetry,
    },
    friendsDenied: {
      title: 'Friends are hidden',
      text: 'Rusty Mechs needs permission to see your Game Center friends. You can allow it in the Settings app under Game Center.',
      action: 'Try again',
      run: onRetry,
    },
    missing: {
      title: 'Game Center unavailable',
      text: 'This build of the game has no Game Center support.',
      action: null,
      run: onRetry,
    },
  }[status];
  return (
    <View style={styles.center}>
      <Text style={styles.problemTitle}>{copy.title}</Text>
      <Text style={styles.problemText}>{copy.text}</Text>
      {copy.action ? (
        <Pressable accessibilityRole="button" onPress={copy.run} style={({ pressed }) => [styles.problemButton, pressed && kit.pressed]}>
          <Text style={styles.problemButtonText}>{copy.action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  gc: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  gcText: { color: UI.gold, fontSize: 13, fontWeight: '900' },
  filters: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
  sample: { color: UI.textDim, fontSize: 13, lineHeight: 18, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 12, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  rowYou: { borderColor: UI.gold },
  rank: { color: UI.gold, fontSize: 18, fontWeight: '900', width: 34, textAlign: 'center' },
  unknown: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#2c3330' },
  unknownText: { color: UI.textDim, fontSize: 24, fontWeight: '900' },
  info: { flex: 1, gap: 2 },
  name: { color: UI.text, fontSize: 17, fontWeight: '900' },
  badge: { fontSize: 12, fontWeight: '900' },
  beaten: { color: '#7fe07a' },
  lost: { color: UI.textDim },
  badgeDim: { color: UI.textDim, fontSize: 12 },
  scoreBox: { alignItems: 'center', minWidth: 48 },
  score: { color: UI.text, fontSize: 22, fontWeight: '900' },
  scoreUnit: { color: UI.textDim, fontSize: 11 },
  empty: { color: UI.textDim, fontSize: 15, textAlign: 'center', marginTop: 40, paddingHorizontal: 20 },
  more: { marginVertical: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  problemTitle: { color: UI.text, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  problemText: { color: UI.textDim, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  problemButton: { marginTop: 6, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12, backgroundColor: UI.gold, borderWidth: 3, borderColor: UI.goldDark },
  problemButtonText: { color: '#1d1a14', fontSize: 17, fontWeight: '900' },
});

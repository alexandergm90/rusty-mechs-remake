import { Redirect, router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Build } from '@/game/buildCode';
import { PART_INFO, SLOT_LABELS } from '@/game/partInfo';
import { CATALOG, SLOTS, type Slot } from '@/game/parts';
import { partStats, summarize, type Stat } from '@/game/stats';
import { FLEX_TIME, SWAP_LAND, SWAP_TIME, type GarageAnim, type GarageSlot } from '@/render/garage';
import { PAINTS, UI } from '@/render/palette';
import { useProfile } from '@/state/ProfileProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useShop } from '@/state/ShopProvider';
import { productForPaint } from '@/game/shop';
import { GarageView, garageNow } from '@/ui/GarageView';
import { BigButton, clank, kit, tick } from '@/ui/kit';
import { MechPreview } from '@/ui/MechPreview';

type Tab = Slot | 'paint';

export default function Garage() {
  const { width, height } = useWindowDimensions();
  const { profile, setBuild } = useProfile();
  const { settings } = useSettings();
  const { unlocks } = useShop();
  const build = profile.build;
  const [tab, setTab] = useState<Tab>('arms');
  const [anims, setAnims] = useState<GarageAnim[]>([]);
  const busyUntil = useRef(0);

  const push = useCallback((anim: GarageAnim) => {
    setAnims((list) => [...list.filter((a) => garageNow() - a.start < 2), anim]);
  }, []);

  const equip = (slot: GarageSlot, id: number) => {
    if (build[slot] === id) return;
    const now = garageNow();
    // Let the current swap finish its landing before starting another.
    const start = Math.max(now, busyUntil.current);
    busyUntil.current = start + SWAP_TIME * 0.7;
    push({ kind: 'swap', slot, from: build, start });
    setBuild((b) => ({ ...b, [slot]: id }));
    tick();
    setTimeout(clank, (start - now + SWAP_TIME * SWAP_LAND) * 1000);
  };

  const flex = (slot: Slot) => {
    const now = garageNow();
    if (anims.some((a) => now - a.start < (a.kind === 'swap' ? SWAP_TIME : FLEX_TIME))) return;
    push({ kind: 'flex', slot, start: now });
    setTab(slot);
    tick();
  };

  // First launch: meet the machine and watch the tutorial fight first.
  if (!settings.onboarded) return <Redirect href="/welcome" />;

  const stageH = Math.round(Math.min(width * 0.95, height * 0.4));

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.logo}>RUSTY MECHS</Text>
        <View style={styles.headerButtons}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/rivals')} style={styles.league}>
            <Text style={styles.leagueText}>Practice</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={styles.league}>
            <Text style={styles.leagueText}>⚙</Text>
          </Pressable>
        </View>
      </View>

      <GarageView width={width} height={stageH} build={build} anims={anims} onTapPart={flex} />

      <View style={styles.nameplate}>
        <Text style={styles.name}>{profile.name}</Text>
        <Text style={styles.hint}>Tap a part to see it work</Text>
      </View>

      <Summary build={build} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={styles.tabsBar}>
        {[...SLOTS, 'paint' as const].map((s) => (
          <Pressable
            key={s}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === s }}
            onPress={() => {
              tick();
              setTab(s);
            }}
            style={[styles.tab, tab === s && styles.tabOn]}>
            <Text style={[styles.tabText, tab === s && styles.tabTextOn]}>{s === 'paint' ? 'Paint' : SLOT_LABELS[s]}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={() => router.push('/plan')} style={[styles.tab, styles.planTab]}>
          <Text style={[styles.tabText, styles.planText]}>Fight Plan ›</Text>
        </Pressable>
      </ScrollView>

      <View style={styles.parts}>
        {tab === 'paint' ? (
          <View style={styles.swatches}>
            {PAINTS.map((p, i) => {
              const open = unlocks.paints(i);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={open ? `Paint ${i + 1}` : `Paint ${i + 1}, in ${productForPaint(i)?.name ?? 'the shop'}`}
                  accessibilityState={{ selected: build.paint === i }}
                  onPress={() => (open ? equip('paint', i) : router.push('/shop'))}
                  style={[styles.swatch, { backgroundColor: p.base, borderColor: build.paint === i ? UI.gold : p.dark }, !open && styles.swatchLocked]}>
                  {open ? <View style={[styles.swatchTrim, { backgroundColor: p.trim }]} /> : <Text style={styles.lock}>🔒</Text>}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
            {CATALOG[tab].map((part, id) => (
              <PartCard key={part.name} slot={tab} id={id} build={build} onPress={() => equip(tab, id)} />
            ))}
          </ScrollView>
        )}
      </View>

      <BigButton label="Weekly League" onPress={() => router.push('/league')} style={styles.enter} />
    </SafeAreaView>
  );
}

function Summary({ build }: { build: Build }) {
  const s = summarize(build);
  const heat = s.secondsToOverheat === null ? 'Heat stable' : `Overheats in ${s.secondsToOverheat}s`;
  return (
    <View style={styles.summary}>
      <Text style={[styles.summaryItem, s.overload > 0 && styles.warn]}>
        {s.overload > 0 ? `Overloaded −${s.overload}% speed` : `Load ${s.mass}/${s.carry}`}
      </Text>
      <Text style={styles.summaryItem}>DPS {s.dps}</Text>
      <Text style={[styles.summaryItem, s.secondsToOverheat !== null && s.secondsToOverheat < 12 && styles.warn]}>{heat}</Text>
    </View>
  );
}

function PartCard({ slot, id, build, onPress }: { slot: Slot; id: number; build: Build; onPress: () => void }) {
  const fitted = build[slot] === id;
  const stats = partStats(slot, id);
  const current = new Map(partStats(slot, build[slot]).map((s) => [s.label, s]));
  const preview = { ...build, [slot]: id };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: fitted }}
      accessibilityLabel={`${CATALOG[slot][id].name}${fitted ? ', fitted' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, fitted && styles.cardOn, pressed && kit.pressed]}>
      <View style={styles.cardTop}>
        <MechPreview build={preview} size={64} />
        <View style={styles.cardTitle}>
          <Text style={styles.cardName} numberOfLines={1}>{CATALOG[slot][id].name}</Text>
          {fitted ? <Text style={styles.fitted}>FITTED</Text> : null}
        </View>
      </View>
      <Text style={styles.blurb} numberOfLines={2}>{PART_INFO[slot][id]}</Text>
      {stats.map((s) => (
        <StatRow key={s.label} stat={s} base={fitted ? undefined : current.get(s.label)} />
      ))}
    </Pressable>
  );
}

function StatRow({ stat, base }: { stat: Stat; base?: Stat }) {
  const diff = base ? stat.value - base.value : 0;
  const good = stat.better === 'higher' ? diff > 0 : diff < 0;
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{stat.label}</Text>
      <Text style={[styles.statValue, diff !== 0 && (good ? styles.up : styles.down)]}>
        {stat.text}{diff !== 0 ? (diff > 0 ? ' ▲' : ' ▼') : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6 },
  logo: { color: '#e8763a', fontSize: 26, fontWeight: '900', letterSpacing: 1.5 },
  headerButtons: { flexDirection: 'row', gap: 8 },
  league: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  leagueText: { color: UI.gold, fontSize: 15, fontWeight: '900' },
  nameplate: { alignItems: 'center', marginTop: -6 },
  name: { color: UI.text, fontSize: 24, fontWeight: '900' },
  hint: { color: UI.textDim, fontSize: 12 },
  summary: { flexDirection: 'row', justifyContent: 'center', gap: 14, paddingVertical: 6 },
  summaryItem: { color: UI.text, fontSize: 13, fontWeight: '700' },
  warn: { color: '#ff7a4a' },
  tabsBar: { flexGrow: 0 },
  tabs: { gap: 6, paddingHorizontal: 12 },
  tab: { paddingVertical: 8, paddingHorizontal: 13, borderRadius: 9, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  tabOn: { borderColor: UI.gold },
  tabText: { color: UI.textDim, fontSize: 15, fontWeight: '800' },
  tabTextOn: { color: UI.gold },
  planTab: { backgroundColor: '#2c3330', borderColor: UI.goldDark },
  planText: { color: UI.gold },
  parts: { flex: 1, paddingTop: 10 },
  cards: { gap: 10, paddingHorizontal: 12, paddingBottom: 4 },
  card: { width: 176, padding: 10, gap: 3, borderRadius: 12, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  cardOn: { borderColor: UI.gold },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { flex: 1, gap: 2 },
  cardName: { color: UI.text, fontSize: 15, fontWeight: '900' },
  fitted: { color: UI.gold, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  blurb: { color: UI.textDim, fontSize: 12, lineHeight: 16, marginBottom: 4, minHeight: 32 },
  stat: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { color: UI.textDim, fontSize: 13 },
  statValue: { color: UI.text, fontSize: 13, fontWeight: '800' },
  up: { color: '#7fe07a' },
  down: { color: '#ff7a4a' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, justifyContent: 'center' },
  swatch: { width: 52, height: 52, borderRadius: 10, borderWidth: 3, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 5 },
  swatchLocked: { opacity: 0.55 },
  lock: { fontSize: 14 },
  swatchTrim: { width: 12, height: 12, borderRadius: 3 },
  enter: { marginHorizontal: 16, alignSelf: 'auto' },
});

import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { UI } from '@/render/palette';
import { feel } from '@/services/feel';
import { playSound } from '@/services/sound';

/** Light UI feedback: a selection haptic and a soft click. */
export const tick = () => {
  if (feel.haptics) Haptics.selectionAsync().catch(() => {});
  playSound('tick', 0.35);
};
/** Heavier feedback for big buttons and parts landing. */
export const clank = () => {
  if (feel.haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  playSound('clank', 0.5);
};

export function BigButton({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        clank();
        onPress();
      }}
      style={({ pressed }) => [kit.big, pressed && kit.pressed, style]}>
      <Text style={kit.bigText}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress, small }: { label: string; on: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => {
        tick();
        onPress();
      }}
      style={({ pressed }) => [kit.chip, small && kit.chipSmall, on && kit.chipOn, pressed && kit.pressed]}>
      <Text style={[kit.chipText, small && kit.chipTextSmall, on && kit.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function Header({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={kit.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={12} onPress={() => router.back()} style={kit.back}>
        <Text style={kit.backText}>‹</Text>
      </Pressable>
      <Text style={kit.title}>{title}</Text>
      <View style={kit.headerRight}>{right}</View>
    </View>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={kit.section}>
      <Text style={kit.sectionTitle}>{title}</Text>
      {note ? <Text style={kit.note}>{note}</Text> : null}
      {children}
    </View>
  );
}

export const kit = StyleSheet.create({
  big: {
    alignSelf: 'stretch', alignItems: 'center', backgroundColor: UI.gold, borderRadius: 12,
    paddingVertical: 15, borderWidth: 3, borderColor: UI.goldDark,
  },
  bigText: { color: '#1d1a14', fontSize: 24, fontWeight: '900' },
  pressed: { opacity: 0.72 },
  chip: {
    paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: UI.panel,
    borderWidth: 2, borderColor: UI.panelEdge,
  },
  chipSmall: { paddingVertical: 8, paddingHorizontal: 11 },
  chipOn: { borderColor: UI.gold, backgroundColor: '#2c3330' },
  chipText: { color: UI.textDim, fontSize: 16, fontWeight: '800' },
  chipTextSmall: { fontSize: 14 },
  chipTextOn: { color: UI.gold },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: UI.panel },
  backText: { color: UI.text, fontSize: 28, fontWeight: '900', marginTop: -3 },
  title: { flex: 1, color: UI.text, fontSize: 22, fontWeight: '900' },
  headerRight: { minWidth: 36, alignItems: 'flex-end' },
  section: { gap: 8, paddingVertical: 10 },
  sectionTitle: { color: UI.gold, fontSize: 15, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase' },
  note: { color: UI.textDim, fontSize: 14, lineHeight: 19 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

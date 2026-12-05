import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { UI } from '@/render/palette';
import { useProfile } from '@/state/ProfileProvider';
import { useSettings, type MotionSetting } from '@/state/SettingsProvider';
import { Chip, Header, Section, kit } from '@/ui/kit';

const MOTION: { id: MotionSetting; label: string }[] = [
  { id: 'system', label: 'Like iOS' },
  { id: 'reduce', label: 'Reduced' },
  { id: 'full', label: 'Full' },
];

export default function SettingsScreen() {
  const { profile, setName } = useProfile();
  const { settings, update, reduceMotion } = useSettings();
  const [name, setDraft] = useState(profile.name);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header title="Settings" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Section title="Machine name" note="Shown in the arena and on the leaderboards' rival screens.">
          <TextInput
            value={name}
            onChangeText={setDraft}
            onEndEditing={() => {
              setName(name);
              setDraft(name.trim().slice(0, 16) || profile.name);
            }}
            maxLength={16}
            autoCorrect={false}
            returnKeyType="done"
            accessibilityLabel="Machine name"
            style={styles.input}
            placeholderTextColor={UI.textDim}
          />
        </Section>

        <Section title="Feel">
          <Toggle label="Sound effects" note="Mixes with your music and follows the silent switch." value={settings.sound} onChange={(v) => update({ sound: v })} />
          <Toggle label="Haptics" note="Hits, knock-outs and buttons." value={settings.haptics} onChange={(v) => update({ haptics: v })} />
        </Section>

        <Section title="Motion" note={`Reduced motion turns off screen shake and the jumping crowd, and fades between screens. ${reduceMotion ? 'Motion is reduced now.' : ''}`}>
          <View style={kit.row}>
            {MOTION.map((m) => <Chip key={m.id} small label={m.label} on={settings.motion === m.id} onPress={() => update({ motion: m.id })} />)}
          </View>
        </Section>

        <Section title="Shop" note="Paint packs, more Fight Plan slots and the Supporter Pack. Cosmetic only.">
          <Pressable accessibilityRole="button" onPress={() => router.push('/shop')} hitSlop={8}>
            <Text style={styles.link}>Open the shop ›</Text>
          </Pressable>
        </Section>

        <Section title="Tutorial">
          <Pressable accessibilityRole="button" onPress={() => router.push('/welcome')} hitSlop={8}>
            <Text style={styles.link}>Watch the first fight again ›</Text>
          </Pressable>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Toggle({ label, note, value, onChange }: { label: string; note: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <View style={styles.toggleText}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={kit.note}>{note}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: UI.goldDark }} thumbColor={value ? UI.gold : undefined} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  body: { paddingHorizontal: 16, paddingBottom: 24 },
  input: {
    color: UI.text, fontSize: 20, fontWeight: '800', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge,
  },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleText: { flex: 1, gap: 2 },
  toggleLabel: { color: UI.text, fontSize: 17, fontWeight: '800' },
  link: { color: UI.gold, fontSize: 15, fontWeight: '800' },
});

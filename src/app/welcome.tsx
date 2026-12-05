import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TUTORIAL } from '@/game/tutorial';
import { UI } from '@/render/palette';
import { useProfile } from '@/state/ProfileProvider';
import { BigButton } from '@/ui/kit';
import { MechPreview } from '@/ui/MechPreview';

/** First launch: meet and name the machine, then watch its first fight. */
export default function Welcome() {
  const { profile, setName } = useProfile();
  const [name, setDraft] = useState(profile.name);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.logo}>RUSTY MECHS</Text>
          <MechPreview build={TUTORIAL.starter} size={220} />
          <Text style={styles.lead}>You don&apos;t pilot it. You build it.</Text>
          <Text style={styles.text}>
            Fights run on their own. You pick the parts and write the Fight Plan it follows, then watch it work, or learn why it lost.
          </Text>
          <View style={styles.nameBox}>
            <Text style={styles.label}>Name your machine</Text>
            <TextInput
              value={name}
              onChangeText={setDraft}
              maxLength={16}
              autoCorrect={false}
              returnKeyType="done"
              accessibilityLabel="Machine name"
              style={styles.input}
            />
          </View>
        </ScrollView>
        <BigButton
          label="Watch its first fight"
          onPress={() => {
            setName(name);
            router.push({ pathname: '/arena', params: { tutorial: '1' } });
          }}
          style={styles.go}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  fill: { flex: 1 },
  body: { alignItems: 'center', padding: 24, gap: 10 },
  logo: { color: '#e8763a', fontSize: 34, fontWeight: '900', letterSpacing: 2 },
  lead: { color: UI.gold, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  text: { color: UI.text, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  nameBox: { alignSelf: 'stretch', gap: 6, marginTop: 10 },
  label: { color: UI.gold, fontSize: 14, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase' },
  input: {
    color: UI.text, fontSize: 22, fontWeight: '900', textAlign: 'center', paddingVertical: 12, borderRadius: 12,
    backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge,
  },
  go: { marginHorizontal: 16, marginBottom: 6, alignSelf: 'auto' },
});

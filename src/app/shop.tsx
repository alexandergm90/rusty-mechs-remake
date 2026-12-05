import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PRODUCTS, covered, expand, type Product } from '@/game/shop';
import { UI } from '@/render/palette';
import { useProfile } from '@/state/ProfileProvider';
import { useShop } from '@/state/ShopProvider';
import { Header, kit } from '@/ui/kit';
import { MechPreview } from '@/ui/MechPreview';

/** Cosmetic shop. Prices come from the App Store; nothing sold affects fights. */
export default function Shop() {
  const shop = useShop();
  const { profile } = useProfile();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header title="Shop" />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={kit.note}>
          Looks and convenience only. Nothing here makes a machine stronger: every machine on the boards can be beaten by engineering.
        </Text>
        {shop.unlocks.supporter ? <Text style={styles.thanks}>Thank you for supporting Rusty Mechs!</Text> : null}

        {PRODUCTS.map((p) => (
          <View key={p.id} style={styles.card}>
            <Text style={styles.name}>{p.name}</Text>
            <Text style={styles.blurb}>{p.blurb}</Text>
            {p.paints ? (
              <View style={styles.previews}>
                {p.paints.map((paint) => <MechPreview key={paint} build={{ ...profile.build, paint }} size={72} />)}
              </View>
            ) : null}
            {p.includes ? <Text style={styles.includes}>Includes: {p.includes.map((id) => PRODUCTS.find((x) => x.id === id)?.name).join(', ')}</Text> : null}
            <BuyButton product={p} />
          </View>
        ))}

        {shop.message ? <Text style={styles.message} accessibilityLiveRegion="polite">{shop.message}</Text> : null}

        {shop.available ? (
          <Pressable accessibilityRole="button" onPress={shop.restore} disabled={shop.busy} hitSlop={8} style={styles.restore}>
            <Text style={styles.link}>Restore purchases</Text>
          </Pressable>
        ) : (
          <Text style={kit.note}>Purchases need a signed build from the App Store or TestFlight.</Text>
        )}
        {shop.devUnlockAll ? (
          <Pressable accessibilityRole="button" onPress={shop.devUnlockAll} hitSlop={8} style={styles.restore}>
            <Text style={styles.dev}>Development: preview everything unlocked</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function BuyButton({ product }: { product: Product }) {
  const shop = useShop();
  const owned = shop.owned.includes(product.id);
  const included = !owned && covered(product.id, shop.owned);
  // A bundle is pointless once everything it contains is owned.
  const bundleCovered = !!product.includes && product.includes.every((id) => expand(shop.owned).has(id)) && !owned;
  const price = shop.prices[product.id];

  if (owned || included) {
    return <Text style={styles.owned}>{owned ? 'Owned ✓' : 'Included ✓'}</Text>;
  }
  if (!shop.available) return <Text style={styles.unavailable}>Not available in this build</Text>;
  if (!price) return <ActivityIndicator color={UI.gold} style={styles.loading} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Buy ${product.name} for ${price}`}
      disabled={shop.busy}
      onPress={() => shop.buy(product.id)}
      style={({ pressed }) => [styles.buy, shop.busy && styles.busy, pressed && kit.pressed]}>
      <Text style={styles.buyText}>{price}</Text>
      {bundleCovered ? <Text style={styles.buyNote}>You already own everything in it</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.panelDark },
  body: { padding: 16, gap: 12 },
  thanks: { color: UI.gold, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  card: { gap: 6, padding: 14, borderRadius: 14, backgroundColor: UI.panel, borderWidth: 2, borderColor: UI.panelEdge },
  name: { color: UI.text, fontSize: 20, fontWeight: '900' },
  blurb: { color: UI.textDim, fontSize: 14, lineHeight: 19 },
  previews: { flexDirection: 'row', justifyContent: 'space-between' },
  includes: { color: UI.text, fontSize: 13, fontWeight: '700' },
  buy: { alignItems: 'center', marginTop: 4, paddingVertical: 11, borderRadius: 10, backgroundColor: UI.gold, borderWidth: 3, borderColor: UI.goldDark },
  busy: { opacity: 0.5 },
  buyText: { color: '#1d1a14', fontSize: 18, fontWeight: '900' },
  buyNote: { color: '#1d1a14', fontSize: 11 },
  owned: { color: '#7fe07a', fontSize: 16, fontWeight: '900', textAlign: 'center', marginTop: 4 },
  unavailable: { color: UI.textDim, fontSize: 14, textAlign: 'center', marginTop: 4 },
  loading: { marginTop: 8 },
  message: { color: UI.text, fontSize: 15, textAlign: 'center' },
  restore: { alignItems: 'center', paddingVertical: 6 },
  link: { color: UI.gold, fontSize: 15, fontWeight: '800' },
  dev: { color: UI.textDim, fontSize: 13, fontWeight: '700' },
});

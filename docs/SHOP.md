# Rusty Mechs shop

Four non-consumable purchases, cosmetic or convenience only ([catalog](../src/game/shop.ts), [App Store Connect table](../store/1.0/products.csv)). Nothing sold changes how a machine fights: rivals must be beatable by engineering alone.

| Product | ID | Unlocks |
| --- | --- | --- |
| Foundry Paints | `com.rustymechs.game.paints.foundry` | Paints 8–11 (navy, bone, plum, black iron) |
| Hazard Paints | `com.rustymechs.game.paints.hazard` | Paints 12–15 (teal, mustard, white enamel, hazard yellow) |
| Plan Workshop | `com.rustymechs.game.planslots` | 6 more Fight Plan preset slots (2 → 8) |
| Supporter Pack | `com.rustymechs.game.supporter` | All three above |

Paints 0–7 are free. Premium paints are visible to everyone: rivals' build codes carry the paint, and league opponents use all 16.

## Where it shows

- **Garage › Paint:** locked swatches show a padlock and open the Shop.
- **Fight Plan › Saved plans:** 2 slots free, a link to the Plan Workshop. Presets are local (`src/game/planPresets.ts`); only the active plan goes into the build code.
- **Settings › Open the shop**, with **Restore purchases** at the bottom of the Shop.

## Delivery

`modules/rusty-game-center/ios/RustyStoreModule.swift` is Rites Below's StoreKit 2 bridge renamed. `src/state/ShopProvider.tsx`:

- Caches owned product IDs on the device (`rusty.owned.v1`), so unlocks work offline and at launch before StoreKit answers.
- Reconciles at launch, on foreground, on `Transaction.updates` and after each purchase or restore. A verified receipt replaces the cache, so refunds remove unlocks. An unverified one only adds.
- Saves the unlocks before finishing transactions.
- A refunded paint that's currently fitted goes back to paint 0. Saved plans beyond the slot count are kept but hidden, and come back if the Workshop is restored.
- `buy` checks the product type and the displayed price, as in Rites Below.
- Development builds without StoreKit (Expo Go) show "Development: preview everything unlocked" to check the UI. Release builds don't.

## Sandbox checks

- Prices in two storefronts; a missing product; purchases restricted; cancel; offline launch with owned items.
- Buy each product; check the swatches and slots unlock immediately and after relaunch. Buy Supporter on a fresh account: all three show Included.
- Ask to Buy (pending) with the app open and closed.
- Restore on a second install. Refund each product in the sandbox and confirm the next foreground removes it (fitted premium paint resets to paint 0).
- VoiceOver on the Shop, swatches and plan slots; large text; small screens.

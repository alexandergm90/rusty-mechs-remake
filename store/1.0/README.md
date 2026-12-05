# Rusty Mechs · App Store Connect · 1.0

English (US) preparation folder, laid out like Rites Below's. Nothing here has been entered in App Store Connect yet: see [the release checklist](APPLE-STATUS.md).

## App record (proposed)

| Field | Value |
| --- | --- |
| Platform | iOS (iPhone only, `supportsTablet: false`) |
| Name | Rusty Mechs (check availability; App Store names are unique) |
| Primary language | English (US) |
| Bundle ID | `com.rustymechs.game` (placeholder: confirm it's free on your team, or change `ios.bundleIdentifier`) |
| SKU | RUSTYMECHS-IOS-001 (Apple locks it after creation) |
| Version | 1.0.0, matching `app.json` |
| Category | Games · Action, Strategy |
| Distribution | Free download with optional purchases, manual release after approval |
| Copyright | 2026 Charged Games |

The [English fields](en-US/) are paste-ready, one file per field, all within Apple's length limits (subtitle 28/30, keywords 98/100, promotional text 104/170). Support, marketing and privacy URLs reuse the Charged Games pages that Rites Below uses.

## Age rating (expected answers)

| Group | Answer and basis |
| --- | --- |
| Violence | Infrequent/mild cartoon or fantasy violence: robots punching and blasting each other, parts flying off. No people, no blood. |
| Competition | Yes: recurring Game Center leaderboards. No prizes or wagers. |
| Chance | No gambling, simulated gambling or loot boxes. Nothing random is sold. |
| Capabilities | No chat, user-generated content, browsing, location or ads. Machine names stay on the device; leaderboards show Game Center names. |
| Mature themes, sexuality, health | None |

If asked about in-app purchases: yes. Generative AI: no. Apple calculates the final rating (expect 9+).

## Purchases

[Four non-consumables](products.csv), cosmetic or convenience only, in line with the plan's fairness rule: nothing sold changes how a machine fights, so every leaderboard machine can be beaten by engineering. **The USD prices are proposals: approve or change them before creating the products.** No consumables, no subscriptions, no random rewards. Family Sharing is optional for non-consumables; decide before launch (it can be turned on later but not off).

Delivery details and sandbox checks: [docs/SHOP.md](../../docs/SHOP.md).

## Game Center

[Two leaderboards](leaderboards.csv): Best Round (default, all time) and Weekly League (recurring, starts on a Monday 00:00 UTC, 7 days). IDs must match `src/game/rankings.ts`. Device checks: [docs/GAME_CENTER.md](../../docs/GAME_CENTER.md).

## Privacy

Same practices as Rites Below: no analytics, ads, tracking or developer server. Saves, settings, plan presets, purchase unlocks and pending scores stay on the device; Apple handles payments and Game Center. Expected label: **Data Not Collected**. Add the [proposed section](privacy-policy-draft.md) to the public policy before release.

## Media (waits for the final part art)

Screenshots should show the Codex part art, so they're planned rather than made. iPhone only: the default slot is 1206 × 2622 (6.3" with Dynamic Island, like Rites Below), optional large set 1320 × 2868.

| # | Screen | Caption idea |
| --- | --- | --- |
| 1 | Arena, heavy hammer hit with sparks | You don't pilot it. You build it. |
| 2 | Garage mid part swap | Every part changes the machine |
| 3 | Fight Plan editor | Write the plan it fights by |
| 4 | Result card with reasons and fixes | Lose, understand, re-engineer |
| 5 | Weekly League ladder with the next opponent | A new gauntlet every week |
| 6 | Inspect Rival with the comparison | Challenge any machine on the boards |
| 7 | Arena in sudden death, walls closing | Fair fights, same rules for everyone |

Capture them from a TestFlight or development build on a 6.3" iPhone, then frame them with Rites Below's `store/1.0/frame-native.py` (Pillow) after renaming the inputs. An optional 15–30 s preview: one league round at 2× with game audio.

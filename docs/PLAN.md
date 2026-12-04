# Rusty Mechs: core game plan

A remake of the original Unity Rusty Mechs as a small offline iOS game. Players build a machine in the garage and write its **Fight Plan**. Battles are fully automated, so player skill is engineering and strategy. Weekly League rankings and rival challenges run on Game Center, with no servers of our own.

## Pillars

1. **The machine is the hero.** Every part you fit changes how it looks, both in the garage and in the arena.
2. **Lose, understand, re-engineer.** Every loss should have a readable cause, such as overheating, being out-ranged or a broken leg, and a fix the player can make in the garage.
3. **Identical conditions.** A fight is a pure function of `(build A, build B, seed)`. Challenging a rival's saved machine is fair because both sides run the same simulation.

## Core loop

Garage (fit parts, edit the Fight Plan) → Arena (watch the automated fight at 1×/2×) → result screen that explains why you won or lost → earn scrap and unlock parts → back to the garage. The league adds a reason to come back each week, and rivals add one more: "beat CopperFox's build."

## Systems

### 1. Deterministic battle simulation (`src/sim/`), built first, headless

- Fixed 20 Hz ticks, integer or fixed-point math only. Use a seeded PRNG (for example mulberry32) and never call `Math.random`, `Date` or floats whose results depend on order.
- Pure state: `simulate(a: Build, b: Build, seed) → { winner, ticks, events[] }`. The renderer only replays the `events` and interpolates. It never decides outcomes.
- Mechanics: HP per part (parts can break off: arms stop attacking, broken legs slow movement), **heat** (abilities add heat; at the cap the mech stalls and vents), stamina and range bands (close, mid, far), plus armor and knockback.
- Add Node scripts like Rites Below's `scripts/simulate.ts` and balance audits: round-robin every part combination, flag dominant builds, and check that a battle replays to identical events.

### 2. Parts catalog (`src/game/parts.ts`)

- Five slots: **hull, arms, core (cooling/power), legs, back (shield, booster, cannon)**, plus paint. Each slot has up to 64 parts, and IDs are **append-only forever**, because they live inside leaderboard build codes.
- Parts have no separate upgrade levels. A stronger version is a new part ID, so a rival's 64-bit code fully describes their machine.
- Each part defines stats, heat behavior, ability, sprite pieces and attachment points.

### 3. Fight Plan (`src/game/fightPlan.ts`)

This is the defining feature. Its v1 fields fit the build-code budget (see `src/game/buildCode.ts`):

| Field | Options |
| --- | --- |
| Stance | aggressive / balanced / defensive / counter |
| Preferred range | close / mid / far |
| Vent threshold | 50–100% heat in 8 steps |
| Ability priority | 6 orderings of the three ability slots |
| Low-HP rule | trigger at 25/40/55/70% HP → one of 8 actions (retreat, overclock, shield up, all-in, …) |

- "Different strategies against different opponents" is a local feature: saved plan presets the player picks per rival. Only the active build is encoded.
- 11 reserved bits are left for v2 (for example a second conditional rule). When they are used, bump `BUILD_VERSION`, keep decoding v1, and make older apps say "Update to challenge this machine."

### 4. Art and animation (`src/render/`)

- Same stack as Rites Below: **@shopify/react-native-skia** draws the arena in a `requestAnimationFrame` loop, with sprites cached as `SkPicture`s. React Native `Animated` handles UI motion, **expo-haptics** gives impact feedback, and **expo-audio** plays sound. Reanimated and Gesture Handler come with the template and can drive garage drag and rotate gestures.
- Mechs are rigs of independently animated parts on predefined attachment points: hull root → arm, leg, back sockets. Animation is procedural (bob, recoil, piston extend, limb swing), not frame sequences. This avoids the animation problems of the original Unity version.
- The same rig and assets render the garage (large) and the arena (small). Effects such as steam, sparks, hit flashes, screen shake, broken-off parts and heat glow are Skia particles driven by sim events.
- Pixel-art direction from the concept sheet, with slightly simpler production sprites.

### 5. Weekly League and rivals

- The **league gauntlet** is a ladder of seeded opponents generated from the week number, so everyone faces the same rounds each week. A run ends at the first loss. The score is the **highest round reached**.
- Boards (`src/game/rankings.ts`): `bestround` (all time) and `weekly` (recurring, Monday 00:00 UTC). Use the Game Center dashboard plus an in-app League screen with Global and Friends tabs.
- **Inspect Rival:** `gameCenter.entries(board, scope, …)` returns each entry with its 16-hex-digit build code (the score's `context`). Decode it, show the parts and plan, then **Challenge** runs `simulate(you, rival, fixedSeed)`. Rival challenges never submit scores, so they can't be farmed.
- Caveat: Game Center keeps the context of the player's best submission, so a rival's visible build is the one that set their best round. That is the right one to show.
- Friends tab: Apple asks for friends-list consent (`NSGKFriendListUsageDescription` is set). Handle `friendsDenied` with a short explanation.

### 6. Progression and saves

- Earn scrap from league runs and challenges, and unlock parts and paint. Save locally with AsyncStorage (same pattern as Rites Below's save queue: write first, then queue Game Center). There is no cloud save.

### 7. In-app purchases (later, after the core is fun)

- Port Rites Below's StoreKit 2 module (`modules/rites-game-center/ios/RitesStoreModule.swift`) once the core loop works.
- Keep the boards fair: sell **paint schemes and cosmetic part skins**, a supporter pack, and extra Fight Plan preset slots. Don't sell parts that raise stats, because a rival's machine must be beatable by engineering alone. Avoid random paid rewards (Apple requires disclosed odds).

## Milestones

1. **Sim core:** parts and Fight Plan types, `simulate()`, determinism and balance scripts. *Done when:* headless round-robins run and replays match byte for byte.
2. **Arena renderer:** part rig, event replay, effects, 1×/2× speed and pause.
3. **Garage:** slot picker, live preview, Fight Plan editor, saves.
4. **League:** weekly gauntlet, results screen with loss explanations, score submission with build codes.
5. **Rivals:** League screen (Global/Friends), Inspect Rival, Challenge.
6. **Feel:** audio, haptics, onboarding fight, accessibility (reduce motion).
7. **IAP and store:** cosmetics, store listing, screenshots, App Store Connect leaderboards, TestFlight.

## Open decisions

- Bundle ID `com.rustymechs.game` is a placeholder. Confirm that it's free on your Apple team.
- `supportsTablet` is `false` (phone-only portrait; no iPad screenshots needed). Flip it if you want iPad.
- Should the weekly gauntlet allow unlimited attempts (best one counts), or a fixed number per week?

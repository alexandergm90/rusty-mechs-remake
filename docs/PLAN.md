# Rusty Mechs: core game plan

A remake of the original Unity Rusty Mechs as a small offline iOS game. Players build a machine in the garage and write its **Fight Plan**. Battles are fully automated, so player skill is engineering and strategy. Weekly League rankings and rival challenges run on Game Center, with no servers of our own.

## Pillars

1. **The machine is the hero.** Every part you fit changes how it looks, both in the garage and in the arena.
2. **Lose, understand, re-engineer.** Every loss should have a readable cause, such as overheating, being out-ranged or a broken leg, and a fix the player can make in the garage.
3. **Identical conditions.** A fight is a pure function of `(build A, build B, seed)`. Challenging a rival's saved machine is fair because both sides run the same simulation.

## Core loop

Garage (fit parts, edit the Fight Plan) → Arena (watch the automated fight at 1×/2×) → result screen that explains why you won or lost → earn scrap and unlock parts → back to the garage. The league adds a reason to come back each week, and rivals add one more: "beat CopperFox's build."

## Systems

### 1. Deterministic battle simulation (`src/sim/`), done in milestone 1

- `simulate(left, right, seed, { record })` in `src/sim/simulate.ts` returns the winner (or a draw), the reason (`ko`, `doubleKo` or `timeout`), per-side stats for the results screen ("you overheated 3 times", "out of range for 40s"), and `events[]` for the renderer. With `record`, it also returns per-tick positions and heat.
- Fixed 20 Hz ticks, integer math only, and a seeded mulberry32 PRNG (`src/sim/rng.ts`) used only for damage variance and hit location.
- **Fairness:** both machines decide from the same snapshot each tick. Then self effects and attack rolls happen for both sides, then hits land, so the left side gets no first-move advantage. Mirror matches split 49.6% to the left.
- Mechanics:
  - HP for hull, arms, legs and back. Broken arms stop attacking, broken legs move at a third of their speed, and a broken back loses its ability.
  - Heat from abilities and movement. A machine vents voluntarily at its Fight Plan threshold (immobile, 3× cooling, down to 25%). Reaching the cap means a 3 s overheat stall. Only aggressive stances will fire a shot that overheats them.
  - Knockback scaled by leg stability (hooks pull), shields, dashes, coolant flushes, overclocks and repairs.
  - A machine holds its preferred range clamped to what its working weapons can reach. Without this clamp, a melee build set to "far" never fights.
  - **Sudden death:** arena walls close from 60 s to 75 s down to width 1000, and a 90 s timeout goes to the higher hull percentage.
- Scripts:
  - `npm run sim:check` checks byte-identical replays (forward and reverse order, with a frozen catalog), that recording doesn't change outcomes, that build codes round-trip into identical fights, invariants, mirror fairness, and a **golden replay hash** (`scripts/sim-golden.json`). Any change to how fights play out fails this check until you run `npm run sim:check -- --update-golden`. Mention it in the commit, because it changes how saved rival builds fight.
  - `npm run balance` runs about 16k fights between random builds on both sides and reports a score (win 1, draw 0.5) per part and per Fight Plan option, fight length, timeouts and overheats. It flags anything outside 42–58%.
- First-pass balance: average fight 25 s, 0.3% timeouts, 0.2% draws. Every part and plan option scores 41–58% except Guard Plate (59%, flagged). Overheats are rare (0.27 per fight) because the vent thresholds mostly prevent them. If heat should bite harder, raise ability heat or lower core cooling.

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

### 4. Art and animation (`src/render/`), arena done in milestone 2

- **Layers:**
  - `timeline.ts` turns a recorded `SimResult` into per-tick arrays (positions, heat, hull HP, broken limbs, vent and overheat status, distance walked).
  - `arena.ts` draws a whole frame from `(timeline, t)`: follow camera, parallax factory backdrop, crowd, end walls and closing press walls, mechs, effects and HUD.
  - `rig.ts` draws a mech.
  - All drawing goes through the small `Painter` interface (`painter.ts`). `skiaPainter.ts` implements it for the app, and `scripts/snapshot.ts` implements it with CanvasKit in Node.
  - `src/ui/ArenaView.tsx` runs a `requestAnimationFrame` loop that records each frame as an `SkPicture`, the same approach as Rites Below.
- **Replay only:** the renderer never decides outcomes. Because the whole fight is known up front, effects can start before their event: melee wind-ups begin 0.2 s before the hit, and mortar shells launch 0.5 s before they land. Steam and smoke spawn on a fixed time grid, and the camera averages past targets, so a paused frame never flickers.
- **Rig:** procedural parts on attachment points (hip height from the legs, shoulder, back socket, core window and vent from the hull), facing +x and mirrored for the right side. Animation covers walk cycles from distance walked, tread cleats, a punch / hammer swing / hook extend / gun recoil cycle, mortar recoil, booster flame, hit flash, overheat slump with a red visor, a core window that glows with heat, scorch marks below 65% hull, and a knock-out crumple. `rigAnchors()` exposes the attachment points for effects and future garage hotspots. `src/ui/MechPreview.tsx` already draws the same rig at garage scale.
- **Effects:** sparks and impact flashes scaled by damage, damage numbers (BLOCK for shielded hits), rivet tracers, mortar arcs and blasts, limbs flying off with gravity, shield plates, FLUSH / OVERCLOCK / repair callouts, venting steam, overheat smoke and glow, screen shake on heavy hits, a crowd that jumps on big hits, and READY / FIGHT! / SUDDEN DEATH / K.O. / TIME! banners.
- **HUD:** names, HP bars, the fight clock (red in sudden death), and two heat dials with each mech's vent threshold notch and HEAT / VENTING / OVERHEAT labels.
- **Snapshots:** `npm run snapshot -- --left 0 --right 1 --seed 7` writes PNG frames to `.snapshots/` (gitignored), using CanvasKit, the same Skia engine as the app. Use it to check rendering without a device.
- **Sprites:** every part piece (`hull/0/body`, `legs/1/upper`, …) can be a sprite drawn into the same box or bone the shapes use. Pieces without art fall back to the shapes, so art lands piece by piece. Paint stays live: panels drawn in key green become a mask the game tints with the paint scheme. The art is drawn in Codex to `docs/ART_SPEC.md` and imported with `npm run art:import`; `src/render/spriteStore.ts` loads it at startup.
- **Sound and haptics** (milestone 7): `src/render/cues.ts` turns a recorded fight's events into timed cues (bell, punches, hammer and mortar impacts, rivets, hooks, blocks, breaks, steam, overheat alarm, closing walls, crowd cheers, KO, win/lose sting), the same way effects are derived. Mortar launches play 0.5 s before the shell lands. The arena fires cues as playback passes them (`ArenaView` `onAdvance`), so pausing, 2× and Restart stay in sync. Your machine's heavy hits, broken parts, overheats and the KO add haptics, rate-limited. `src/services/sound.ts` keeps small pools of `expo-audio` players so repeats overlap; effects mix with the player's music and follow the silent switch.
- The 20 sounds are **procedural placeholders** from `npm run audio:synth` (`scripts/audio/synth.ts`, about 640 KB of WAV). Replace any file in `assets/audio/` with a real sound of the same name.

### 5. Garage (`src/app/index.tsx`, `src/render/garage.ts`), done in milestone 3

- **Stage:** an animated workshop drawn through the same `Painter` and rig as the arena: brick wall, window light shaft with drifting dust, banner, tool rack, a crane hook, and a turntable with scrolling hazard stripes. `src/ui/GarageView.tsx` runs the loop only while the screen is focused.
- **Part swaps:** the old part flies off and the new one drops onto its attachment point with a bounce, sparks and a little shake. The crane carries hulls and legs, a hull swap bursts steam, and paint sprays a mist. A haptic clank lands with the part. Swaps queue so rapid taps still read.
- **Flexes:** tap a part on the machine to see it work: arm attack, walking legs, a core heat pulse with steam, a hull wobble with glints, and back recoil, boost or shield. `drawMech` takes per-part offsets so the garage can move single parts.
- **Comparison:** each slot tab shows part cards with a live preview of your machine wearing that part, a blurb (`partInfo.ts`), and stats from `stats.ts` with ▲/▼ against the fitted part. A summary line shows load or overload, DPS, and whether heat is stable or how soon nonstop attacks overheat.
- **Fight Plan editor** (`src/app/plan.tsx`): stance, preferred range (with your weapon reach), vent threshold, ability priority reordering, and the low-hull rule. Each option explains itself in the same numbers the sim uses (`planInfo.ts`).
- **Saves:** `ProfileProvider` loads the machine from AsyncStorage once and writes every change back as its 16-hex build code (`profile.ts`). The layout waits for the load so the default machine never flashes.
- **Arena flow:** the garage's Weekly League button opens the league; Practice (`src/app/rivals.tsx`) fights the preset machines unscored. The arena fights with your saved machine and its result card offers Tune Fight Plan and Garage.

### 6. Weekly League and rivals

- The **league gauntlet** (`src/game/league.ts`, done in milestone 5) is a ladder of opponents generated from `(week, round)`, so everyone faces the same rounds each week. Weeks start Monday 00:00 UTC, like the recurring board.
  - **Opponents** come from `src/game/leaguePool.json`: 900 random machines ranked by score against a fixed benchmark field (`npm run league:pool`). Round 1 draws from the weakest 6–12%, and each round moves 9% up the ranking until the top band at round 11. Names, paint and the fight seed come from the same seeded RNG.
  - **League plating** (`simulate(..., { boost })`) scales the opponent's HP and damage: −30/−20/−10% for rounds 1–3 so a starter machine gets going, 0 for rounds 4–10, then +6% per round from round 11, so every run ends and high rounds mean something. Tiers: Scrapyard (1–3), Workshop (4–7), Foundry (8–10), Iron League (11+).
  - **Runs:** starting a run locks in the current machine (its build code). The first loss or draw ends it. The score is **rounds cleared**. Attempts are unlimited and the best run counts. Rounds you already beat this week can be skipped (resolved instantly), stopping at a loss.
  - **Verifiable:** a run is a pure function of `(week, build)`, so anyone can replay a leaderboard build code through the gauntlet and reach the same round.
  - **Curve** (`npm run league` prints a week's ladder and how far machines get): random builds clear a median of 3–4 rounds and the best of 400 random builds 10–12, varying week to week because each week's opponents favour different builds. The presets clear 2–11.
  - **Fixed per app version:** `sim:check` pins the opponents for two weeks in `scripts/sim-golden.json`. Regenerating the pool or changing the curve changes the current week for anyone who updates, so do it between seasons and run `sim:check -- --update-golden`.
  - **Results:** `src/game/explain.ts` turns a fight into a headline and up to four reasons with fixes (overheating → vent earlier or a Radiator Core, out-ranged → booster or longer weapon, inside a gun's minimum range, overload, armour soaking small hits, broken parts, venting, shields, timeouts, plating). The arena's result card shows them in league and practice.
  - **Scores:** each win that beats the week's or all-time best is saved locally first (`src/game/leagueSave.ts`, `LeagueProvider`), then queued to Game Center with the run's build code and the run's own week, so a fight that ends after the Monday reset never lands on the new week's board.
- Boards (`src/game/rankings.ts`): `bestround` (all time) and `weekly` (recurring, Monday 00:00 UTC). The in-app Leaderboards screen (`src/app/boards.tsx`, done in milestone 6) has This week / All time and Global / Friends filters, pages of 25 rows, your own rank pinned when it's off the page, and a button to the Game Center dashboard. Each row shows the machine that set the score and whether you've beaten it.
- **Inspect Rival** (`src/app/rival.tsx`): `gameCenter.entries(board, scope, …)` returns each entry with its 16-hex-digit build code (the score's `context`). The screen decodes it (`src/game/rivals.ts`) and shows the parts, the full Fight Plan, and hull, armour, DPS, reach, speed and heat against your garage machine. Codes from a newer app version (unknown build version or part IDs) say "update the app" instead of failing.
- **Challenge** fights your current garage machine against theirs on a seed fixed per rival build (`challengeSeed`), so the result is a pure function of the two machines: rerolling can't change it, only re-engineering. Coming back from the garage or Fight Plan starts a fresh fight with the new machine. The result card uses the same loss explanations as the league. Challenges never submit scores, so they can't be farmed; wins are remembered locally (`challenges` in the league save, last 200 rivals) and a win sticks.
- Without the native module (Expo Go, the simulator) development builds show sample rows built from the league pool, so the screens can be laid out; release builds explain that Game Center is unavailable.
- Caveat: Game Center keeps the context of the player's best submission, so a rival's visible build is the one that set their best round. That is the right one to show.
- Friends tab: Apple asks for friends-list consent (`NSGKFriendListUsageDescription` is set). Handle `friendsDenied` with a short explanation.

### Feel and accessibility (milestone 7)

- **Settings** (`src/app/settings.tsx`, `SettingsProvider`): machine name, sound effects, haptics, and motion (Like iOS / Reduced / Full). Values also live in `src/services/feel.ts` for code outside React (UI haptics in `kit.tsx`, sounds, the garage loop).
- **Reduce motion:** no screen shake in the arena or garage, the crowd doesn't jump, and screens fade instead of sliding. "Like iOS" follows the system setting live.
- **Onboarding:** the first launch redirects the garage to `src/app/welcome.tsx` (meet and name the machine), then a scripted first fight (`src/game/tutorial.ts`): the starter machine against Rustbucket on a fixed seed, a 20 s KO win with a vent and real damage. Five callouts pause the fight on its own events (it fights on its own, hull, the enemy's mortar, weapons firing, heat and venting). The result card sends the player into the garage. Settings can replay it.
- Buttons and part taps click and clank through the same sound service.

### 7. Progression and saves

- Earn scrap from league runs and challenges, and unlock parts and paint. Save locally with AsyncStorage (same pattern as Rites Below's save queue: write first, then queue Game Center). There is no cloud save.

### 8. In-app purchases (later, after the core is fun)

- Rites Below's StoreKit 2 module is ported as `modules/rusty-game-center/ios/RustyStoreModule.swift` (milestone 8). See [docs/SHOP.md](SHOP.md).
- Keep the boards fair: sell **paint schemes and cosmetic part skins**, a supporter pack, and extra Fight Plan preset slots. Don't sell parts that raise stats, because a rival's machine must be beatable by engineering alone. Avoid random paid rewards (Apple requires disclosed odds).

## Milestones

1. ✅ **Sim core** (done 2026-12-05): parts and Fight Plan types, `simulate()`, determinism and balance scripts. *Done when:* headless round-robins run and replays match byte for byte.
2. ✅ **Arena renderer** (done 2026-12-05): part rig, event replay, effects, 1×/2× speed and pause.
3. ✅ **Garage** (done 2026-12-05): animated workshop, part swaps and flexes, part comparison, Fight Plan editor, saves.
4. **Visual polish:** planned before the league because the look is what sells the game.
   - ✅ Sprite pipeline (done 2026-12-05): art spec and Codex prompts (`docs/ART_SPEC.md`), importer with background removal and paint masks, sprite drawing with shape fallback in app and snapshots.
   - Part art: drawn in Codex in the concept image's style (in progress, by you).
   - Then: effects, lighting and screen transitions tuned to the final art.
5. ✅ **League** (done 2026-12-05): weekly gauntlet with league plating, league screen, results with loss explanations and fixes, score submission with build codes.
6. ✅ **Rivals** (done 2026-12-05): Leaderboards screen (week/all time, Global/Friends), Inspect Rival, Challenge with remembered wins.
7. ✅ **Feel** (done 2026-12-05): fight sounds (procedural placeholders) and haptics synced to playback, settings with machine rename, reduce motion, welcome screen and a scripted tutorial fight.
8. **IAP and store** (code done 2026-12-05): StoreKit 2 module ported from Rites Below, four cosmetic non-consumables (two paint packs, Plan Workshop, Supporter Pack) with a Shop, paint locks and Fight Plan presets ([docs/SHOP.md](SHOP.md)); App Store listing, products, leaderboards, privacy draft and release checklist in [store/1.0](../store/1.0/README.md).
   - Still to do, with your accounts: EAS init, App Store Connect record, products and leaderboards, TestFlight, and screenshots once the part art lands ([checklist](../store/1.0/APPLE-STATUS.md)).

## Open decisions

- Bundle ID `com.rustymechs.game` is a placeholder. Confirm that it's free on your Apple team.
- `supportsTablet` is `false` (phone-only portrait; no iPad screenshots needed). Flip it if you want iPad.
- Weekly gauntlet attempts: unlimited, best run counts (chosen in milestone 5). A fixed number per week would make each run tense but punish experimenting.

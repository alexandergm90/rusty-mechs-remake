# Rusty Mechs

An offline, iOS-only remake of Rusty Mechs. You build a machine in the garage, program its Fight Plan, and watch fully automated side-view battles. Rankings are global and friends Weekly League boards on Game Center. Rivals' saved machines can be challenged with no server of our own.

- Expo SDK 58 (React Native 0.88) with Expo Router (`src/app/`)
- Skia for arena and garage rendering; expo-haptics, expo-audio and AsyncStorage for feel and saves
- Local Expo module `modules/rusty-game-center` (Swift, GameKit)

## Docs

- [docs/PLAN.md](docs/PLAN.md): the core game design and milestones
- [docs/GAME_CENTER.md](docs/GAME_CENTER.md): App Store Connect leaderboards and device testing
- [docs/ART_SPEC.md](docs/ART_SPEC.md): part art rules, Codex prompts and the import workflow

## Develop

The Game Center module needs a development build. In Expo Go it is simply absent.

```sh
npm install
npx eas-cli@latest build --platform ios --profile development   # once, then install on the device
npx expo start
```

Checks to run before calling a task done:

```sh
npm run typecheck
npm run lint
npm run sim:check   # battle determinism, fairness, golden replay hash and pinned league opponents
npx expo-doctor
```

`npm run balance` runs the round-robin balance audit for the battle sim (see docs/PLAN.md).
`npm run snapshot` renders arena frames to PNG in `.snapshots/` with CanvasKit, so you can check rendering without a device. Add `-- --scene garage --swap arms:1` (or `--flex core`) for garage animation frames.

`npm run league` prints this week's league gauntlet and how far machines get through it, for tuning the curve in `src/game/league.ts`. `npm run league:pool` regenerates the ranked opponent pool (about a minute). Add `--round N` to `npm run snapshot` to render a league round.

`npm run audio:synth` regenerates the placeholder sound effects in `assets/audio/`. Replace any WAV with a real sound of the same name.

`npm run art:import` turns PNGs in `art/incoming/` into part sprites (see docs/ART_SPEC.md).

`npm run typecheck` first regenerates Expo Router's route types (`scripts/route-types.js`), so it works on a fresh clone. Running `npx tsc --noEmit` directly needs `.expo/types` from an earlier `npm run typecheck` or `expo start`.

Add dependencies with `npx expo install <package>`. `ios/` is generated (Continuous Native Generation); configure native behavior in `app.json`.

## Release

Store listing, products, leaderboards and the release checklist are in [store/1.0](store/1.0/README.md); purchases are documented in [docs/SHOP.md](docs/SHOP.md).


`eas.json` uses remote app versions, and production builds auto-increment the build number. `.easignore` keeps `/store/` and IDE folders out of uploads.

```sh
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios
```

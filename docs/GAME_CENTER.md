# Rusty Mechs on Game Center

The local module `modules/rusty-game-center` (Swift, GameKit) is adapted from Rites Below. The JS bridge is `src/services/gameCenter.ts`.

- It authenticates silently at launch. Sign-in UI appears only after the player taps a Game Center control.
- **Improved over Rites Below:** a GameKit sign-in controller can be shown once. If the player dismisses it, the next tap re-runs authentication (`open()` returns `"requested"`), and the fresh sheet is presented if it arrives within 15 seconds. The player doesn't have to relaunch the app.
- For each player and board, it keeps the best unsent score with its build code in UserDefaults (`rusty.scores.<playerID>`). It retries on launch, on foreground and after each run. Expired weekly scores are dropped.
- A weekly score is posted only if Apple's current occurrence (`startDate + duration`) ends at the deadline the app computed. A wrong device clock can't post to the wrong week.
- Every score carries the machine's 64-bit build code as the leaderboard `context`. `entries()` returns it (as 16 hex digits) for each row, which powers Inspect Rival and Challenge with no server.

## Set up the Apple account

1. Register the explicit App ID `com.rustymechs.game` (or change `ios.bundleIdentifier` in `app.json` first) and enable **Game Center**. Create the app in App Store Connect.
2. Under the app's Game Center section, create the leaderboards below. Use **Best Score**, **High to Low** and **Integer**, with units "round" and "rounds". Make Best Round the default.
3. For the weekly board, choose a future first start on a Monday at 00:00 UTC, with duration and restart interval both 7 days.
4. Enable Game Center for the app version, attach both leaderboards and include them in review. Check that the provisioning profile has `com.apple.developer.game-center`. Regenerate old profiles after changing capabilities.

| Name | Leaderboard ID | Type and schedule |
| --- | --- | --- |
| Best Round | `com.rustymechs.game.bestround` | Classic, all time |
| Weekly League | `com.rustymechs.game.weekly` | Recurring, Monday 00:00 UTC, 7 days |

The IDs must match `src/game/rankings.ts`.

## Build and test on an iPhone

The module needs a development or signed build. In Expo Go, `gameCenter` is `null`.

```sh
npx eas-cli@latest login
npx eas-cli@latest init            # links the project and writes extra.eas.projectId
npx eas-cli@latest device:create
npx eas-cli@latest build --platform ios --profile development
```

After `eas init`, add `"ios": { "ascAppId": "<App Store Connect app ID>" }` to `submit.production` in `eas.json`. Game Center sandbox and production share one environment, so scores from testing can stay on the boards after launch.

- Decline sign-in, then tap Sign in on the Leaderboards screen again. The sheet should reappear without relaunching.
- Open a rival from the Leaderboards screen and challenge it. Its parts should match the machine that player used, and the result should be the same every time until you change your own machine.
- Finish a run offline, reconnect, foreground the app and confirm the score posts, including after a relaunch. Switch Game Center accounts and confirm pending scores stay with their owner.
- With two accounts, check the Global and Friends rows and confirm that each row's build code decodes to the machine that set that score.
- Deny friends access and confirm the Friends tab explains it instead of failing silently.

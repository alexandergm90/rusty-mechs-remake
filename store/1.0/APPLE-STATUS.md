# Release checklist

Nothing below has been done yet. Items marked **(you)** need your Apple or Expo account.

## Accounts and identifiers
- [ ] **(you)** Confirm the bundle ID `com.rustymechs.game` is free on your team, or change `ios.bundleIdentifier` in `app.json`.
- [ ] **(you)** Register the explicit App ID with **Game Center** and **In-App Purchase**.
- [ ] **(you)** `npx eas-cli@latest init` to link the Expo project (writes `extra.eas.projectId`), then commit `app.json`.
- [ ] **(you)** Create the app record in App Store Connect with the [proposed fields](README.md#app-record-proposed). Then add `"ios": { "ascAppId": "<app ID>" }` to `submit.production` in `eas.json`.

## Store content
- [ ] **(you)** Approve prices, then create the four [products](products.csv) with exact IDs, names, descriptions and review notes. A review screenshot of the Shop is needed for each.
- [ ] **(you)** Create the two [leaderboards](leaderboards.csv). The weekly board's first start must be a future Monday 00:00 UTC. Make Best Round the default.
- [ ] Paste the [English fields](en-US/), age rating answers and privacy label.
- [ ] Publish the [privacy section](privacy-policy-draft.md) on charged.games.
- [ ] Screenshots after the part art lands ([plan](README.md#media-waits-for-the-final-part-art)).

## Builds and testing
- [ ] **(you)** `npx eas-cli@latest build --platform ios --profile production`, then `npx eas-cli@latest submit --platform ios --latest` to upload to TestFlight.
- [ ] Internal TestFlight: run the [shop sandbox checks](../../docs/SHOP.md#sandbox-checks) and [Game Center checks](../../docs/GAME_CENTER.md).
- [ ] Play the tutorial, a league run, a rival challenge, and every setting (sound, haptics, reduce motion) on a real iPhone.
- [ ] `npx expo-doctor` clean.

## Submission
- [ ] Attach the four purchases and two leaderboards to version 1.0.0, enable Game Center for the version, select manual release, submit.

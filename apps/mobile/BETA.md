# Native device beta

The native app is not device-verified yet. This runbook is the shortest path to
a defensible internal beta. It does not claim a build exists until every box is
ticked.

## Prerequisites

- An Expo account and `eas-cli` (`npm install -g eas-cli`).
- Apple Developer and Google Play Console access for
  `com.trainercompanion.app`.
- `apps/mobile/eas.json` — development, preview and production profiles.
- The latest shipped tag is `v1.0.1`. The `v1.0.2` release candidate is prepared
  on `main`; tag it before the next store build and build from that tag.
- `apps/mobile/app.json` — version `1.0.2` in the candidate, iOS build number and
  Android version code still `1`. Raise both for every store upload.
- The App Group `group.com.trainercompanion.app` enabled for the iOS target and
  the Broadcast Upload Extension.

## Build and install

```sh
cd apps/mobile
eas login
eas build --profile preview --platform android
eas build --profile preview --platform ios
```

Install the preview build on each device. A development build is only for the
engineer who runs Metro:

```sh
eas build --profile development --platform android
npm --workspace @pt/mobile run start
```

## Device matrix

| Tier | Device | OS | Owner |
|---|---|---|---|
| Low Android | 4 GB RAM, 720p | current - 1 | |
| Mid Android | 6 GB RAM, 1080p | current | |
| OEM Android | One non-Pixel skin | current | |
| High Android | 8 GB+ RAM | current | |
| Small iPhone | SE-class | current | |
| Large iPhone | Max-class | current | |
| Tablet | iPad | current | |

## Gate (run on each device)

1. Fresh install → Today in under 2 s (p75 over five launches).
2. Scan an appraisal with Auto IV. Confirm the banner, a confident save, an
   ambiguous review and a permission-denied path.
3. Run the 200-screenshot accuracy gate with
   [`DEVICE_TESTS.md`](DEVICE_TESTS.md): 100 per platform, 50 EN + 50 JA.
   Record full-read, CP exact, IV exact, auto-save precision and p95 latency.
4. Deny notifications, then enable Daily reset in More → Settings. Confirm the
   permission prompt and the scheduled time. Change quiet hours to cover 00:00
   and confirm the reminder turns off.
5. Share a trainer card and a meetup card. Confirm the native share sheet opens
   and offers Files for both with the expected `.svg` name. For the meetup,
   choose Add to Calendar from the `.ics` and confirm the event imports.
6. Export a move file on the old phone and import it on the new phone. Confirm
   the summary, the confirmed replace and the Box count.
7. Open Chat and the Team Up board. Block a sender and a host; confirm the rows
   hide on this device and the report text copies. Confirm the public-relay
   disclosure is visible.
8. With two devices on different networks, set the same Supabase relay URL and
   publishable key, open the same room code, and exchange a message and a lobby
   join. Confirm reconnect and no duplicate join.
9. Background the app during Auto IV, revoke the screen-capture permission and
   confirm the app recovers without a low-confidence save.
10. Export JSON and CSV, then erase local data and confirm the catalogue still
    opens offline.

## Exit

- Gate thresholds met on every row of the matrix.
- No impossible save and false-save below 0.5% over the first 1,000 beta reads.
- Crash-free beta sessions at or above 99%.
- The web, engine and native bundle checks stay green.
- Every failure above is either fixed or written into the release notes as a
  known limitation.

## Known gaps before the first build

- The local workspace has not compiled the native OCR modules, but public CI
  compiles Android and the iOS simulator, including the Auto IV extension.
- The iOS Broadcast Upload Extension needs App Group signing in Xcode or EAS.
- No EAS project, build history or published update exists yet. There is no
  EAS CLI, Java, Android SDK or macOS host here, so no signed build was made.
- No Android or iOS device is connected. The 200-screen OCR gate and the
  reminder, share and Auto IV checks in this runbook are open.
- CI verify is green on `main`; the native Android compile passes. Run
  `npm run typecheck`, `npm test`, `npm run perf:native`, `npm run perf:budget`,
  `npm run e2e` and `npm run e2e:tabs` before a build.
- Store billing and push notifications are not configured.

# ADR 0003 — On-device OCR and no game-server access

- **Status:** Accepted
- **Date:** 14 December 2026
- **Deciders:** Project owner

## Context

The app reads appraisals to fill the box. A screenshot may contain a trainer
name, friend code or other personal details. Uploading it would create a
privacy, cost and abuse surface. The app is also an unofficial fan tool: a game
login, game API or automation would break the "no game-server access" promise
and risk account bans. The scanner must be trustworthy: a wrong CP or IV is
worse than no result.

The product needs two kinds of perception: still screenshots and the optional
Auto IV path that watches changed frames. Native platforms expose Vision
(iOS) and ML Kit (Android); the web has no such API.

## Decision

1. **Perception stays on the device.** `modules/vision-ocr` is a thin Expo
   module that returns normalised token boxes and luminance samples. It never
   uploads or stores the image. Web uses local Tesseract files in
   `apps/mobile/web/ocr`. Auto IV uses the same module's bridge: an Android
   `mediaProjection` foreground service and an iOS ReplayKit broadcast
   extension. Both queue a compact result; native code never mutates the box.
2. **The decision stays pure.** `packages/scanner` takes tokens, bars and
   profiles and returns a typed result: savable, or rejected with a reason.
   Ambiguous species, bars or level solutions return no result instead of a
   guess.
3. **No game-server access and no automation.** There is no game-account
   login or game API, no spoofing, no auto-transfer and no queue priority. The scanner reads pixels
   the user shows it. The only outbound services are the optional host session,
   Supabase auth/backup/relay and OCR profile refresh.
4. **The relay is messaging, not the game.** Chat, meetups and the Team Up board
   use an optional public Realtime channel. It carries user messages and cards,
   not game data, and the UI says it is public and not end-to-end encrypted.

## Consequences

- Screenshots and crops do not leave the device unless the user exports them.
  The data map records screenshots as device-only.
- Accuracy is a device problem, not a server problem. The 200-screen gate,
  per-device profiles and confidence floors are release work; the web and
  native paths can differ in latency but share the decision logic.
- There is no OCR bill and the core loop works offline. The cost is a larger
  native module and a web OCR runtime kept out of the startup precache.
- The app cannot offer live game data, remote raid queues or account features
  that depend on the game server. The roadmap says so rather than faking them.
- The relay is still a privacy boundary. It is public by design, the warning is
  shown wherever it is used, and private or end-to-end encrypted rooms are
  separate future work.

## Alternatives considered

- **Server-side OCR.** Rejected: uploads personal screens, adds a backend and a
  per-scan cost, and breaks the offline promise.
- **Game API or login.** Rejected: violates the product boundary and risks
  bans; the app is an unofficial companion, not a client.
- **Native OCR only.** Rejected: the web build would lose scanning. Tesseract
  runs locally and is kept out of the startup path.
- **Best-effort guessing when OCR is unclear.** Rejected: an impossible or
  wrong save damages the collection and the app's credibility.

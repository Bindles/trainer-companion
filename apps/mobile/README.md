# Trainer Companion mobile

Expo / React Native app. The shipping entry point is `index.js` (Metro). The
Vite harness exists so every screen can be reviewed in a browser; it is not the
shipping app.

## Run

```sh
npm --workspace @pt/mobile run web        # browser harness, port 3000
npm --workspace @pt/mobile run start      # Expo development build
```

The browser harness seeds a demo box into `localStorage`. The native app starts
empty and asks for a scan; it stores the collection in `user.db` and the
catalogue in `catalog.db`.

The latest release tag is `v1.1.1` on the public repository
[Bindles/trainer-companion](https://github.com/Bindles/trainer-companion). It is
the live web build (`index-Co9ZtVNy.js`, 17 December 2026). `v1.1.0` stays at
`d4d83c3` (`index-BAe6rBN1.js`). `BETA.md` lists what a signed native build
still needs.

The v1.1.1 patch fixes the storage retry loading race and trims the Pro screen
to the five working rows, removing four later-phase promises. The README's
"What was verified" section has the release gate numbers and live results.

The v1.1.0 parity pass adds local-first raid groups (`src/groups.ts`,
`components/raid-groups.tsx`), DM rooms and a local catch feed
(`src/catch-posts.ts`, components), favourite colour marks and Compare 2
(`src/favourite-marks.ts`, `components/compare-card.tsx`), raid flares
(`src/flare.ts`), the purification preview (`components/purification-card.tsx`)
and evolution data, tree and preview (`packages/engine/src/evolution.ts`,
`src/components/evolution.tsx`, `src/evolution-copy.ts`).

## Quick Find and first run

`src/search/quickFind.ts` builds a pure, offline index over the released forms,
raid bosses, events and the fixed page/action list; `screens/quick-find.tsx`
renders it as a modal from the ⌕ button on Today or ⌘K / Ctrl+K on web. Results
are grouped and de-duplicated by dex, exact names rank first, and navigation
switches tabs atomically (`openTab`) so a result never pushes into the wrong
stack. The index and ranking are covered by `test/quick-find.test.ts`.

`src/onboarding/gettingStarted.ts` derives the Today **Start here** card from the
local box, saved parties and trainer profile. It is progress, not a tour
counter: a step already true is never shown unchecked, and Hide is stored in
settings (`gettingStartedDismissed`).

A shell-level `AppErrorBoundary` keeps a render error from blanking the app; it
shows the message and a reset without touching the local repository.

## Trainer Network, Meetups and Team Up

`src/friends.ts` and `screens/friends.tsx` own the local raid circle: a shared
trainer card, a 100-trainer cap, search/team/favourite filters, inline editing
and suggestions from recent raid hosts. `src/meetups.ts` and
`screens/meetups.tsx` own local plans: strict date parsing, RSVP, in-place
editing (which clears the reminder and refreshes the room/poll title), a
30-minute reminder through `platform/notifications`, invite text and an ordinary
chat room whose poll starts with the host's RSVP and follows later changes.
`teamUp.ts` also derives the listings this device owns from restored board
messages, so withdrawal survives a reload. `src/teamUp.ts` filters the Raid Hub
board to open, recent, joinable lobby cards, stamps a host card with its room
code and resolves the live host card when this device has it.

All three are device-local. The circle and plans are sanitized settings rows,
not a server directory, and `portableCloudSettings` strips them from a backup;
a restore keeps whatever circle and plans the device already had. The board and
the meetup room use the same relay as Chat. A shipped build can set
`EXPO_PUBLIC_COMMUNITY_RELAY_URL` and `EXPO_PUBLIC_COMMUNITY_RELAY_KEY` once, so
users get cross-device rooms without creating a project; the free path is
limited on the device to 120 messages/hour, 20 new rooms/day and 12 Team Up
listings/day. A device can override it in **More → Settings → Cross-device
relay** with a project URL and publishable (public) key; no account or SQL is
needed. **Use local only** in that screen turns the community relay off as well.
The relay is a public broadcast channel, not a private archive, and the app
warns about that on Chat, Meetups and Team Up whenever a relay is configured. The Team Up board is
discovery, not a matchmaking queue.

## Automatic IV (default)

The scan chooser opens on **Automatic IV**, not screenshot import. Android uses
a one-frame `mediaProjection` foreground service triggered from a notification
action. iOS uses a ReplayKit Broadcast Upload Extension that posts a local
result banner. Both read only the appraisal frame on-device and both open the
normal review screen; screenshot import is the fallback.

Run `npm run build:auto-pack` from the repository root after a catalogue update,
then rebuild the native app. Android needs notification permission and one
screen-capture grant per session. The iOS Broadcast Upload Extension target and
App Group are created by `plugins/withAutoIvBroadcast.js` during prebuild; see
[`AUTO_IV.md`](AUTO_IV.md) for the generated settings and signing notes.

The web harness uses the real local Tesseract model for OCR; its capture edge can
be driven by a deterministic frame, and it shows the same banner in the confirm
screen.

## Optional account and cloud backup

Sign-in is optional. `src/auth/AuthProvider.tsx` signs in with Google first on
every platform, then Apple/GitHub, and a configured build's gate always offers
**Continue without an account** and a local dashboard preview. With no Supabase
values the account screen opens the local dashboard directly, and a session
probe that takes longer than three seconds stops showing a spinner instead of
blocking the screen.

The Supabase client is in the lazy `src/auth/loader.ts` chunk. The web loader
omits the React Native URL polyfill; native resolves `src/auth/loader.native.ts`,
which installs the polyfill before it loads the shared
`src/auth/supabase-client.ts`. Startup only probes the stored session key in
`src/auth/session.ts`; the client loads on a stored session or an account
action. The optional relay has its own
lazy client (`src/chat/relay-client.ts`) loaded from the device-stored endpoint;
signed-out Chat stays local until a relay is configured. `expo-linking`
now builds the native OAuth redirect (`expo-auth-session` was removed), and the
web service worker leaves the optional auth chunk out of its precache and
caches it on first use instead.

Cloud backup lives in `src/cloud/`. `Back up now` in **Account & sync**
uploads one manual `base64(gzip(JSON))` snapshot of the box, parties and portable
settings; restore replaces the box, parties and portable settings after confirmation. Scans, chat,
the raid circle, meetup plans, raid flares, raid groups, catch posts, Pro
status, box history, alert rules and OCR failures stay local and are not in
the payload. The SQL/RLS migration and setup steps
are in [`infra/supabase`](../../infra/supabase/README.md); without that project
the card points at the free local export.

## OCR accuracy gate

With the web harness running, open `/ocr-bench.html`. Choose a folder of real
appraisal screenshots and an optional labels JSON; the page reports CP exact and
off-by-one reads, species mix-ups, per-stat IV confusion, full exact reads,
auto-save precision/recall and timings. Files stay in the tab. See
[`AUTO_IV.md`](AUTO_IV.md#accuracy-gate) for the label format and the shared
native parity fixture.

## Web OCR assets

The browser Tesseract runtime is in `web/ocr`, not `public/`. It contains only
the two LSTM cores the app can select (SIMD and a scalar fallback), the English
and Japanese language packs and the worker: 11,427,007 bytes total. Vite uses
`web` as its `publicDir`, so `/ocr/*` works in the harness and the production
build copies the folder to `dist/ocr`. Expo copies `public/` into native
exports, so keeping the files outside it leaves native export and OTA artifacts
without OCR weight; the repository-root `.easignore` also excludes
`apps/mobile/web/` from EAS uploads. The service worker still excludes
`dist/ocr` from its precache. This `/ocr/*` serving path belongs to the Vite
harness, not the `web.bundler: metro` target in `app.json`. `eas.json` has build
profiles, but no EAS project is linked and no archive exists here, so the real
EAS/OTA artifact was not inspected.

## Platform resolution

- `src/db/index.native.ts` → `expo-sqlite`
- `src/db/index.web.ts` → persistent memory repository
- `src/native/ocr.native.ts` → `VisionOcr` native module
- `src/native/ocr.web.ts` → local Tesseract WASM with header-only OCR
- `src/screens/registry.tsx` → every screen imported eagerly (native)
- `src/screens/registry.web.tsx` → the two lazy screen chunks (browser)
- `src/data/catalogue.ts` → catalogue inlined in the Metro bundle (native)
- `src/data/catalogue.web.ts` → catalogue fetched as its own cached JSON asset
  with a `bundle.v1-<hash>.json.br` twin for hosts that serve brotli

Vite resolves `.web.tsx` / `.web.ts` before `.ts`, and aliases `react-native` to
`react-native-web`.

## Metro

`metro.config.js` resolves the unused Supabase Storage and Functions SDKs to
the two small CommonJS shims in `shims/` so the native bundle does not ship
them. `npm run smoke:supabase-shims` from the repository root resolves both
shim sets through the real Vite and Metro configs, loads them with
`createClient` and checks the auth and relay client setup without network. It
also retries relative `.js` specifiers
without their extension: the workspace packages use NodeNext-style specifiers
(`export * from './types.js'`
next to `types.ts`), which TypeScript and Vite rewrite and Metro does not.
Without that retry Metro fails on the first `@pt/engine` import.

Bundle the native app without a simulator to check the JS graph:

```sh
npx expo export --platform android          # release: one .hbc with every screen
npx expo export --platform android --dev    # development bundle, same graph
npm run perf:native                         # CI gate for Android/iOS HBC and JS sizes
```

`perf:native` runs both release exports for Android and iOS (Hermes bytecode
and `--no-bytecode` minified JS) and enforces the 4.26 MB / 3.16 MB native
budgets: the v1.1.1 release exports are Android 4,246,775 B HBC / 3,143,237 B
JS and iOS 4,234,047 B / 3,135,038 B (v1.1.0 was 4,249,681 / 3,148,774 B and
4,236,132 / 3,140,575 B). Each artifact has at least about 13 KB left. The
gate was raised from 3.82/2.76 for the two social screens, then to 4.09/2.97,
later to 4.22/3.06 for the community relay, to 4.24/3.06 for the PLAN-100 wave
1 features (Quick Find recents, no-result paths and the accessible UI fixes),
to 4.29/3.10 for box history, alert rules and party share pages, lowered to
4.16/3.06 after the Supabase shims, raised to 4.18/3.07 after v1.0.2, to
4.22/3.10 for the v1.1 local parity pass, and to 4.26/3.16 for the evolution
data and previews. The history is in the root README and ROADMAP. It is part of
the main CI verify job and needs no Android SDK or Xcode.

A Metro release bundle is a single file, so `import()` in it defers evaluation but
splits nothing; the screen split lives in `registry.web.tsx` and native imports
the barrels eagerly.

## Native OCR

The module lives in `modules/vision-ocr`. After changing it, rebuild the native
app (`npx expo prebuild --clean`, then `npx expo run:ios` or `run:android`). The
JS bridge returns tokens plus up to 120 luminance samples per appraisal bar; the
pure scanner code makes the decision and repairs rather than guessing. The auto path
uses the same module's `autoIv*` methods and is documented in
[`AUTO_IV.md`](AUTO_IV.md).

## Design rules enforced in code

- Optional Google-first login; no game server, and no network in the scanner.
- Auto IV is default; screenshot import is a fallback, never a requirement.
- No official sprites or artwork; type-coloured monograms and local screenshot
  crops only.
- An impossible CP/IV combination is rejected, never saved.
- Triage never proposes a lucky, shiny, best buddy, favourite, only copy, or a
  top-100 PvP spread for transfer.
- The party builder and local export are never entitlement-gated.

# Trainer Companion

An offline-first Pokémon GO companion for iOS and Android. Scan an appraisal
without a screenshot, keep a real collection, rank it for PvP, build a
six-Pokémon raid party for the lobby you are actually in, and see what is worth
doing in the next three hours — without a login, a game-server connection, or an
account.

> Unofficial fan-made tool. Not affiliated with, endorsed by, or sponsored by
> Nintendo, The Pokémon Company, or Niantic. No official artwork is used.

See [`ROADMAP.md`](ROADMAP.md) for the plan from v1.0 to v2.0, the release
gates and the next ten working days.

## What is in this repository

```
apps/mobile          Expo / React Native app, 18 routes + 4 modals, Vite preview harness
apps/admin           internal Next.js data-QA console with reviewable overrides
packages/engine      pure TypeScript: CP/IV maths, PvP ranks, party builder, triage, share codes
packages/data        ingest, normalise, validate, diff and publish versioned bundles
packages/scanner     pure screenshot pipeline: profiles, OCR text, bar quantisation, repair
modules/vision-ocr   native iOS Vision + Android ML Kit bridge and bar sampler
infra                generated SQLite DDL, CI, scheduled data-refresh workflow
scripts              bundle bench, free-tier audit, migration writer
```

The engine is deterministic and has no IO, clock or network access. It is shared
by the app, the admin console, the data pipeline and the share-code renderer, so
the party your friend opens is the party you built.

## Run it

```sh
npm install
npm test                 # builds the bundle, then 402 engine/scanner/mobile tests
npm run typecheck
npm run audit:free       # nine Pro rows, no paywalled scanner or party builder
```

### Find anything, start anywhere

**Quick Find** is one field over the whole app: species (English or Japanese
name, or a dex number such as `25`), raid bosses, events, every page and the
scan action. Open it from the ⌕ button on Today, or with **⌘K / Ctrl+K** in the
browser harness. Results are grouped, de-duplicated by species and ranked exact
name first; arrow keys move, Enter opens, Esc closes, and a result that belongs
to another tab switches tabs without losing the current route's URL. The index
is built from the bundled catalogue in memory, so it works offline and nothing
is uploaded.

A first-run **Start here** card on Today tracks three real steps — scan a
Pokémon, build a party, make the trainer card yours — and disappears once they
are done or the trainer hides it. It is derived from local state, so scanning
before opening Today never shows an unchecked step.

### Field Kit and event checklists

The **Field Kit** (`/tools`) keeps the between-battle jobs in one place without
adding tabs: Catch Check (CP → possible IVs for wild, raid and shadow
encounters), Hunt Board (shiny, hundo, lucky, XXL and XXS targets), Event
Checklists, Trade Shelf (a local LF/FT offer from wants and spares) and Search
Builder (a filter string for Pokémon GO's own search box). Each tool has a
reloadable `/tools/...` URL, appears in Quick Find, and shares the same local
box and catalogue as the core screens.

**Event Checklists** (`/tools/events`) turns Today's events into short lists
from the featured species, raids and bonuses. Catches already in the Box and
hunts marked found on the Hunt Board tick themselves off; raid and bonus tasks
are one-tap manual checks. Only manual checks are stored (bounded, sanitized
event/item keys, 400 max), live/paused/upcoming/ended comes from the same clock
as Today, and cloud backups strip checklist progress so restoring a snapshot
never overwrites the device's own checks. The screen adds a cockpit summary
(percent, active count, next countdown), All/Active/Upcoming filters,
collapsible event cards with phase pills and cleared badges, and progress on
the Field Kit card and Today's Events header.

### Auto IV (default scan mode)

Automatic IV is the default. It watches changed appraisal frames on-device,
shows each result as a local notification while Pokémon GO stays in front, and
saves high-confidence reads automatically. Ambiguous reads open the normal
confirm screen.

- **Android** — a `mediaProjection` foreground service keeps watching changed
  frames (about one OCR read per 1.1 s) and queues results for the app. No
  overlay, no accessibility service and no video recording. See
  [`apps/mobile/AUTO_IV.md`](apps/mobile/AUTO_IV.md).
- **iOS** — a ReplayKit Broadcast Upload Extension reads at most one frame every
  1.2 s, appends compact results to a coordinated App Group queue and posts a
  local banner. The extension target is generated during prebuild by
  `apps/mobile/plugins/withAutoIvBroadcast.js`; App Group signing is documented
  in the same file.
- **Web** — real Tesseract OCR over a screen/window shared once with
  `getDisplayMedia`; only the appraisal header is read, changed frames are
  processed continuously in about **112 ms** p50, and confident reads auto-save.

OCR language follows the app language and can switch automatically when a pass
sees the other script. Screen profiles can be refreshed over HTTPS without an
app update (validated, cached, offline fallback). An opt-in local failure queue
keeps at most 20 header crops plus OCR tokens for calibration; nothing is
uploaded. The browser accuracy gate now reports recommended confidence
thresholds and a reliability curve from labelled runs.

Manual screenshot import remains under **Photo import** as the fallback. `npm run build:auto-pack` regenerates the 1,623-form native solver pack
(207 KB) after a catalogue update. Frames are never stored or uploaded.

### Mobile (web preview harness)

```sh
npm --workspace @pt/mobile run web
# http://localhost:3000
```

The browser harness uses a persistent in-browser repository seeded with a demo
box. The shipping native app uses `expo-sqlite`; the screens talk to the same
repository interface and cannot tell which one is underneath.

Each web save is a revision compare-and-swap in IndexedDB. If another tab has
already saved a newer revision, this tab reloads that snapshot instead of
overwriting it (and says so in a notice). A failed IndexedDB write leaves a
per-tab dirty fallback, so two tabs can fail without deleting each other's
unsaved edit; the newest fallback is migrated on the next load. A stale or
conflicting edit is retained and reported rather than silently deleted, and
the browser test covers two failing tabs and concurrent saves.

Native development builds:

```sh
npm --workspace @pt/mobile run start
# then press i / a for an Expo development build
```

Native OCR is in `modules/vision-ocr` and requires Xcode or Android SDK (or EAS
Build). It has not been compiled in this workspace; see “What was verified”.

### Accounts and dashboard

Authentication is optional. The free core loop, local box, scans, parties and
exports work signed out; an account adds identity, one-tap Google/Apple/GitHub
sign-in, manual cloud backup and a personal dashboard computed from the local
collection.

The Supabase client and the URL polyfill live in the lazy `auth/loader.ts`
chunk, never in the startup entry. Startup only reads the stored session key
(`auth/session.ts`); the client loads only for a stored session or an account
action. Signed-out Chat stays on its local relay. The service worker does not precache the loader chunk,
so a user who never signs in does not download the Supabase client; if they do
use it once, it is cached on demand for later offline restores. Without
Supabase values no loader is requested at all.

**Provider setup (Supabase):**

1. Create a Supabase project and copy its public URL and publishable (or anon)
   key.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in
   `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. These
   are public client values; never put the service-role key in the app.
3. In Supabase, enable Google, Apple and/or GitHub under
   **Authentication → Providers** and add each provider's own client
   credentials.
4. Under **Authentication → URL Configuration → Redirect URLs**, allow
   `http://localhost:3000/account` for the web harness, the deployed web
   origin's `/account`, and `trainercompanion://auth/callback` for a native
   development build.
5. Restart the app dev server after changing `.env`.

Signing in writes the account's name and handle into a still-default local
trainer profile automatically, so the one-tap provider flow never asks for a
second form. A name or handle the trainer already edited is left alone, and the
box, scans and parties remain on the device unless the trainer explicitly saves
a cloud backup.

Sessions are persisted in the OS keychain on native (chunked below SecureStore's
per-value ceiling, with a best-effort fallback to an in-memory session) and in
origin-scoped localStorage on web. Chunk cleanup sweeps the bounded chunk range,
so a process killed mid-write cannot leave a bearer token behind, and native
token refresh pauses and resumes with app foreground state. Native OAuth carries
the Supabase PKCE flow
id through the browser round trip so its verifier slot is matched explicitly;
the callback also accepts an `sb_flow_id` query if the project uses Supabase's
experimental redirect flag, and handles the implicit-flow token fragment.
Without keys, the account screen opens the local dashboard directly instead of
showing a gate that looks mandatory; a configured build still offers
**Continue without an account**.

The dashboard shows collection counts, PvP top-100 count, shiny/lucky/shadow
counts, type mix, recent scans, saved parties and local storage size. The
dashboard itself is computed on the device. **Signing in does not upload the
box or sync between devices.**

### Cloud backup (optional account)

A signed-in trainer can tap **Back up now** in **Account & sync** to save one manual
snapshot of the box, saved parties and portable trainer settings. Restore
replaces the box, parties and portable settings after a confirmation. Scans, chat, the local raid
circle (other people's trainer codes), the OCR failure queue and Pro status are
not part of the snapshot; they remain in their local stores. The snapshot is stored in Supabase as an immutable per-user row
protected by row-level security; no anonymous key can read it, and a database
trigger keeps only the five newest rows per user. The account panel offers
**Delete all backups** and **Sign out on every device**. Manual backup is not
plan-gated; automatic background sync is a separate Pro phase-2 item.

Apply `infra/supabase/migrations/0001_trainer_backups.sql` to the same Supabase
project used for sign-in, then follow `infra/supabase/README.md` for the
two-account isolation check. Without Supabase values the card explains that
cloud backup is unavailable and local JSON/CSV export stays free. Automatic
background sync is not enabled, and self-serve account deletion still needs a
server-side admin key; the account panel routes deletion requests to support
rather than pretending a client can delete the identity.

### Chat, raid teams and trades

Chat is a local-first sixth tab. Messages, rooms, reactions and structured
raid/trade/poll cards are stored in the same local repository as the box, so
they survive reloads and work signed out. The **More** screen splits into
**Profile | Customize | Settings**: Profile owns the trainer card and chat
identity; Customize owns the chat accent, bubble style, density, presence and
typing toggles, quick reactions and new-room/raid defaults.

Live delivery uses a relay, not a cloud archive. With Supabase environment
variables configured, the app joins a project-wide Realtime broadcast channel;
without them, browser tabs on the same device sync through `BroadcastChannel`.
The local store remains authoritative. The relay is public to the configured
project and is not end-to-end encrypted, so it is not a private group chat.

Room codes are real join keys, not only local lookup shortcuts. A code derives a
deterministic room ID, so another device can open the same room without a server
allocating IDs. A `code-hello` / `code-sync` handshake asks an online peer for
the room name, kind and the latest 30 messages. That handshake travels over the
same public project channel, so recent messages are visible to project relay
listeners; it is not private messaging. With no relay configured, the UI says
**local-only** and the code opens a room in the current browser only.

A raid card is a small lobby, not just a post. The host’s trainer code, start
time and slots travel with it; participants join from the card, mark themselves
ready, and the host moves it from **open** to **raiding** to **complete** from
the same card. Tapping the host’s code copies it, and after the raid it can be
saved into the local **Raid circle** — names and codes kept on this device, with
a shortcut back to the room you shared. Invites can be pasted whole into
**Raid Hub → Join**, or opened as `/join/ABC123` on web: the room opens and the
host’s trainer code is copied in one step when their card is already present.
The circle is never uploaded (cloud backups explicitly exclude it), and the hub
lists recent raid cards as history.

Hosting is one tap: **Host now** in the Raid Hub creates a lobby for the
selected boss with the current slots/start and copies an invite that carries the
room code. A trainer code is optional — without one the invite points joiners at
the room for it — while a partially typed code is refused so a broken code never
travels. Lobby join and ready events carry explicit intent and are re-asserted
when the relay reconnects, so a replayed or delayed event cannot toggle a member
out and a join made while offline still reaches the host.

### PvP planner

The **Battle** tab is a three-part planner over the bundled cup rotation and the
local box.

- **Team (Pro, `cup_team_builder`):** ranks the eligible box against the cup’s
top-20 meta, searches combinations of three under the species clause, and offers
three plans sorted by projected coverage, hard losses, weighted margin and dust.
Loading a plan fills the three slots; each slot shows its IV spread, level, CP,
cup rank, suggested role (lead / safe swap / closer), a threat board of the best
answer to every meta opponent, shared-weakness pressure from the type chart, and
total build dust. Teams save into device-local settings per cup, reload, delete
and copy as text. A dust toggle limits both the plan search and the candidate
list to what the trainer can afford.
- **IV Lab (free):** any released species at Great, Ultra or Master caps. Every
legal spread is listed by rank with level, CP, stat product and dust from a
chosen start level; the trainer’s own spreads are highlighted. A three-field
lookup returns the exact rank, percentile, level, CP and cost for any 0–15 IV
spread, or says the spread cannot reach the cap. This is the full 4,096-spread
ranking, not a top-100 teaser. Each Pokémon's detail page opens the lab on that
species, at the league where it ranks best, with its own IVs already looked up.
Back from that lab pops to the planner root, not to the tab the Pokémon came from.
- **Candidates (free):** the ranked, budget-aware box list with best legal
moveset, build dust and a tap-through to per-opponent projections.

Everything is computed locally from the bundle and the local box; there is no
matchmaking, opponent lookup or uploaded team. Coverage, roles and weaknesses are
heuristics over the projection described under **What was not verified**.

### Raid intel and upgrade budgets

The boss screen answers the questions companion apps are installed for, from
the same bundled catalogue, offline and deterministically:

- **Top counters in the game** — the best twelve attackers for that boss,
  independent of your box: level 40, perfect IVs, best legal moveset and the
  lobby's Party Power/weather bonuses, ranked by cycle DPS with TDO bounded by
  the boss's worst moveset. Megas, primals and shadows are ranked as their own
  entries and labelled; TTW is one raider's time before relobbies and TDO is
  shown beside it. Five show by default; the rest are one tap away. Max Battles
  show neither a counter ranking nor the party builder, because the bundle has
  no Dynamax eligibility data and recommending a Pokémon that cannot be brought
  would be worse than none.
- **Raid catch CP** — the level 20 and weather-boosted level 25 CP ranges with
  the catch floor (10/10/10, or 6/6/6 for Shadow Raids), using the species
  actually caught (a mega raid awards the base form); Max Battles show that
  there is no catch.
- **Team type coverage** — the eighteen attacking types the party's moves hit
  super-effectively, the gaps, and shared weaknesses by count.
- **Power-up budget** — on any box Pokémon, pick level 40, 45 or 50 and see the
  dust, candy and XL from the current level, the CP reached and the number of
  power-ups, with shadow multipliers included.

Counter rankings, CP ranges and coverage come from the same damage and CP maths
as the party builder and IV Lab, so a number can only be argued with in one
place.

### Admin console

```sh
npm --workspace @pt/admin run dev
# http://localhost:3001
```

Static export: `npm --workspace @pt/admin run build`.

## Data

The committed bundle combines real upstream data with a curated sample rotation:

- **PvPoke gamemaster** — released forms, legal moves, PvP rankings.
- **PokeMiners game masters** — exact CPMs, PvE move stats, upgrade costs.
- **PokeAPI** — Japanese species names.
- **PvPoke rankings** — cup meta top 20.
- **Bosses, events and cups** — curated sample dates in this build. They are not
  a live game feed, and the app labels them as a sample rotation on Today, Raids,
  Battle, event detail and Data.

Current bundle: **1,623 forms, 301 moves, 33 raid bosses, 6 events, 5 cups,
659 KB raw / 83 KB gzipped / 61 KiB brotli** (enforced budgets: 100 KiB
gzipped, 70 KiB for the brotli web payload; 6 MB hard ceiling).

`npm run perf:budget` gates these numbers in CI: 400 KiB total app JS (372.5
KiB now; the lazy OCR runtime under `dist/ocr` and the optional auth chunk are
separate from startup), a 384 KiB largest chunk, the 100 KiB catalogue and its
70 KiB brotli payload, 230 KiB of app JS and 300 KiB including the catalogue
before the first screen, a 500 ms p95 budget for a 30-screenshot scan batch and
the two-layout OCR activity path, the 150 ms/1.5 s engine budgets, and the rest
of the measured startup budget in
`scripts/performance-budgets.ts`. The startup half comes from
`scripts/measure-startup.ts`, which runs the production build in headless
Chromium at 1.6 Mbps, 150 ms RTT and 4× CPU: cold first paint, the app JS and
brotli catalogue it transfers, then a repeat visit, which must download
neither. CI installs the browser with `npx playwright install --with-deps
chromium`; a local run without one reports that check as skipped. Raise a
budget only in the same change that needs the extra weight.

Screens load in two lazy chunks (`apps/mobile/src/screens/group-collection.ts`
and `group-rest.ts`), so startup parses the shell and Today only — 206.8 KiB of
the 372.5 KiB total gzip (which includes the service worker and optional auth) — and
fetches the catalogue as a separate payload. The collection chunk (Box, planner, IV Lab, 24.8 KiB) is fetched the
first time one of those routes renders, and
everything else (raids, chat, settings, account, data, scans, types, dex entry,
66.6 KiB) the first time one of those does. Both are kept after the first
open. Five tab-sized groups shipped 386.1 KiB total for the same screens: each
lazy boundary costs ~2.6 KiB gzip, so the split is drawn where it buys the most
speed for the least weight. The IV Lab materialises only the rows it draws plus
the rank of the spread being looked up (`rankedSpreadPage`, 25 rows by default):
11 KiB retained instead of the 3.0 MiB a full 4,096-row list held.

The catalogue is not in the entry either. `apps/mobile/assets/bundle.v1.json`
ships as its own content-hashed asset (a `?url` import in
`src/data/catalogue.web.ts`), next to a `bundle.v1-<hash>.json.br` twin from
`plugins/cataloguePayload.ts`. A host that serves precompressed variants answers
the JSON URL with `Content-Encoding: br`: 60.6 KiB on the wire against 83.3 KiB
gzipped, decoded natively by the browser. (Browsers have no brotli
`DecompressionStream`, so decoding in app code would need a wasm decoder bigger
than the saving.) The service worker precaches the JSON URL, so a repeat visit
fetches nothing; native keeps the JSON inlined in the Metro bundle.

Tabs start their chunk on press-down, and the shell warms both chunks while the
browser is idle (`preloadScreenChunk` / `warmScreenChunks` in
`screens/registry.web.tsx`). The chunk request starts ~84 ms after touch-down,
and an import of an already warmed chunk resolves in 0 ms. The registry does not
use `React.lazy`: that suspends on the first render even when the module is
already in memory, costing a fallback commit and a second render. The wrapper
keeps the evaluated module and renders the screen directly, so a warmed tab
mounts in one commit with no “Loading…” frame.

Measured on the 1.6 Mbps / 4× CPU profile, first open of More: with the service
worker precache populated and the shell idle, warm ~0.19 s median (161–445 ms
over three runs) against ~0.53 s with `React.lazy`; a not-yet-warmed chunk still
costs ~0.5 s (fetch from cache, evaluation and its fallback pass). With no
precache, warm/cold was ~0.26 s vs ~0.97 s, against ~0.55 s vs ~1.06 s before.
Native resolves the eager registry, where both preload hooks are no-ops.

The web build also emits `apps/mobile/dist/sw.js` (from `plugins/serviceWorker.ts`):
it precaches `index.html`, the catalogue JSON and the 8 app scripts — everything
except the OCR runtime, the optional auth chunk and the `.br` host variant —
and answers navigations and those assets from cache. The auth chunk is cached
on first use instead, so a stored session can still restore offline. On the
same throttled profile the first visit paints in ~1.6–1.9 s and transfers 206.8 KiB of app JS plus the 60.6 KiB brotli
catalogue; a repeat visit paints in ~0.3 s with 0 KiB from the network. The worker registers only in the production web build, after `load`,
so it costs the first paint nothing and never caches the Vite dev server. A new
build changes the precache version, and the old cache is dropped on activate.

The browser OCR runtime is not in `public/`. It lives in
`apps/mobile/web/ocr` (10.9 MiB / 11.4 MB total): the SIMD LSTM core, the
scalar LSTM fallback for browsers without SIMD, the English and Japanese data
packs, and the Tesseract worker. Vite serves it from its `publicDir` in
development and copies it to `dist/ocr` for production, where the service worker
leaves it out of the precache. Expo copies a project's `public/` folder into a
native export, so keeping these files elsewhere means `expo export` contains no
OCR payload, and the repository-root `.easignore` excludes `apps/mobile/web/`
from EAS native/OTA uploads as well. This OCR serving path is the Vite web
harness; the `app.json` Expo web bundler is not the shipping web target. No EAS
project or archive exists in this workspace, so the EAS/OTA archive itself was
not inspected.

The split is web-only. `npx expo export --platform android` bundles the whole app
into one Hermes `.hbc` (about 3.6 MiB / 3.81 MB; 896 modules): Metro cannot split a release bundle, so
`import()` there defers evaluation rather than download. Native still resolves
`screens/registry.tsx` (eager), while the optional auth client in
`auth/loader.ts` is a deferred require and is not evaluated unless a stored
session or the account screen needs it. Supabase and the URL polyfill are
still inside that `.hbc`, so native gets only the 21 modules / ~52 KiB saved by
replacing `expo-auth-session` with `expo-linking`, not the web's 62.5 KiB lazy
chunk. Web resolves
`screens/registry.web.tsx` (lazy), which keeps Expo's dev-server async bundles —
the path with a history of Android breakage — out of the shipped app.

`npm run perf:native` gates the native bundle in CI. For both Android and iOS
it exports the release twice — once as Hermes bytecode and once as minified JS
with `--no-bytecode` — and fails if any artifact exceeds its 3.82 MB / 2.76 MB
budget. The caps are the measured current artifacts plus a few KB of platform
jitter, rounded up to 0.01 MB. The 3.79/2.73 gate was raised deliberately for
Quick Find and the Start here card (+26 KB HBC / +22 KB JS), and the H1
onboarding work fits in the same 3.82/2.76 caps; the issue's
3.78/2.66 were the older measured baseline, and the current JS export is above
both older figures. The check runs in the main CI verify job, so a new
dependency cannot silently become 13% of native JS.


`packages/data/out/meta.json` carries build time, per-source freshness and the
sample-rotation flag. `packages/data/scripts/ingest.ts` refreshes forms, moves,
names and rankings; the scheduled workflow uploads a bundle artifact and never
deploys on its own. When the bundle is older than six hours the app pauses live
countdowns and “you can beat it” claims; the cached rotation stays visible and
labelled as paused.

## Product boundaries

- **Free and complete:** unlimited scanning, box and dex, IVs and PvP ranks,
  the IV lab (every legal spread, rank, level, CP and build cost for any species,
  plus a rank lookup for any 0–15 IV spread), keep/trash with reasons, the full
  party builder with every lobby config, Today, raid rotation, cups, local
  JSON/CSV export, party share codes.
- **Pro, $3.99/mo or $24.99/yr:** automatic cloud sync (phase 2), box history,
  power-up optimiser, hosted party pages, friend trade matching (phase 2),
  custom alert rules, cup team builder, widgets/Live Activity, early access.
  Exactly nine rows. Manual backup/restore is free with a signed-in account;
  automatic background sync is not part of this build.
- **Never:** queue priority, paywalled accuracy, paywalled scanning, a paywalled
  party builder, or ads during a live event.

No account is needed for the core loop. Optional Google sign-in adds a trainer
identity, dashboard and manual cloud backup; a manual cloud backup is the only
path that uploads box data, and only when the trainer taps it. Screenshots,
scans and the raid circle stay on the device unless the user exports them, and
cloud backup excludes them. Chat has its own project-relay disclosure when
Supabase is configured.
There is no game-server access anywhere in the code; the scanner is a local
pixel/text pipeline and never guesses an impossible CP/IV combination.

## What was verified

- 402 offline tests across 56 files, including known CP values, OCR text/bar sampling,
  2,000-box party p95 against a 150 ms gate (timing-sensitive on a loaded
  machine), 1,000 share-code round trips, a real six-Pokémon party
  with the longest live form/move ids under the 400-character SMS limit, PvP rank
  sanity (Azumarill `0/15/15` at L45.5), triage guardrails, OAuth callback parsing,
  profile mapping, UTF-8-safe secure-storage chunking, interrupted-write cleanup,
  unread counting, per-room read markers, archived-room sectioning, card builders,
  room-list card previews, live message/room/card merges, deterministic code-room
  mapping, applying a host code-sync, rejecting unknown-room relay messages,
  invite parsing (bare code, full invite, `/join` link, 12-digit trainer code),
  lobby member/ready/status merges, idempotent lobby join/ready intents (a
  replayed delta cannot toggle a member out), relay validation of the new card
  fields, account-profile seeding that never overwrites an edited name or
  handle and waits for the saved settings to load, raid-circle sanitising, the
  recent-message handshake window, cup-meta
  resolution, distinct team roles, shared-weakness thresholds, species-clause
  team planning, dust ceilings, and saved cup-team sanitising.
- Scanner coverage: bar quantisation/noise, iOS and Japanese tokens,
  impossible-combination rejection, repair when bars are missing, detail-screen
  refusal, a 30-screenshot resumable batch, and a source scan for network imports.
- Browser OCR battle test: 60 generated screens from 750×1334 to 1440×3200,
  both layouts, JPEG/blur/low contrast. CP, species, IVs and savable were **100%**
  (60/60); p50 **112 ms**, p95 **147 ms**.
- OCR text normalisation (euro/GP → CP), CP range parsing, 240-sample
  colour-aware bar sampling (dim saturated fill recovery and a one-hot-pixel
  guard), the tiny CP-strip digit classifier (98.63% Noto Sans, 98.82%
  Montserrat, 99.80% Open Sans cross-font held-out accuracy), automatic
  language switching, HTTPS profile caching/downgrade rejection, the bounded
  failure queue/export, calibration threshold recommendations with a
  reliability curve, the cloud backup codec/client merge, OAuth cancellation
  handling, the serialized repository write lock, and the portable-only restore path
  that leaves a full local scan/chat window and entitlement intact. Four opt-in
  local Supabase integration tests additionally exercise RLS, two-user isolation,
  backup/restore and global sign-out against real Auth/PostgREST/Postgres.
- Web OCR payload audit: 11,427,007 bytes across two LSTM cores, two language
  packs and the worker (down from 29 MB). Chromium loaded only
  `tesseract-core-simd-lstm.wasm.js`; forcing SIMD validation off loaded only
  `tesseract-core-lstm.wasm.js`. Both runs completed recognition with no page
  errors. An Android `expo export` contained only the Hermes bundle and
  metadata, with no OCR, Tesseract or language-pack files, and the no-env web
  build opens Account directly on the local dashboard.
- Native bundle gate: `npm run perf:native` exported Android **3,815,746-byte**
  HBC / **2,756,468-byte** JS and iOS **3,804,294-byte** HBC /
  **2,748,422-byte** JS, all under the 3.82/2.76 MB caps. A synthetic 13%
  increase in either artifact failed as expected.
- Quick Find: 21 tests (14 ranking tests over the real bundle — English and
  Japanese names, dex numbers, exact-over-prefix ordering, multi-word forms,
  species de-duplication, raid/event results, limits and no-match — and 7
  destination mappings), plus 14 route-path/deep-link round-trip tests and a
  browser pass:
  ⌘K opened it from a boss page, typing `pikachu` returned the species, its
  tier-1 raid and the Spotlight Hour, ArrowDown moved, Enter opened the raid,
  Esc closed, and the URL stayed on `/boss/...` instead of being rewritten to
  the tab root. A modal opened from a linked route restores that route's URL on
  close; an in-session screen restores its tab root (never `/`).
- First-run checklist: three progress tests plus a browser pass showing the
  derived 1/3 state (the demo box counts as a scan) and a persisted Hide. Quick
  Find is in the Today, Dex, Raids, Battle and More headers; Box keeps its own
  collection search and Chat its room-code search, so those headers stay
  uncrowded at 320 px.
- Shell error boundary: a screen render error now shows a selectable message
  and a Try again reset instead of a blank page. The boundary itself was not
  triggered in the browser pass.
- Field Kit and event checklists: 8 model tests and 14 Field Kit screen tests
  cover auto-completed catches, Hunt Board hunts, manual checks, the 400-key
  cap, stale/offline status and backup stripping. The deployed preview rendered
  the checklist, kept a manual check across a reload, and matched Today's two
  LIVE PAUSED / two UPCOMING statuses. Web JS stayed at 398.3/400 KiB gzip with
  9/9 budgets passing.
- Bundle validation: every form/move/boss/event/cup reference resolves.
- Mobile typecheck and Vite production build; admin typecheck and static export.
- Free-tier audit: nine Pro rows, no paywall in scanning or the party builder,
  local export unconditional.

## What was not verified

- **A human tap on the deployed event checklist was not observed.** The preview
  automation delivered no pointer or key events, so interaction was driven with
  DOM clicks; the handler, persistence, filters, collapse state and
  accessibility attributes were verified, but a real finger tap and a
  screen-reader pass are still worth doing.
- **Native OCR and Auto IV have not been compiled or run on a device.**
  Tier 2 profile refresh, failure capture and calibration were unit-tested with
  in-memory storage and fake HTTP responses; no real profile endpoint or
  labelled real-device calibration run exists here.
  Swift/Kotlin source and the Expo module contract are present; the M1 accuracy
  gate still needs 200 real screenshots (100/platform, 20 each EN/JA). The iOS
  Broadcast Upload Extension target is generated by the prebuild plugin and was
  structurally validated against a clean generated Xcode project; App Group
  signing still needs Xcode/EAS. The browser path uses the real local Tesseract
  model and a synthetic-trained CP digit classifier; the deterministic sample
  scan is optional. The classifier has no real Pokémon GO CP-strip corpus, so the
  200-screenshot gate still covers it. No real notification banner was
  exercised.
- **Hosted Supabase, provider sign-in and the cross-device relay were not
  exercised live.** A local Supabase-compatible stack did run the real Auth,
  PostgREST and Postgres migration: the opt-in suite proves anon denial,
  two-user RLS isolation, cross-owner insert/delete rejection, the five-row
  trigger, backup upload/download/restore and global refresh-token revocation.
  Google/Apple/GitHub OAuth, the PKCE redirect, a hosted project, the project
  Realtime channel and a real two-device host/join still need live credentials
  and a second device.
- **Store billing was not tested.** RevenueCat keys and sandbox purchases are
  not configured; Pro can be unlocked locally in this build for evaluation.
- **Device performance was measured on Node, not a phone.** The 50.7 ms figure
  is the engine on this workspace, not an M0 device trace.
- **The PvP planner is built on that projection.** Coverage, hard losses,
  threat answers, suggested lead/safe-swap/closer roles and shared-weakness
  pressure all come from the same effective-damage × effective-HP estimate, not
  from turn simulation or shield logic. Roles are labelled suggestions, and the
  permanent type chart is used for weakness pressure. Saved cup teams are
  device-local settings rows, not synced.
- **Weather is manual.** The device-weather setting is present but no provider is
  configured; no live weather is claimed.
- **The boss/event/cup rotation is sample data.** It is labelled in the app and
  is not presented as a live feed. Real rotation ingestion is phase 2.
- **Live OAuth was not exercised.** No hosted Supabase project, provider
  credentials or redirect URL configuration exists in this workspace. The
  account gate, the local preview dashboard, callback/profile unit tests and the
  local Supabase authentication/RLS suite were checked, but a real
  Google/Apple/GitHub round trip still needs provider setup. The no-env Account
  fallback and configured gate routing are unit-tested and browser-checked.
- **The EAS archive/OTA update was not produced.** There is no `eas.json` or EAS
  project here. The repository-root `.easignore` excludes `apps/mobile/web/`,
  and a fresh Android `expo export` contains only the Hermes bundle and
  metadata, but a real EAS Build archive and published Update were not
  inspected.
- **Chat live delivery and cross-device codes were exercised in one browser, including
  a synthetic `BroadcastChannel` peer.** That verified host `code-sync` application,
  placeholder precedence, known-room delivery and rejection of unknown-room relay
  messages. Two tabs were also driven as two trainers with separate stores: one
  hosted with **Host now**, the other joined by `/join/<code>`, joined the team and
  marked ready, then reloaded on the same code. The host card listed the joiner as
  joined and ready, and the reloaded tab reopened the room with its lobby state
  intact. Joining opens the room before copying the host’s code, because a tab
  without focus can leave `navigator.clipboard.writeText` pending. No Supabase
  project, keys or second device exist here, so the cloud Realtime transport and a
  real two-device join were not run. The relay is project-wide/public and has no
  moderation or end-to-end encryption.
- **No automatic cloud sync or hosted party pages.** Manual account backup and
  restore are implemented in code and covered by codec/client tests plus the
  opt-in local Supabase suite. The hosted Supabase path has not run. Automatic
  background sync and hosted party pages still need the phase-2 service; the
  code does not pretend they are connected.
- The headless startup trace ran against the production build in Chromium:
  cold first paint **1,808 ms**, 206.8 KiB of startup app JS and 268.3 KiB
  including the brotli catalogue; a repeat visit painted in **164 ms** with no
  app JS from the network. Native device behavior (Metro bundle, deep links,
  push) is still unverified.
- The preview was rendered and screens were inspected in the cloud browser; not
  every control was clicked. The Quick Find modal, Start here card and new
  header search actions were checked in the web build only, not on a device. The native app bundles through Metro
  (`npx expo export --platform android`, release and dev), but no device or
  simulator run and no native deep-link callback was produced.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Build bundle, run the offline engine/scanner/mobile tests |
| `npm run test:supabase` | Opt-in local Supabase integration suite (see `infra/supabase`) |
| `npm run typecheck` | All packages and apps |
| `npm run build:bundle` | Rebuild `packages/data/out` and copy to mobile/admin |
| `npm run build:auto-pack` | Regenerate the native Auto IV solver pack |
| `npm run ingest` | Fetch upstream fixtures (network) |
| `npm run bench:engine` | Party-build benchmark and Rust-trigger verdict |
| `npm run perf:budget` | Enforce web JS, catalogue, engine and startup budgets (after `npm test` and `web:build`) |
| `npm run perf:native` | Export the Android and iOS HBC and no-bytecode JS and enforce their native size ceilings |
| `npm run perf:startup` | Measure cold and repeat startup in headless Chromium (part of `perf:budget`) |
| `npm run e2e` | Fresh-install browser checks in Chromium: onboarding, Quick Find, tab URLs, an invalid invite, no horizontal scroll at 320 px (after `web:build`) |
| `npm run e2e:tabs` | Two-tab Chromium check of the real web repository: stale writes, per-tab dirty fallbacks and newer-fallback recovery |
| `npm run e2e:browserless` | The same checks on happy-dom, for hosts without Chromium; the 320 px scroll check reports as skipped because there is no layout engine. Without Chromium, plain `npm run e2e` exits 1 rather than reporting a pass |
| `/ocr-bench.html` in the Vite harness | Local OCR accuracy gate with labels and per-field confusion |
| `npm run audit:free` | Free-tier/Pro-boundary audit |
| `npm run migrations:write` | Regenerate `infra/migrations` from the app schema |
| `npm --workspace @pt/mobile run web` | Vite preview harness |
| `npm --workspace @pt/mobile exec expo export -- --platform android` | Bundle the native app through Metro (release; add `--dev` for a dev bundle) |
| `npm --workspace @pt/admin run dev` | Admin data console |

## Licence and data attribution

Code in this repository is provided for the project. Pokémon and Pokémon
character names are trademarks of their respective owners. PvPoke, PokeMiners
and PokeAPI data remain subject to their own terms; the bundle records source
labels and fetch times so attribution and freshness stay visible.

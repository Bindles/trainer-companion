# Changelog

Release notes for Trainer Companion. A card counts as done only when its gate
passes; the live score is in [`FINISH.md`](FINISH.md).

## Unreleased — portfolio site and demo (24 December 2026)

No app version bump: the app still reports **1.1.1 · December 2026** and the
`v1.1.1` tag stays at `9b2f9c5`. This update makes the project easy to try and
evaluate from a browser.

- Added a responsive portfolio landing page at `/` from
  `apps/mobile/web/site/`: live demo CTA, screenshots, feature walkthrough,
  architecture, stack, honest status and GitHub links. The Worker serves it when
  present; the app entry moved to `/today` so tapping Today does not leave the
  app for the landing page.
- Added `/demo`: opens the seeded web demo with first-run onboarding skipped. The
  sample seed now includes 2 saved parties (one live, one frozen snapshot) and 3
  scan-history records beside the 24 Pokémon and 4 chat rooms.
- Added a `/shell/index.html` copy of the app shell for the service worker cache
  and the SPA fallback. Sites redirects `/index.html` to `/` (now the landing
  page); `/shell/` keeps deep links and offline reloads working. The service
  worker leaves `/` and `/site/` to the network and does not precache the site.
- Rewrote `README.md` for a one-minute overview, refreshed the seven key-screen
  screenshots and the 1200×630 share card, and documented the new routes, Worker
  flow and deploy record.
- Added regression cover for the demo seed (fresh and pre-update profiles) and a
  fresh-browser `/demo` route check (no onboarding dialog, 24 Pokémon, 2 saved
  parties, 3 scans). Older demo profiles without parties or scans get the sample
  records backfilled. Pinned the screenshot timezone to America/New_York and made
  the capture script copy captures into `apps/mobile/web/site/assets/`.
- Verification (24 December 2026): typecheck exit 0; **742 Vitest tests / 105
  files**; hosting-contract, navigation and smoke tests pass; web budgets 9/9;
  E2E 13/13; routes 37/37; offline 8/8; accessibility gate 0 violations. Preview
  and production deployed through Freebuff Sites (entry `index-fS_8fVTr.js`,
  service worker `d139a919e57b`, worker 54,938 B); both passed the 26-check
  production smoke. Live browser check at 1440, 390 and 320 px passed with no
  console errors.

## v1.1.1 — 17 December 2026

A small finish release. It fixes the storage retry race that failed CI, removes
the four Pro promises that never shipped, adds release SBOM automation and
records the end of the repo-owned roadmap. It adds no account, server, network
path or data change. The native build number and version code stay at 1 because
no store upload happened.

- Fixed the storage recovery retry race in `apps/mobile/src/store.tsx`: `load()`
  now sets loading before reloading, so Retry keeps the loading screen up until
  the repository and fallback migration finish. The E2E failure on "A readable
  fallback does not mask an unreadable database" is gone; fresh-install E2E
  passes 13/13.
- Trimmed the Pro screen to the five features that work in this build: box
  history and undo, power-up optimiser, party share pages, custom alert rules
  and cup team builder. Automatic cloud sync, friend trade matching,
  home-screen widgets/Live Activity and early access were removed from
  `PRO_FEATURES`, `PRO_FEATURE_INFO`, the Pro screen, tests and the free-tier
  audit. Data and storage copy now says automatic sync is not built and not
  sold, and remote bundle refresh is not built. EN/JA copy matches.
- Added `.github/workflows/release-sbom.yml`: each published GitHub release gets
  `sbom.cdx.json` written with `npm run sbom` and uploaded with `gh release
  upload`. Enabled GitHub dependency graph and alerts; the dependency-review
  re-run on Dependabot PR #11 passed. Required check `verify` is set on `main`.
- Added reproducible drill scripts: `scripts/drill-backup-restore.ts` (local
  JSON export in profile A, fresh-profile B import) and
  `scripts/drill-rollback.ts` (web cache/entry swap with a previous build). Both
  passed on 17 December 2026; the native rollback stays with FINISH C13.
- Added `docs/STATUS.md`, a FAQ and public support URL in `SUPPORT.md`, and
  rewrote `ROADMAP.md` as a finished-state roadmap with clear DONE and
  owner-blocked rows. `PLAN-100.md`, `FINISH.md`, operations, release, incident
  and store records were updated. The unchanged code-owned tasks are closed;
  only time-based E8/G9 checks and owner items remain.
- Verification (release gate, 17 December 2026): typecheck exit 0; **734 tests /
  103 files**; coverage **74.62% statements / 63.55% branches / 69.11%
  functions / 77.95% lines** against the 74/62/67/77 floor; catalogue **90.7 /
  100 KiB gzip** and **65.4 / 70 KiB brotli** (unchanged); web budgets **9/9**
  at **445.9 / 448 KiB** gzip (largest chunk 181.6 KiB); native **4/4** at
  Android **4,246,775 B** HBC / **3,143,237 B** JS and iOS **4,234,047 B** /
  **3,135,038 B** against 4.26/3.16 MB; startup **9/9** (cold 348 ms paint /
  2,731 ms app-ready, repeat 40 / 299 ms, 181.8 KiB startup JS, 251.9 KiB
  wire); E2E **13/13**; routes **37/37**; tabs **10/10**; offline **8/8**; OCR
  **3/3**; Supabase shims **2/2**; free-tier **13/13**; client secret scan clean
  (242 files); accessibility pass in EN/JA at 320/420 px (2,444 44 px warnings,
  no WCAG AA failure). Screenshots were not refreshed and the UI was not
  visually reviewed.
- Release: tagged `v1.1.1` and deployed to
  https://trainer-companion-wjxl2c.freebuff.site on 17 December 2026 (preview
  22:55:24 UTC, production 22:55:49 UTC; entry `index-Co9ZtVNy.js`, service
  worker `3ac4d4015676`). Both passed the 24-check smoke on the first run;
  `/api/health` returned ok and `/blog` returned 200. The GitHub release carries
  `sbom.cdx.json`. Live startup passed 7 of 8 checks as before (host gzip
  catalogue 92.3–92.5 KiB on the wire); three runs gave cold app-ready medians
  of 2,622–2,681 ms and repeat 303–316 ms. Hashes, live numbers and rollback are
  in [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy). No blog post was
  added for this patch release.

## v1.1.0 — 17 December 2026

The first feature release after v1.0.2. It ships the Roadmap 1.0 parity pass:
evolution data and previews, a purification preview, Catch Check with HP and
level, Campfire-style raid flares, local-first raid groups, DM rooms, catch
cards with a local catch feed, favourite colour marks and a Compare 2 view. It
adds no account, server or network path. The native build number and version
code stay at 1 because no store upload happened.

- Added a purification preview to Shadow Pokémon pages: purified IVs (+2 each,
  capped at 15), level to trainer level (up to L25), new CP, Return replacing
  Frustration and the 10% lower power-up cost. The game shows the exact purify
  cost; the catalogue has no per-species cost table.
- Added max CP at L40/L50 and L20/L25 raid catch CP ranges to Dex entries.
- Added evolution data to the catalogue: PokeMiners buddy distance and GO
  evolution branches (candy, items, lures, day/night, buddy distance, trade and
  other conditions) plus PokeAPI species gender ratios. Quest templates add
  Buddy hearts, treats, Incense, type catches/defeats, raid and Max Battle wins
  and Excellent Throws; Zygarde Cells and all item/lure codes have EN/JA labels;
  unknown item codes fail fixture extraction and bundle validation. Zygarde
  10%, Minior and Oricorio aliases connect their primary Dex forms, and
  alternate forms inherit traits. Dex entries show the evolution family tree
  with L40 CP and requirement labels; Pokémon pages show an evolution CP
  preview at the same level and IVs, including Shadow targets. Unknown quest
  types keep a generic **Special condition** label. The bundled fixture covers
  1,066 forms with 497 branches across 468 forms; the catalogue measures 90.7 /
  100 KiB gzip and 65.4 / 70 KiB brotli.
- Catch Check now accepts an optional HP (1–2000) and level (1–50, half steps).
  A known level replaces the encounter range and the chosen mode sets the IV
  floor, so a CP can be narrowed to exact spreads like a manual IV calculator.
- Added Campfire-style 15-minute raid flares to Raid Hub: one active flare per
  device, a 1-second countdown, a flare chat room with a Copy code button, and
  Put out. Flares are local settings, excluded from cloud backups, cleared on a
  cloud restore and by **Delete everything**.
- Added local-first raid groups to Meetups: up to 12 groups with a name, home
  base, optional note, up to 20 circle members, a chat room opened on demand
  and a Copy invite with the room code. Groups stay on the device, leave cloud
  backups out, and keep their local copies across a cloud restore.
- Added `dm` chat rooms and a **Message** action on Trainer Network. It reuses
  the saved DM room for a trainer or creates one and saves the link; the public
  relay warning still applies and there is no separate DM inbox.
- Added per-catch SVG share cards from the Pokémon page and a local catch feed
  (up to 30 posts) on Trainer Network with Share card and Remove. The feed is
  excluded from cloud backups; only a card the trainer shares leaves the
  device.
- Added five favourite colour marks (red, blue, green, yellow, purple) on the
  Pokémon page, a mark dot on Box rows and a **Marked** Box facet. Marks travel
  with cloud backups. Selecting two Pokémon in Box enables **Compare 2**, a
  side-by-side view of CP, level, IVs, moves and PvP ranks.
- Rewrote `ROADMAP.md` as **Roadmap 1.0** with full Poke Genie and Campfire
  feature-parity tables, the v1.1 parity pass and the owner-blocked asks.
- Updated `ROADMAP.md` parity rows and the v1.1 list for the shipped local-first
  groups, DM rooms, catch cards/feed and favourite marks/compare.
- Verification (release gate, 17 December 2026): typecheck exit 0; **734 tests /
  103 files**; coverage **74.61% statements / 63.56% branches / 69.08%
  functions / 77.96% lines** against the 74/62/67/77 floor; catalogue **90.7 /
  100 KiB gzip** and **65.4 / 70 KiB brotli**; web budgets **9/9** at **446.6 /
  448 KiB** gzip (largest chunk 183.2 KiB; cap raised from 444 to 448 for the
  1.1.0 blog post in the lazy rest chunk); native **4/4** at Android
  **4,249,681 B** HBC / **3,148,774 B** JS and iOS **4,236,132 B** /
  **3,140,575 B** against the **4.26/3.16 MB** caps (measured artifacts plus
  ~10 KB jitter); startup **9/9** (cold 368 ms first paint / 2,519 ms
  app-ready, repeat 44 / 332 ms, 183.4 KiB startup JS and 253.6 KiB total;
  1,972.8 / 2,000 KiB precache). Browser gates: fresh E2E **13/13**, routes
  **37/37**, offline **8/8**, two-tab **10/10**, browser OCR **3/3**, Supabase
  shims **2/2**, free-tier audit **13/13**, client secret scan clean (242
  files), admin static build exit 0, and accessibility in EN/JA at 320/420 px
  including the Dex evolution tree and v1.1 parity states (2,444 44 px
  warnings, no WCAG AA failure). Screenshots were not refreshed and the UI was
  not visually reviewed.
- Release: tagged `v1.1.0` at `d4d83c3` and deployed to
  https://trainer-companion-wjxl2c.freebuff.site on 17 December 2026 at 22:09
  UTC (entry `index-BAe6rBN1.js`, service worker `41f1c24c1474`). Preview and
  production passed the 24-check smoke (production after a cached old shell
  refreshed); `/blog` returned 200 and serves
  the v1.1.0 post. Live startup runs passed 7 of 8 checks because the host
  compresses the catalogue JSON on the wire (92.4–92.6 KiB) instead of serving
  the 65.4 KiB `.br` twin; the local build passes 9/9. Live cold app-ready was
  2,623–2,668 ms and repeat 302–367 ms, with no app JS on repeat. Hashes, live
  numbers and rollback are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).

## v1.0.2 — 17 December 2026

The second patched release, tagged at `7b1ce74` and deployed on 17 December
2026 (entry `index-BNIfWOMz.js`).
It ships the Pro features below, the public `/blog` page, the finish-line gates,
smaller web and native bundles, and wider accessibility checks. Settings → About
reports **1.0.2 · December 2026**. The native build number and version code stay
at 1 because no store upload happened.

- Shrank the web JS build from 450.5 to 430.7 KiB gzip and the native exports
  from 4,280,300 / 3,086,412 B to Android 4,143,933 B HBC / 3,044,859 B JS and
  from 4,262,183 / 3,078,217 B to iOS 4,132,126 B / 3,036,664 B. The web build
  skips the React Native URL polyfill, shims the unused Supabase Storage and
  Functions SDKs, and drops the legacy regenerator-runtime shim for
  tesseract.js; native shims the same unused Supabase SDKs. Budgets fell from
  452 to 436 KiB gzip for web and from 4.29/3.10 to 4.16/3.06 MB for native.
- Added a browser OCR gate (`npm run e2e:ocr`) for the production build. In
  Chromium the built OCR chunk loaded the local Tesseract worker, core and
  English pack, read a synthetic Garchomp appraisal at CP 3937, and the Scan
  screen imported it and saved 15/14/13 to the Box. Browser OCR still works
  without the regenerator-runtime shim.
- Added a runtime smoke test (`npm run smoke:supabase-shims`) that resolves
  the web ESM and native CJS Supabase shims through the real Vite and Metro
  configs and loads them with `createClient`. Both sets pass the auth path
  (empty session, state listener, PKCE Google OAuth URL and stored verifier)
  and the relay path (Realtime socket URL and broadcast channel) with no
  network call.
- Added Pro custom alert rules on Today. Pro trainers get unlimited boss and
  weather-boost rules checked against the bundled rotation and the manual
  weather setting. Boss matches stay labelled sample or paused when the data
  says so, and weather matches name the manual setting. Rules stay in local
  settings, are excluded from manual cloud backups, clear on a cloud restore or
  **Delete everything**, and stay in local JSON exports. Free trainers see the
  Pro offer on Today.
- Added Pro static party share pages in Raid Hub. **Share page link** copies or
  shares the existing read-only `/party/<code>` web page link. The page carries
  the party code, needs no account and is not signed or expiring. Free trainers
  keep the party code and see a truthful Pro note.
- Added Pro box history and undo. Pro trainers get a local log of the last 100
  edits, power-ups, renames and transfers on the Box and Pokémon screens, with
  Undo for the newest change (a transfer restores the Pokémon). Free trainers
  see the Pro offer on Box. History stays in local settings, is excluded from
  cloud backups, clears on a cloud restore or **Delete everything**, and stays
  in local JSON exports. Tests cover classification, coalescing, snapshot caps,
  sanitising, store persistence, undo, screen wiring and the card states. The
  history card is hidden while the edit form is open, so **Save changes**
  cannot overwrite an Undo, and a second Undo tap is ignored while one is saving.
- The Pro screen now marks five rows live: box history, power-up optimiser, cup
  team builder, custom alert rules and party share pages. The other four rows
  stay phase 2.
- Added a static EN/JA copy test for every `tr(...)` call, the nine Pro rows and
  the release notes. Extended the accessibility gate to the Pro screen, the
  read-only party page, the free and Pro party share cards, Quick Find (initial
  and no results), First run (steps 1–3), the Scan modal (auto, pick, confirm,
  saved), the party invite modal (valid and invalid code, Escape close, URL
  restore, preset import), the Box rename form (all and selected scope, Apply),
  Pro box history states (Box/Pokémon, expanded, undo, single, hidden, empty),
  Today alert-rule states (list, picker, add, remove, empty), boss lobby
  Advanced states, raid top-counters states, Hunt Board row states, and the
  event reminder, catch-check weather and customize switches at 320/420 px in
  EN/JA. Those switch checks
  assert the accessible labels and 24 px web targets. The party invite modal
  now has dialog semantics, focus trap and Escape close; the IV stepper buttons
  have readable labels; the rename close, bulk-rename text actions and Quick
  Find clear buttons meet the 44 px target; and the Scan modal On/Off chips
  have clear labels. The history, rule-picker, boss lobby Advanced, raid
  top-counters and Hunt Board row toggles now expose `aria-expanded`, and the
  undo notice is a polite live region with a named dismiss control. Every switch has an accessible label, and the shared web
  switch control is 24 px high to meet the AA target. The Advanced lobby control
  now has a 44 px target. The customize and chat-room quick-reaction buttons now
  have localized text labels.
- Added a public `/blog` page that renders the Markdown posts in `blog/` at
  build time. It needs no account, links back to the source files, and opens
  from More → Blog. The phone build links to the web page.
- The route reload matrix now includes `/blog` (37 routes), and the
  accessibility gate audits it at 320/420 px in English and Japanese. Added
  parser tests for the post files and edge cases.
- Added a local support export (More → Data and storage). It has counts,
  version and settings flags, and no box contents, names, codes or chat text.
- Added seeded fuzz tests for party share codes and move/import files.
- Added a v8 coverage floor and a CI step: measured 75.6/63.9/68.9/78.4, gate
  74/62/67/77.
- Added `docs/ARCHITECTURE.md` and ADRs 0001–0003.
- Added an offline/error browser gate: six core routes reload offline and a
  failed catalogue load now offers a retry that recovers the app.
- Added the finish-line section to `ROADMAP.md` with the owner asks and the
  critical path to a finished product.

## v1.0.1 — 14 December 2026

The first patched release. It is tagged `v1.0.1` and ships the PLAN-100 wave 1
work below, the 1200×630 share card and the notification settings button.
Deployed to the live site on 14 December 2026 (19:52 UTC); the preview and
production deploys each passed the 24-check production smoke. Artifact hashes
and the rollback path are in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).

- Settings → About reports **1.0.1 · December 2026**, so the live site and the
  shipped tag agree. `APP_VERSION`, the root and mobile package versions and
  `REPORT_APP_VERSION` moved to 1.0.1. The native build number and version code
  stay at 1 because no store upload happened.
- The 1200×630 share card is served from the site origin and is not in the
  service-worker precache. Precaching it pushed the decoded footprint to
  2,144.8 / 2,000 KiB; CI caught it, so the worker skips it.
- A denied notification permission keeps the warning and adds an **Open
  notification settings** button on Android and iOS.

### PLAN-100 wave 1 (included in 1.0.1)

- Added the complete-product plan (`PLAN-100.md`), security and conduct
  policies, a threat model, a data map, privacy and support drafts, operations
  and incident runbooks, a release checklist and a store-readiness checklist.
- Added Dependabot, CodeQL, dependency review, a production-dependency audit,
  a client-bundle secret scan, a CycloneDX SBOM and issue/PR templates.
- Added an accessibility gate for the six tab roots, Quick Find and First run at
  320/420 px in English and Japanese, plus a 35-case route reload matrix.
- Added five clearable Quick Find recent searches and no-result paths to the
  Dex, raid bosses and a cleared search.
- Room links now survive reload: joining writes `/chat/<code>`, and reload opens
  the same room instead of the chat list.
- **Delete everything** now removes browser failed-write fallback snapshots,
  the dirty marker and the legacy web snapshot after the primary wipe succeeds.
- Imports and move files over 32 MiB are rejected before `JSON.parse`.
- The native HBC cap rose from 4.22 to 4.24 MB for the measured Quick Find and
  accessibility weight: Android 4,228,994 B HBC / 3,052,354 B JS; iOS
  4,215,867 B / 3,044,163 B.
- Verification: 572 tests / 78 files; typecheck 0; web 9/9 at 438.2/440 KiB;
  startup 9/9 (cold 316/2,338 ms, repeat 40/286 ms); native 4/4; web E2E
  13/13; two-tab 10/10; accessibility, 36-route and secret gates green. The
  CI is green on `main`, and the native workflow compiles Android and the iOS
  simulator.

## v1.0.0 — 13 December 2026

The first release candidate. It is tagged `v1.0.0` and published at
[github.com/Bindles/trainer-companion](https://github.com/Bindles/trainer-companion).
The web build is deployed at
[https://trainer-companion-wjxl2c.freebuff.site](https://trainer-companion-wjxl2c.freebuff.site).
A short release post is in [`blog/v1.0.0.md`](blog/v1.0.0.md).

### A save is faster and safer

- The web store now writes records instead of one whole snapshot: box, parties,
  scans, settings, entitlement, the seed flag, each chat message, the message
  order and the rooms.
- A save writes only the records that changed, plus the revision, in one
  transaction. An edit to one Pokémon no longer clones the box, the scans or
  the chat history.
- A chat send updates the screen first and writes its message, the order and
  the rooms without cloning the other collections.
- Old single-record `current` snapshots migrate on load. No schema version
  bump and no data loss.
- A stale tab still cannot overwrite a newer revision. A newer dirty fallback
  still wins. A message removed at the 1,200 cap leaves no record or order
  entry. A missing message record is refused as incomplete instead of being
  rendered.

Measured on the 2,000-Pokémon / 1,200-message web benchmark:
chat save p95 **9.9 → 2.0 ms** (about **4.9×** faster); synchronous clone
**5.6 → 0.2 ms**; heap peak around 20 saves **+1.51 → +0.74 MiB** (about half).
At 4× CPU the chat action p95 fell from 55.9 to 9.4 ms.

### Social and field tools

- Trainer Network: a local raid circle, a shareable trainer card and a 12-digit
  friend code, with search, team filters, favourites and edit/remove.
- Meetups: a local plan board with strict date/time checks, RSVP, a 30-minute
  reminder, an invite and a chat room with an RSVP poll.
- Team Up board: opt-in publishing of an open lobby, with join by room code,
  expiry, republish on full/started/done and withdrawal.
- Chat, Meetups and Team Up can use one shared community relay, a
  bring-your-own Supabase Realtime project, or stay local only. The relay is a
  public broadcast channel, not a private archive, and the app says so.
- Field Kit: Catch Check, Hunt Board, Event Checklists, Trade Shelf and Search
  Builder. Event checklists tick themselves from the box and from the Hunt
  Board.
- Move to a new phone: a signed-out JSON export and import with a summary and
  one confirmed replace.
- Share cards and calendar files: a trainer card, a meetup card and an `.ics`
  meetup file are generated on the device and opened in the OS share sheet.
- Report and block in Chat and the Team Up board, with a local receipt and no
  moderation server.
- A real daily-reset reminder on native, quiet hours, per-meetup and per-event
  reminders. No fake rotation or egg switches.
- Opt-in local usage counts that are off by default, with a card that shows,
  exports and clears them.
- Delete everything also clears the relay endpoint, OCR failure crops, usage
  counts, the block list and report receipts.

### Optional account and backup

- Google, Apple and GitHub sign-in through Supabase; the client is lazy and
  never part of the startup entry.
- One manual cloud backup of the box, parties and portable settings, protected
  by row-level security and capped at five snapshots per account.
- Restore leaves scans, chat, the raid circle, meetup plans, Pro status and the
  OCR failure queue on the device.
- Account lifecycle: export first, delete backups, sign out everywhere,
  request identity deletion, then erase the device.
- Without Supabase values the account screen opens the local dashboard and the
  app says cloud backup is unavailable.

### Release evidence

- Typecheck exits 0.
- **542 tests in 76 files** pass.
- Web budgets **9/9**: 435.6 / 440 KiB gzip, largest chunk 191.6 KiB.
- Startup **9/9**: cold first paint 452 ms, app-ready 2,580 ms; repeat 64 ms /
  384 ms; startup JS 191.8 KiB.
- Deployed startup, same profile (13 Dec, median of three): cold 388 ms /
  2,657 ms; repeat 48 ms / 295 ms; no app JS on repeat. The site then served
  the same `index-Dk7wTeS5.js` entry as the local v1.0.0 build, so the result
  matched within 3% on cold app-ready and was 89 ms faster on repeat.
- Native bundle **4/4**: Android 4,215,215 B HBC / 3,045,211 B JS; iOS
  4,202,543 B / 3,037,196 B; caps 4.22 / 3.06 MB.
- Web E2E **13/13**; two-tab storage **10/10**.
- Production smoke **24/24** after the web deploy, including `/move` and
  `/relay`.
- Engine party p95 7.0 ms / 150 ms; scan p95 61.4 ms / 500 ms.

### Known limits

These are not fixed in this release and are tracked as blocked cards in
`FINISH.md`:

- No hosted Supabase project exists here, so the nine backup checks and the
  Google/Apple/GitHub round trips have not run.
- No two devices on different networks have used the hosted relay.
- At the v1.0.0 release, native OCR and Auto IV had not been compiled. CI now
  compiles Android and the iOS simulator, but neither has run on a physical
  device. The 200-screen accuracy gate (100 per platform, 50 EN + 50 JA) is open.
- The native reminder, permission, quiet-hours, share-sheet, `.ics` and Auto IV
  recovery checks have not run on Android or iOS hardware.
- No EAS project or signed Android/iOS build exists. The 10-step beta smoke and
  rollback are not recorded.
- CI verify is green on `main`. The native workflow compiles Android and the
  iOS simulator, including the Auto IV extension.

# Trainer Companion — Roadmap (finished state)

Status: **repo-owned work finished, 17 December 2026.** Latest release:
`v1.1.1`. The app is live on the web. Every code-owned task is done. What is
left needs the owner: accounts, devices, legal review, a licensed data feed or
signing. This file is the short path; [`FINISH.md`](FINISH.md) owns the 13
release cards, [`PLAN-100.md`](PLAN-100.md) owns the task list and
[`docs/STATUS.md`](docs/STATUS.md) is the status channel.

## The destination

A trainer opens Trainer Companion **before a raid, in a lift, on bad Wi-Fi** and
gets a useful answer in under ten seconds without an account:

1. What is worth doing in the next three hours.
2. Which six Pokémon to bring, for the lobby they are actually in.
3. What their collection is worth keeping, and what to do next.

An account is optional. A subscription is optional. The app never touches the
game server, never uploads a screenshot, and never presents sample data as live.

## Product principles

1. **Offline is the default.** The core loop works with the network off.
2. **The free loop is complete forever.** Scanning, box, dex, IVs, PvP ranks,
   keep/trash, the full party builder, Today, raids and local export are never
   paywalled. Pro is convenience, never accuracy.
3. **No game-server access and no game automation.** No spoofing, no
   auto-transfer, no queue priority, no impossible CP/IV saves.
4. **Honest data beats fresh-looking data.** Sources, age and sample status are
   visible; stale data pauses live claims.
5. **One hand, three taps.** A core job is reachable from a tab root in three
   taps or one Quick Find result.
6. **Local-first privacy.** Leaving the device is explicit, documented and
   optional.
7. **Performance is a feature.** Bundle and startup budgets are gates.
8. **Every feature ships with its unhappy paths:** loading, empty, error,
   offline, permission denied, and a way back.

## Finish line

**Repo-owned finish: DONE (v1.1.1, 17 December 2026).** The release board stays
at **8/13** because five cards need inputs this workspace does not have.

| Definition of done | State | Evidence |
|---|---|---|
| **1. Release truth** — all 13 cards in `FINISH.md` DONE | **8/13**; C8–C11 and C13 blocked | Cards C1–C7 and C12 are DONE. The five open cards need a hosted project, two phones, 200 real OCR screens, signing or counsel. |
| **2. Product truth** — v2.0 exit criteria met; every Pro row real or removed | **Pro rows: DONE**; v2.0 rows need owner gates | The Pro screen lists five working features and no promises. The four later-phase rows are removed from the app and engine. Unbuilt parity rows are labelled "not built, no promise", not planned. |
| **3. Engineering truth** — gates pass in CI on the shipped commit | **Local gates green; CI green on v1.1.1** | Typecheck 0; 734 tests / 103 files; coverage 74.62 / 63.55 / 69.11 / 77.95; web 9/9 at 445.9 / 448 KiB; native 4/4; startup 9/9; E2E 13/13; routes 37/37; offline 8/8; two-tab 10/10; OCR 3/3; shims 2/2; free-tier 13/13; a11y pass; secret scan clean. CI, security, CodeQL, dependency review and SBOM release jobs run on the public repository. |
| **4. Support truth** — a stranger can install, use, recover, report and delete | **DONE (repo-owned)** | [`SUPPORT.md`](SUPPORT.md) has first checks, recovery steps, safe diagnostics, a FAQ and the GitHub issue URL. [`docs/STATUS.md`](docs/STATUS.md) is the status note. Recovery, export and **Delete everything** work offline. A monitored email inbox is still an owner choice. |

### The four stages

| Stage | State | Exit |
|---|---|---|
| **1. Code-owned finish** | **DONE** (v1.1.1, 17 Dec 2026) | Every code-owned task is closed. Drills, status note, FAQ, Pro rows, CI supply-chain gates and SBOM release are done. Only time-based E8/G9 checks and owner items remain. |
| **2. Owner-owned gates** | **BLOCKED** | Licence and legal review, one Supabase project and two accounts, two phones, the 200-screen OCR gate, signed builds and native rollback. |
| **3. Store-ready** | **BLOCKED** | Store listings, privacy labels approval, sandbox billing, internal tracks, crash reporting. |
| **4. v2.0 product** | **PARTLY BLOCKED** | Real signed data feed, automatic sync, billing and widgets need stages 2–3. Five Pro features are real locally. |

### Closed in the v1.1.1 finish pass (17 December 2026)

- **Storage retry race** — `load()` in `apps/mobile/src/store.tsx` now sets
  loading before reloading. A Retry after an unreadable database keeps the shell
  on the loading screen until the fallback migrates. The E2E race that failed CI
  is fixed; the suite passed 13/13 on repeated local runs.
- **Pro rows are real** — `PRO_FEATURES` and the Pro screen list five features
  that work: box history and undo, power-up optimiser, party share pages,
  custom alert rules and cup team builder. Automatic cloud sync, friend trade
  matching, home-screen widgets/Live Activity and early access are removed.
  Data and storage copy now says automatic sync is not built and not sold.
  EN/JA copy, tests, free-tier audit and docs agree.
- **Supply chain** — GitHub dependency graph and alerts are enabled. The failed
  dependency-review run on Dependabot PR #11 was re-run and passed. A
  `release-sbom` workflow writes the CycloneDX SBOM and attaches `sbom.cdx.json`
  to every published release; `v1.1.1` has the first attached asset. Required
  check `verify` is set on `main`.
- **Drills** — local JSON backup/restore drill
  (`scripts/drill-backup-restore.ts`) exported 24 Box items, 4 chat rooms and an
  edited nickname from profile A and restored them in fresh profile B. Web-cache
  rollback drill (`scripts/drill-rollback.ts --previous …`) moved
  `v1.1.0` → `v1.1.1` → `v1.1.0`, changed the cache and entry hash each time,
  and kept the catalogue hash unchanged. Native rollback stays with C13.
- **Support and status** — `SUPPORT.md` adds a FAQ and a public URL,
  `docs/STATUS.md` is the status note, and `docs/OPERATIONS.md` records the SLO
  evidence, drill dates and rollback steps.
- **Release** — version `1.1.1` in the app, report and packages; release notes
  and changelog updated; annotated tag `v1.1.1` (`c175c4d`) at commit
  `9b2f9c5`; GitHub release published 23:02:07 UTC with `sbom.cdx.json`
  (733,940 B; release-SBOM run 50178976149); CI `verify` run 50178877927,
  security run 50178877802 and CodeQL run 50178877803 passed; `main` requires
  `verify`; deployed to https://trainer-companion-wjxl2c.freebuff.site. Old tags
  `v1.0.0`, `v1.0.1`, `v1.0.2` and `v1.1.0` are unchanged. Two moderate
  Dependabot alerts for transitive `minimatch` 10.2.6 via `@expo/fingerprint`
  stay open with Dependabot PRs (patched in 11.0.8).
- **Post-release test hardening** — main commit `7772257` makes the Today
  freshness test independent of the daily ingest timestamp. `data-refresh`
  dispatch run 50182061010 and CI `verify` run 50182055011 passed; the `v1.1.1`
  tag stays at `9b2f9c5`.
- **Post-release copy polish** — main commit `e3ce280` aligns Account and Move
  sync copy with "not built and not sold", derives the About heading from
  `APP_VERSION` and adds `apps/mobile/test/copy-guard.test.ts` for the sync
  claim, heading and release metadata. Typecheck exit 0; copy guard 3/3 and
  EN/JA copy test 4/4 passed locally; the `v1.1.1` tag stays at `9b2f9c5`.

### What only you can provide

| Need | Cards / tasks | Exact ask |
|---|---|---|
| Licence and legal review | B1, B7, B8, C12, G4 | Pick the licence; counsel reviews privacy, terms, incident notification and the fan disclaimer; approve store labels. |
| One Supabase project, two test accounts | C8, A4 | Project URL, publishable key, Google/Apple/GitHub providers, redirect URLs, migration `0001`. |
| Two phones on different networks | C9, A5, C11 | One Android and one iOS device; notification permission, Files and Calendar apps. |
| 200 OCR screens | C10, A6 | 100 per platform (50 EN, 50 JA) and the first 1,000-read beta log. |
| Signing and store accounts | C13, A8, G2, G3, G5 | Apple, Google and EAS access; signed builds; listing copy and assets; staged rollout plan. |
| Live data source | H1, E6, I5 | Terms that allow the use, plus a 7-day freshness run. |
| Support inbox | H9 follow-up | Confirm `support@trainercompanion.app` is monitored, or use the public GitHub issue URL as the store support URL. |
| Billing sandbox | H2 | Products in the stores, sandbox purchase, restore, cancel and refund. |

### Critical path (owner steps only)

1. Choose the licence and get the legal review (B1, B7, B8, C12).
2. Create one Supabase project and two test accounts; run the nine-row checklist
   (C8, A4).
3. Put a signed development build on one Android and one iOS phone; run the
   hosted relay, reminder, share and OCR passes (C9, C10, C11, C13).
4. Approve the privacy labels and store listings (G2, G3, G4, G5).
5. Connect a licensed live source and run the 7-day freshness check (H1, I5).
6. Add billing sandbox and then start the remaining v2.0 rows (H2–H6).
7. Re-score `FINISH.md` and this file with evidence after each owner gate.

No repo-owned task blocks step 1. Do not move the older tags.

## Feature parity — final state

“Built” means the feature is in the shipped tree and its checks pass. "Not
built, no promise" means exactly that: the row is not sold, not listed as Pro and
not planned for a release date.

### Poke Genie parity

| Poke Genie feature | Status | Where / gap |
|---|---|---|
| Appraisal scan / screen-reading IV checker | **Built (web verified); native device gate with C10** | Auto IV on Android, iOS and web. Photo import; low confidence opens review and never auto-saves. `/scan` |
| Screenshot import and batch scans | **Built** | Photo import, 30-screenshot batch, Scan history. Box → Scans |
| Manual IV check from CP, HP and level | **Built** | Catch Check accepts optional HP (1–2000) and level (1–50, half steps). `/tools/catch` |
| IV before catch (CP → possible IVs, hundo check) | **Built** | Catch Check, perfect CP and raid catch CP ranges. `/tools/catch` |
| PvP IV calculator (Great, Ultra, Master; 4,096 spreads) | **Built** | IV Lab ranks every legal spread; exact lookup of rank, percentile, level, CP and build dust. Battle → IV Lab |
| PvP rank in the collection | **Built** | Box PvP facet and rank sort; rank chip on owned Pokémon. Box, Pokémon |
| Battle simulator / raid team builder | **Built** | Six-slot party from the local box; DPS/TDO/TTW, win verdict, party power, mega, weather, dodge, friendship, remote penalty and survival modes; saved parties and share codes. Boss, Battle |
| Moveset ranking | **Built** | Best neutral movesets in Dex and Pokémon detail; the same cycle model picks the best legal pair. It is a cycle projection, not a turn-by-turn simulator. |
| Pokédex (stats, types, moves, forms) | **Built** | 1,623 forms, base stats, types, legal moves, best movesets, owned count, generation filter and dex gaps. `/dex` |
| Notable CP / max CP | **Built** | Dex shows max CP at L40 and L50 plus L20/L25 raid catch CP ranges; boss screens and Catch Check show catch CP. |
| Type effectiveness tool | **Built** | Type Lab covers attack and dual-type defence with the published multipliers. `/types` |
| Name generator | **Built** | Presets and tokens, auto-name on scan, single and batch rename, and the 12-character game limit. Box, Pokémon |
| Scan organizer | **Built** | Scan history keeps the last 500 reads with All/Saved/Review filters. Box → Scans |
| Collection management | **Built** | Box search, facets, sorts, tags, notes, favourite flag, bulk tag and transfer, Pro box history and undo. |
| Favourite colours and side-by-side compare | **Built** | Five colour marks toggled on the Pokémon page, shown on Box rows and filtered by Marked; Compare 2 shows two selected Pokémon side by side. |
| Power-up cost simulator | **Built** | Per-Pokémon budget to L40, L45 and L50 with shadow/purified multipliers; Pro power-up optimiser ranks upgrades. |
| Purification simulator | **Built** | Shadow Pokémon show IV +2 (capped 15), level raised to trainer level (up to L25), new CP, Return replacing Frustration and 10% cheaper power-ups. |
| Evolution CP preview and evolution tree | **Built** | Dex entries show the evolution family tree with L40 CP; owned Pokémon show an evolution CP preview. Buddy distance, gender ratio and GO branches come from PokeMiners and PokeAPI. |
| Share and export | **Built** | Local JSON/CSV export, Move to a new phone, party share codes and read-only share pages, trainer/meetup/catch SVG cards and `.ics`. |
| PvP battle simulator / PvP team builder | **Not built, no promise** | IV Lab ranks PvP spreads and the party builder plans raid parties. There is no turn-by-turn PvP simulator or PvP team builder. |
| Poke Genie keyboard (IV checking inside Pokémon GO) | **Not built, no promise** | Needs a native keyboard extension. The web build cannot ship one. |
| Gym battle simulator / defender ranking | **Removed from the claim** | This row was removed: there is no honest gym/NPC data in the bundle. Raid simulation and PvP ranks stay built. |
| Remote Raid Coordinator (global queue) | **Not built, needs a service** | Raid Hub hosts and joins rooms by code or link; Team Up lists open lobbies over the optional relay. No global queue, host approval or queue position, and no hosted relay is configured here. |

### Campfire parity

| Campfire feature | Status | Where / gap |
|---|---|---|
| Map of nearby raids, eggs, Max Battles, routes and posts | **Not built, needs data** | Needs a live game feed and a map/location provider. Trainer Companion has no game-server access and no location permission, so it does not draw a fake map. |
| Nearby activity list | **Not built, needs location** | Today, Raids, Meetups and Team Up list local and shared activity; there is no location radius or nearby feed. |
| Team Up raid matchmaking | **Partial, needs a service** | Host and join raid rooms by code or invite link; opt-in Team Up board lists open lobbies. No queue, reservation, host approval or position. |
| Flares (15-minute signal and flare chat) | **Built** | Raid Hub lights one 15-minute flare with a countdown and a flare chat room with Copy code and Put out. Local-first; other devices join only with a relay. |
| Meetups (create, RSVP, reminders, invites) | **Built** | Local planner with strict date/time, capacity, duration, edit in place, RSVP, 30-minute local reminder, plain-text invite, `.ics`, RSVP poll room and Today card. |
| Safety: report and block | **Built** | Chat → Safety keeps local reports and blocks; blocked hosts are hidden from Team Up and rooms. Reports stay on the device and can be copied. |
| Groups and communities | **Built (local)** | Meetups keeps up to 12 groups with a name, home base, note, up to 20 circle members, a linked chat room and Copy invite. Groups are excluded from cloud backups. |
| Direct and group messages | **Built (local surface)** | Local-first rooms with codes, relay, cards, replies, reactions, pins and read markers. Trainer Network opens or reuses a `dm` room. Chat has a Direct filter chip with unread counts. The optional relay is public, not end-to-end encrypted. |
| Friends list | **Built** | Trainer Network keeps up to 100 trainer codes locally with team/search/favourite filters and recent raid suggestions; excluded from cloud backups. |
| Profile and identity | **Built (local)** | Trainer card, name, handle, 12-digit code, team, level, bio and favourite type; optional account sign-in for identity and manual backup. |
| Posts and catch cards | **Built (local)** | Trainer, meetup and per-catch SVG cards; Trainer Network has a local catch feed of up to 30 Box snapshots with Share card and Remove. No public posts network. |
| Community events and event checklists | **Built (sample data)** | Today events, Event Checklists and event reminders work on the bundled sample rotation; live events need a licensed feed. |
| Notifications | **Partial** | Daily reset reminder, per-meetup reminders and per-event reminders on native; no live rotation or egg alerts without a live feed. Native device checks stay with C11. |
| Temporary location sharing (one hour) | **Not built by design** | No location permission, no map and no location upload. |
| Routes | **Not built, out of scope** | Needs live route data; out of scope unless licensed data arrives. |
| Remote posts network, public group discovery | **Not built, no promise** | Local-first by design. No hosted discovery or moderation service exists. |

## What v1.1.1 shipped (17 December 2026)

- **Storage retry fix** — retry keeps the loading screen up until saved data
  finishes loading. This closes the CI E2E failure on
  "A readable fallback does not mask an unreadable database".
- **Pro screen truth** — five working rows; four later-phase rows removed from
  `PRO_FEATURES`, `PRO_FEATURE_INFO` and the Pro screen. Copy in Data and
  storage no longer calls automatic sync a phase-2 Pro feature.
- **Version and notes** — `APP_VERSION` 1.1.1, two honest What's new notes in
  EN/JA, About heading "WHAT'S NEW IN 1.1.1", matching package files, app.json,
  report version and issue form.
- **Release automation** — `.github/workflows/release-sbom.yml` attaches
  `sbom.cdx.json` to each published release. Dependency graph and alerts are on;
  dependency review passes on Dependabot PR #11.
- **Drills and runbooks** — backup/restore and web-cache rollback drill scripts;
  dated results in `docs/OPERATIONS.md`. Native rollback stays blocked on C13.
- **Docs** — this finished roadmap, updated `PLAN-100.md` and `FINISH.md`,
  `SUPPORT.md` FAQ, new `docs/STATUS.md`, updated operations, release, incident,
  store and privacy records.
- **Release gate (local, 17 December 2026)** — typecheck exit 0; **734 tests /
  103 files**; coverage **74.62 / 63.55 / 69.11 / 77.95%** against the
  74/62/67/77 floor; catalogue **90.7 / 100 KiB gzip** and **65.4 / 70 KiB
  brotli**; web **9/9** at **445.9 / 448 KiB** gzip (largest chunk 181.6 KiB);
  native **4/4** at Android **4,246,775 B** HBC / **3,143,237 B** JS and iOS
  **4,234,047 B** / **3,135,038 B** against 4.26/3.16 MB caps; startup **9/9**
  (cold 348 ms paint / 2,731 ms app-ready, repeat 40 / 299 ms, 181.8 KiB startup
  JS, 251.9 KiB wire); E2E **13/13**; tabs **10/10**; routes **37/37**; offline
  **8/8**; OCR **3/3**; shims **2/2**; free-tier **13/13**; secret scan clean
  (242 files); a11y pass with 2,444 44 px warnings and no WCAG AA failure.
  Screenshots were not refreshed and the UI was not visually reviewed.
- **Release state** — tagged `v1.1.1`, deployed to
  https://trainer-companion-wjxl2c.freebuff.site (entry `index-Co9ZtVNy.js`,
  service worker `3ac4d4015676`), GitHub release with SBOM asset. Hashes, live
  startup numbers and deploy times are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).

### Release history

| Tag | Date | Web entry / service worker | Record |
|---|---|---|---|
| `v1.1.1` | 17 Dec 2026 | `index-Co9ZtVNy.js` / `3ac4d4015676` | [`CHANGELOG.md`](CHANGELOG.md), `docs/OPERATIONS.md` |
| `v1.1.0` | 17 Dec 2026 | `index-BAe6rBN1.js` / `41f1c24c1474` | Roadmap 1.0 parity pass |
| `v1.0.2` | 17 Dec 2026 | `index-BNIfWOMz.js` / `55045806f14e` | Pro local features, `/blog`, smaller bundles |
| `v1.0.1` | 14 Dec 2026 | `index-CWL_cPe7.js` / `136f1ee3dfdb` | C11-2 fix, version truth |
| `v1.0.0` | 13 Dec 2026 | `index-Dk7wTeS5.js` | First release candidate |

## Not built — what the app does not promise

- **No PvP turn simulator, PvP team builder, or gym defender ranking.**
- **No game-server access, spoofing, auto-transfer, queue priority or paywalled
  accuracy, scanning, party builder or local export.**
- **No native keyboard extension, signed native build or store listing yet.**
- **No live rotation, weather or event feed.** The bundled rotation is labelled
  sample data. Remote bundle refresh is not built and no update endpoint is
  configured.
- **No automatic sync, signed expiring party pages, widgets/Live Activity,
  extra locales or tablet layouts.** Automatic sync is not built and not sold.
- **No map, nearby radius, routes or temporary location sharing.**
- **No hosted relay, global matchmaking queue, public group discovery or
  moderation server.** Bring-your-own Supabase Realtime is optional and public,
  not end-to-end encrypted.
- **No remote crash reporting, funnel dashboard, live notifications feed,
  billing or store purchase flow.** Pro can be unlocked locally for evaluation.

## v2.0 — finished

These criteria stay in force for the owner work after the repo finish:

- Every Pro row works or is removed; no row is a promise; the free loop stays
  intact.
- Every "unproven" item is closed or re-labelled; data is real, signed and
  within SLO.
- Zero known P0/P1 bugs; crash-free ≥ 99.5%; cold-start targets met;
  accessibility and localization QA passed; 200-screen OCR gate published.
- Billing compliant; store listings live; support, privacy, terms and data
  ledger public.
- A new trainer installs, scans, builds a party and joins a raid without help in
  under five minutes.
- Activation and retention targets met for eight consecutive weeks, or the
  roadmap revised with the evidence that replaced them.
- The "never" list untouched: no paywalled accuracy, scanning or party builder;
  no ads in a live event; no game-server access.

## Release gates (every build)

The card scorecard is [`FINISH.md`](FINISH.md); the runbooks own the procedures.

**Build**: typecheck; full test suite; `perf:native`; `perf:budget`; web and
admin production builds when touched.

**Experience**: EN and JA copy; loading/empty/error/offline/permission states;
accessible names and 44 px targets; reduced motion; primary job in three taps or
one Quick Find result.

**Truth and privacy**: provenance and stale/sample labels correct; data map
updated; no secrets in the client; no new network call without disclosure.

**Release**: version and What's new; SBOM attached to the release; rollback path
exercised for web cache and data bundle (native with C13); device smoke test
recorded or marked unrun.

## Risks

| Risk | Mitigation |
|---|---|
| IP/ToS action | No game-server access, no official art, disclaimer, legal review before monetization |
| Upstream data licence change | Source ledger, fixtures, validation, sample fallback, replaceable adapters |
| OCR regression on a device | 200-screen gate, per-device profiles, confidence floor, manual fallback |
| Public relay privacy incident | Honest public-relay label, local block/report, no plaintext app archive |
| Billing rejection/refund abuse | Server-side receipt validation, compliant copy, grace periods (after H2) |
| Bundle growth | Existing gates, lazy chunks, measured caps, weight noted in review |
| Single-maintainer bus factor | CI, docs, drills, admin tooling, reproducible fixtures, this plan |
| Scope creep / fake Pro rows | Five-row real Pro list, "never" list, no-promise rule |
| Native build environment | EAS cloud builds, documented prebuild, CI export gate without SDK |
| Live data outage | Last-good bundle, stale banner, paused live claims, source health |

## From here

1. Choose the licence and get the legal review (B1, B7, B8, C12).
2. Create one Supabase project and two test accounts (C8, A4).
3. Sign and install one Android and one iOS build (C13, A8).
4. Run the hosted relay, reminders/shares and 200-screen OCR passes (C9, C11,
   C10).
5. Finish store listings, support inbox and privacy labels (G2–G5, H9 email).
6. Connect a licensed live source and run the 7-day freshness check (H1, I5).
7. Start billing and the remaining v2.0 rows after those pass.

## What we will not build

Game automation, spoofing, auto-transfer or game-login features; paywalled
accuracy, scanning, party building or local export; ads during a live event;
queue priority or paid speed; unlicensed leak/scrape feeds; a second settings
screen for every feature; a chat that calls itself private while the relay can
read it; a map that pretends to be live; a Pro row that is only a promise.

## Cadence

Every release uses the gates. When an owner gate closes, record the evidence in
`FINISH.md`, update this file and `docs/STATUS.md`, and re-score. Monthly:
re-check the SLO table, drill dates, dependency alerts and the data freshness
clock. Quarterly: review risks and decide whether the v2.0 date holds.

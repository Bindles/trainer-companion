# Trainer Companion — Roadmap 1.0

Version 1.0 · 17 December 2026. Living plan, started 4 December 2026. This is
the plan the work is measured against. Roadmap 1.0 adds the feature-parity
board: every Poke Genie feature and the Campfire social features, with the
built, planned and blocked ones named. Every horizon has a goal, a small set of
deliverables and exit criteria that can be checked. Anything that does not move
an exit criterion is out of scope.

## The destination

A trainer opens Trainer Companion **before a raid, in a lift, on bad Wi-Fi** and
gets a useful answer in under ten seconds without an account:

1. What is worth doing in the next three hours.
2. Which six Pokémon to bring, for the lobby they are actually in.
3. What their collection is worth keeping, and what to do next.

An account is optional. A subscription is optional. The app never touches the
game server, never uploads a screenshot, and never presents sample data as live.
When it is finished, every screen answers: *what is this, what can I do, what
happens if I tap, and what is it based on?*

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

## Feature parity — Roadmap 1.0

The app is measured against two companion products trainers already use:
**Poke Genie** for collection and battle tools, and **Niantic Campfire** for
social play. These tables cover the feature lists trainers see in both products
and say plainly where Trainer Companion stands. “Built in v1.1.0” means the
feature is in the v1.1.0 release and its checks pass. Nothing
here is faked: a feature that needs a live game feed, a hosted service, a map
or a native extension stays planned or blocked until it is real.

### Poke Genie parity

| Poke Genie feature | Status | Where / gap |
|---|---|---|
| Appraisal scan / screen-reading IV checker | **Built (web verified); native device gate pending** | Auto IV on the Android, iOS and web builds; the native OCR device gate (FINISH C10) still needs a real-device check. Photo import; low confidence opens review and never auto-saves. `/scan` |
| Screenshot import and batch scans | **Built** | Photo import, 30-screenshot batch, Scan history. Box → Scans |
| Manual IV check from CP, HP and level | **Built in v1.1.0** | Catch Check accepts optional HP (1–2000) and level (1–50, half steps); a known level replaces the encounter range and the chosen mode sets the IV floor. `/tools/catch` |
| IV before catch (CP → possible IVs, hundo check) | **Built** | Catch Check, perfect CP and raid catch CP ranges. `/tools/catch` |
| PvP IV calculator (Great, Ultra, Master; 4,096 spreads) | **Built** | IV Lab ranks every legal spread; exact lookup of rank, percentile, level, CP and build dust; Mega and Shadow forms are selectable. Battle → IV Lab |
| PvP rank in the collection | **Built** | Box PvP facet and rank sort; a rank chip on owned Pokémon. Box, Pokémon |
| Battle simulator / raid team builder | **Built** | Six-slot party from the local box; DPS/TDO/TTW, win verdict, party power, mega, weather, dodge, friendship, remote penalty and survival modes; saved parties and share codes. Boss, Battle |
| PvP battle simulator / PvP team builder | **Not built** | IV Lab ranks PvP spreads and the party builder plans raid parties; there is no turn-by-turn PvP simulator or PvP team builder. Planned for a later release. |
| Moveset ranking | **Built** | Best neutral movesets in Dex and Pokémon detail; the same cycle model picks the best legal pair for counters and parties. It is a cycle projection, not a turn-by-turn simulator. |
| Pokédex (stats, types, moves, forms) | **Built** | 1,623 forms, base stats, types, legal moves, best movesets, owned count, generation filter and dex gaps. `/dex` |
| Notable CP / max CP | **Built in v1.1.0** | Dex shows max CP at L40 and L50 plus L20/L25 raid catch CP ranges; boss screens and Catch Check show catch CP. |
| Type effectiveness tool | **Built** | Type Lab covers attack and dual-type defence with the published multipliers. `/types` |
| Name generator | **Built** | Presets and tokens, auto-name on scan, single and batch rename, and the 12-character game limit. Box, Pokémon |
| Poke Genie keyboard (IV checking inside Pokémon GO) | **Not built** | Needs an iOS/Android keyboard extension; planned for a later release on native. The web build cannot ship one. |
| Scan organizer | **Built** | Scan history keeps the last 500 reads with All/Saved/Review filters. Box → Scans |
| Collection management | **Built** | Box search, facets (lucky, shiny, shadow, PvP, hundo, tagged, marked), sorts (recent, CP, IV, PvP rank), tags, notes, favourite flag, bulk tag and transfer, Pro box history and undo. |
| Favourite colours and side-by-side compare | **Built in v1.1.0** | Five colour marks (red, blue, green, yellow, purple) toggled on the Pokémon page, shown as a dot on Box rows and filtered by the Marked facet. Marks live in settings and travel with cloud backups. Select two Pokémon in Box and tap Compare 2 for a side-by-side view of CP, level, IVs, moves and PvP ranks. Box, Pokémon. |
| Power-up cost simulator | **Built** | Per-Pokémon budget to L40, L45 and L50 with shadow/purified multipliers; Pro power-up optimiser ranks upgrades. Pokémon, Pro |
| Purification simulator | **Built in v1.1.0** | Shadow Pokémon show IV +2 (capped 15), level raised to trainer level (up to L25), new CP, Return replacing Frustration and the 10% cheaper power-ups. The game shows the exact purify cost; the catalogue has no per-species cost table. |
| Evolution CP preview and evolution tree | **Built in v1.1.0** | The catalogue carries buddy distance, gender ratio and GO evolution branches (candy, items, lures, day/night, buddy distance, trade and other conditions) from PokeMiners and PokeAPI. Dex entries show the evolution family tree with L40 CP; owned Pokémon show an evolution CP preview at the same level and IVs. Quest templates add Buddy hearts, treats, Incense, catches/defeats, raids/Max Battles and Excellent Throws; unknown quest types show a generic **Special condition** label. Dex, Pokémon |
| Gym battle simulator / defender ranking | **Not built** | Raid and PvP simulation are built; gym defence needs gym/NPC data and is planned for a later release. |
| Remote Raid Coordinator (global queue) | **Partial — needs a service** | Raid Hub hosts and joins rooms by code or link; the Team Up board lists open lobbies over the optional relay. There is no global matchmaking queue, host approval or queue position, and no hosted relay is configured here. |
| Share and export | **Built** | Local JSON/CSV export, Move to a new phone, party share codes and read-only share pages, trainer, meetup and catch SVG cards and `.ics`. A catch card downloads on web or opens the share sheet on a phone. |

### Campfire parity

| Campfire feature | Status | Where / gap |
|---|---|---|
| Map of nearby raids, eggs, Max Battles, routes and posts | **Blocked — needs data** | Needs a live game feed and a map/location provider. Trainer Companion has no game-server access and no location permission, so it does not draw a fake map. |
| Nearby activity list | **Partial** | Today, Raids, Meetups and Team Up boards list local and shared activity; there is no location radius or “nearby” feed. |
| Team Up raid matchmaking | **Partial — needs a service** | Host and join raid rooms with a code or invite link; opt-in Team Up board lists open lobbies. No queue, reservation, host approval or position; the public relay is optional and not configured here. |
| Flares (15-minute signal and flare chat) | **Built in v1.1.0** | Raid Hub lights one 15-minute flare on the selected boss with a 1-second countdown, opens a flare chat room with a Copy code button; Put out ends it. Local-first; other devices join only when the relay is set up. No map or nearby radius. |
| Meetups (create, RSVP, reminders, invites) | **Built** | Local planner with strict date/time, capacity, duration, edit in place, Going/Maybe/Can’t RSVP, 30-minute local reminder, plain-text invite, `.ics`, RSVP poll room and Today card. |
| Safety: report and block | **Built** | Chat → Safety keeps local reports and blocks; blocked hosts are hidden from the Team Up board and rooms. Reports stay on the device and can be copied for the support email. |
| Groups and communities | **Built in v1.1.0 (local-first)** | Meetups keeps up to 12 groups with a name, home base, optional note, up to 20 circle members, an on-demand linked chat room and Copy invite with the room code. Groups stay on the device and are excluded from cloud backups. There is no public group discovery or relay listing. |
| Direct and group messages | **Partial** | Local-first chat rooms with codes, relay, raid/trade/poll cards, replies, reactions, pins, typing, presence, read markers, edit and delete. A `dm` room kind and a Message action on Trainer Network open or reuse a room for one trainer. There is no separate DM inbox, and the optional relay is public, not end-to-end encrypted. |
| Friends list | **Built** | Trainer Network keeps up to 100 trainer codes locally with team/search/favourite filters and recent raid suggestions; excluded from cloud backups. |
| Profile and identity | **Built (local)** | Own trainer card, name, handle, 12-digit code, team, level, bio and favourite type; optional account sign-in for identity and manual backup. Linking a Niantic or Scopely ID is not applicable and not built. |
| Posts and catch cards | **Built in v1.1.0 (local)** | Trainer, meetup and per-catch SVG share cards exist. Trainer Network has a local catch feed of up to 30 Box snapshots with Share card and Remove. The feed stays on the device, is excluded from cloud backups, and sharing a card is always an explicit tap; there is no public posts network. |
| Community events and event checklists | **Built (sample data)** | Today events, Event Checklists and event reminders work on the bundled sample rotation; live events need a licensed feed. |
| Notifications | **Partial** | Daily reset reminder, per-meetup reminders and per-event reminders on native; no live rotation or egg alerts because there is no live feed. |
| Temporary location sharing (one hour) | **Not built by design** | No location permission, no map and no location upload; the app stays local-first. |
| Routes | **Not built** | A Pokémon GO game feature that needs live route data; out of scope unless licensed data arrives. |

### What “most of Campfire” means here

Trainer Companion covers the social jobs a raid group does before and around
the lobby: friends, a room code, raid cards, Team Up listings, meetups with
reminders, RSVP polls, flares and flare chat, and event checklists. The parts
that are not built need something this project does not have: a live game and
map feed (map, nearby raids, routes, live notifications), a hosted service
(global queue, groups discovery, relay moderation) or a deliberate privacy
choice (location sharing). v1.1.0 ships the repo-owned gaps: local-first
Groups, DM rooms, per-catch share cards with a local catch feed, and favourite
colour marks with side-by-side compare.

### v1.1 — parity pass (released 17 December 2026)

**Shipped in v1.1.0:** catch cards and the local catch feed
(`apps/mobile/src/catch-posts.ts`, `share-card.ts`, Trainer Network); local-first
Groups on Meetups; DM rooms with the Message action on Trainer Network;
five colour favourite marks with the Box compare view; purification preview,
Dex max CP and L20/L25 catch CP; Catch Check HP/level; and evolution data in
the catalogue with the Dex evolution tree, CP preview, buddy distance and
gender ratio (PokeMiners game master and PokeAPI species CSV). Tests cover
their models, screen wiring, settings/cloud-backup rules and budget guard.
Release gate on 17 December 2026: typecheck, **734 tests / 103 files** with
coverage **74.61 / 63.56 / 69.08 / 77.96%**, catalogue **90.7 / 100 KiB gzip**
and **65.4 / 70 KiB brotli**, web **9/9 at 446.6 / 448 KiB**, native **4/4** at
Android 4,249,681 / 3,148,774 B and iOS 4,236,132 / 3,140,575 B, startup
**9/9** (cold 368 / 2,519 ms, repeat 44 / 332 ms), routes **37/37**, offline
**8/8**, fresh E2E **13/13**, two-tab **10/10**, browser OCR **3/3**, Supabase
shims **2/2**, free-tier **13/13**, secret scan clean, and accessibility in
EN/JA at 320/420 px including the Dex evolution tree (2,444 44 px warnings, no
WCAG AA failure). Tagged `v1.1.0` and deployed on 17 December 2026 (entry
`index-BAe6rBN1.js`); preview and production passed the 24-check smoke
(production after a cached old shell refreshed).
Screenshots were not refreshed and the UI was not visually reviewed.

**Still open:**

1. **Native Poke Genie keyboard** — a keyboard extension that gives a compact
   IV/PvP lookup and copies a name without leaving the game; iOS and Android
   only, with a privacy note (no network).
2. **Gym defender ranking** — only with honest gym/NPC data, otherwise remove
   the row from the Poke Genie claim.
3. **Release gates** — fresh screenshots, visual review, and the owner-blocked
   device, hosted and deploy gates below.

Owner-blocked items stay in the Stage 2 table below: hosted Supabase project,
two devices, live data licence, map provider, signing and store accounts.

## Finish line

Status: 17 December 2026. The v1.0 product is built: 37 routes, the free core loop, optional accounts,
chat, meetups, raids and a public blog. v1.1.0 is tagged at `d4d83c3` and deployed; it adds
the Roadmap 1.0 parity pass, evolution data and previews, the purification
preview, raid flares and local-first groups. What remains is release truth,
owner decisions and v2.0 rows that need a service, a device or a store. This
section is the short path;
[`FINISH.md`](FINISH.md) owns the 13 release cards and
[`PLAN-100.md`](PLAN-100.md) owns the task list.

### Definition of done

All four must be true. Most of the missing evidence needs you.

1. **Release truth** — all 13 cards in `FINISH.md` are DONE with evidence.
2. **Product truth** — every v2.0 exit criterion in this file is met, and every
   Pro row is real or removed.
3. **Engineering truth** — every gate passes in CI on the shipped commit, and
   on a real device where the gate says so.
4. **Support truth** — a stranger can install, use, recover, report a problem
   and delete their data without private help.

### The four stages

| Stage | State | Exit |
|---|---|---|
| **1. Code-owned finish** | **done in this tree** (14 Dec) | Every code-owned task in this pass is closed; the remaining repo items are per release or later. |
| **2. Owner-owned gates** | **blocked** | Licence and legal review, one Supabase project and two accounts, two phones, the 200-screen OCR gate, signed builds and rollback. |
| **3. Store-ready** | **blocked** | Store listings, privacy labels, sandbox billing, internal tracks, crash reporting. |
| **4. v2.0 product** | **partly blocked** | Real signed data feed, automatic sync, billing and widgets need stages 2–3; box history, custom alert rules and static party share pages are built locally. |

### Closed in stage 1 (14 December 2026)

- **Support file** — More → Data and storage writes
  `trainer-companion-support-YYYY-MM-DD.json` with the version, platform,
  catalogue, counts and settings flags. It has no box contents, names, codes,
  chat text or identifiers. Unit tests try to inject canaries and prove they
  are absent.
- **Offline and error gate** — `bun scripts/e2e-offline.ts` runs the production
  build under a real service worker. Six core routes reload with the network
  off, and an aborted catalogue download shows a message with a **Try again**
  button that recovers the app.
- **Decoder fuzz** — seeded tests throw about 3,000 untrusted or varied import
  and share inputs at the decoders, plus 250 round trips. No decode throws, and
  invalid payloads fail with typed errors.
- **Coverage floor** — `npm run test:coverage` runs in CI. Measured 75.6%
  statements, 63.9% branches, 68.9% functions and 78.4% lines; the gate holds
  74/62/67/77.
- **Architecture** — [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and three
  ADRs: local-first repository, web lazy chunks, on-device OCR and no game
  server.
- **Gates** — typecheck 0; **593 tests / 82 files**; web **9/9 at 445.0 / 446
  KiB**; 37 route reloads; accessibility pass in EN/JA at 320/420 px; offline
  gate pass. `FINISH.md` still scores **8/13** because five cards need you.

### Stage 2 — what only you can provide

| Need | Cards / tasks | Exact ask |
|---|---|---|
| Licence and legal review | B1, B7, B8 | Pick the licence; counsel reviews privacy, terms and the fan disclaimer. |
| One Supabase project, two test accounts | C8, A4 | Project URL, publishable key, Google/Apple/GitHub providers, redirect URLs, migration `0001`. |
| Two phones on different networks | C9, A5, C11 | One Android and one iOS device; notification permission, Files and Calendar apps. |
| 200 OCR screens | C10, A6 | 100 per platform (50 EN, 50 JA) and the first 1,000-read beta log. |
| Signing and store accounts | C13, A8, G2, G3, G5 | Apple, Google and EAS access; listing copy and assets; staged rollout plan. |
| Live data source | H1, E6, I5 | Terms that allow the use, plus a 7-day freshness run. |
| Support inbox | H9 | A monitored `support@trainercompanion.app` and a public URL. |
| Billing sandbox | H2 | Products in the stores, sandbox purchase, restore, cancel and refund. |

### Critical path

1. Licence and legal review (B1, B7, B8).
2. Supabase project and two accounts (C8); run the nine-row checklist.
3. Two phones: hosted relay (C9), reminders and shares (C11).
4. 200-screen OCR gate (C10) on the same devices.
5. Signed builds and rollback (C13); then store listings (G2, G3, G5).
6. Live data source and 7-day SLO (H1).
7. Billing sandbox (H2) and the Pro rows that need a service.
8. v2.0 rows: sync, hosted pages, widgets, locales, tablet.
9. Re-score `FINISH.md` and this file with evidence. Remove any Pro row that is
   still a promise.

Box history and undo, custom alert rules and static party share pages are now
built locally in this tree (15 December 2026). Box history is a 100-entry local
log of edits, power-ups, renames and transfers on the Box and Pokémon screens,
with Undo for the newest change (a transfer restores the Pokémon); history is
excluded from cloud backups and cleared by a cloud restore. Custom alert rules
watch bosses or weather-boosted types on Today, using the bundled rotation and
the manual weather setting, with sample, stale and manual-weather labels kept
visible. Static party share pages copy or share a link to the existing
read-only `/party/<code>` web page; the link carries the party code and is not
signed or expiring. Free trainers see the Pro offers on Box, Today and Raid Hub.

What is left in the repo after stage 1 is small: repeat the EN/JA copy review
per release and finish the later internal checks in `PLAN-100.md`. None of them
moves a blocked card.

## Where v1.0 stands

| Area | State |
|---|---|
| App | Expo / React Native 0.88, 6 tabs, 32 routes + 4 modals, Vite web harness |
| Data | 1,623 forms (1,066 with evolution rows, 497 branches), 301 moves, 33 bosses, 6 events, 5 cups; 711 KB raw / 90.7 KiB gzip / 65.4 KiB brotli |
| Core loop | Auto IV (web verified), box, dex with max CP, catch CP, evolution tree and buddy/gender data, IV Lab (4,096 spreads), PvP ranks, Catch Check with optional HP/level, purification preview, evolution CP preview, triage, party builder, Today, raids |
| Social | Local-first chat, room codes, DM rooms, raid lobbies, 15-minute raid flares and flare chat, trades, polls, Trainer Network, catch feed, Meetups with local-first raid groups, Team Up board, shared community relay / optional bring-your-own Supabase broadcast |
| Accounts | Optional Google/Apple/GitHub, local dashboard, manual cloud backup (RLS migration + local integration suite) |
| Quality | 734 tests / 103 files, coverage 74.61 / 63.56 / 69.08 / 77.96 (floor 74 / 62 / 67 / 77), typecheck, web 446.6 KiB gzip (448 cap), native 4.26/3.16 MB cap |
| Release | CI verify job, native export gate, scheduled data refresh, admin data console; v1.1.0 live on web (`index-BAe6rBN1.js`), tags pushed for v1.0.0, v1.0.1, v1.0.2 and v1.1.0 |

### Shipped in the 1.0 social build (8 December 2026)

- **Trainer Network** (`/friends`) — trainer card, 12-digit code, local circle of
  up to 100 trainers, search/team/favourite filters, inline edit, recent
  raid-host suggestions, and share/copy. Codes and notes never enter a cloud
  backup.
- **Meetups** (`/meetups`) — local plan board with strict date/time validation,
  RSVP, 30-minute reminders, plain-text invites, and a chat room with an RSVP
  poll. Upcoming/past boards, a 30-plan cap, Today's next-meetup card and More
  entry points.
- **Team Up board** — opt-in publishing of an open lobby to a fixed relay room,
  with open/recent/joinable filtering, room-code joins and full/complete/stale
  cleanup. It is discovery, not a queue: no reservation, host approval or
  position, and the room code is the commitment.
- **Parity boundary** — IV scanning, PvP ranks, name generation, raid counters
  and party maths were already here. A live map, flares, global matchmaking and
  a server-mediated remote-raid queue still need location/game feeds or a hosted
  service; the app does not fake them.

### Shipped in the follow-up delivery (9 December 2026)

- **Move to a new phone** (`/move`) — signed-out JSON migration with a summary
  before the one confirmed replace; cloud backup stays the optional signed-in
  path.
- **Report and block** — local-only safety controls in Chat and the Team Up
  board, with a copied report receipt and an explicit public-relay disclosure.
- **Share cards and `.ics`** — trainer and meetup SVGs plus a calendar file,
  generated on the device and shared as a cache file with the iOS SVG
  (`public.svg-image`) and calendar (`com.apple.ical.ics`) UTIs; text fallback.
  No relay.
- **Truthful notifications and local counts** — a real daily-reset reminder on
  native, no fake rotation/egg switches, per-meetup and per-event reminders on
  their own screens, and opt-in local usage counters with a transparency card.
  Delete everything also clears these new stores and the block list, then resets
  settings.
- **Account lifecycle** — export first, delete backups, sign out everywhere,
  request identity deletion and erase the device, in that order.
- **Post-deploy smoke** — `npm run smoke:prod` and a six-hour GitHub workflow.
- **Engine hot path** — party build median 36.1 → 4–6 ms on a 2,000-Pokémon
  box, warm p95 8–25 ms; survival modes median near 20 ms. One value-only
  multiplier path, per-form move caches, lazy boss survival for DPS modes, and
  scratch result objects. Heap holds flat over 25 builds, and golden tests pin
  one DPS and one survival party.
- **Web save records** — a chat send writes one message record, the order and
  the rooms; the box and scans are not cloned. A save writes only changed
  records in one revision transaction, and older single-record snapshots
  migrate on load. On the 2,000-Pokémon / 1,200-message benchmark, chat save
  p95 fell from 9.9 to 2.0–2.1 ms (about 4.9×) and the clone from 5.6 to
  0.2 ms; the heap peak around 20 saves fell from +1.51 to +0.65–0.74 MiB
  (about half). Rapid chat saves still share a 120 ms window; a 12-send burst
  40 ms apart writes 24 records and 1.0 ms of clone with it, against 6 whole
  snapshots and 29.6 ms before (30 and 13.9 ms at 4× against 8 and 398.5 ms).
  The loaded state is unchanged, the tab-conflict and migration tests pass,
  and flush/close force a pending window.
- **Web startup** — event detail, the OCR scanner and cloud restore now load on
  demand, and the engine package tree-shakes unused modules. Cached OCR profiles
  still load with the startup snapshot to keep the first screen's old timing.
  Entry JS fell from 219.3 to 188.6 KiB gzip (432.0/440 total). Cold app-ready
  fell from 2,691 to 2,501 ms and startup JS from 220.4 to 188.9 KiB; a repeat
  visit painted in 48 ms (52 ms before) with no app JS from the network. Cold
  first paint stayed at 364 ms because the static shell already paints before
  React.

### Released v1.1.0 (17 December 2026, web)

- **Poke Genie parity tools** — a Shadow Pokémon page now previews purification
  (IV +2 capped at 15, level to trainer level up to L25, new CP, Return replaces
  Frustration, 10% cheaper power-ups). Dex entries show max CP at L40 and L50
  plus L20/L25 raid catch CP ranges. Catch Check accepts an optional HP and
  level so a trainer can narrow a CP to exact spreads (level 1–50, half steps).
- **Campfire-style flares** — Raid Hub lights one 15-minute flare on the
  selected boss, shows a 1-second countdown, opens a flare chat room with a Copy
  code button; Put out ends it. Stored in local settings, excluded from cloud backups, cleared
  by a cloud restore or **Delete everything**. It is local-first and reaches
  other devices only through the optional relay; there is no map or radius.
- **v1.1 local parity pass** — Meetups adds local-first raid groups (up to 12
  groups, 20 circle members each, linked room and invite). Trainer Network adds
  a Message action that opens or reuses a `dm` room and a local catch feed of
  up to 30 posts. The Pokémon page shares a catch as an SVG card and adds or
  updates it in the feed. Box adds five favourite colour marks, a Marked facet,
  and a Compare 2 card for two selected Pokémon. Groups and catch posts are
  excluded from cloud backups; favourite marks travel with the collection and
  local JSON exports. Docs, parity tables, changelog and budget guard are
  updated together.
- **Evolution data** — PokeMiners game master adds `buddyKm`, GO evolution
  branches and conditions; PokeAPI species CSV adds gender rates. The bundle
  covers 1,066 forms with buddy/gender/evolution data and 497 branches across
  468 forms. Evolution quest templates add Buddy hearts, treats, Incense, type
  catches/defeats, raid and Max Battle wins and Excellent Throws. Zygarde
  Cells and every item/lure code have EN/JA labels; unknown item codes fail
  fixture extraction and bundle validation. Zygarde 10%, Minior and Oricorio
  aliases connect their primary Dex forms, and alternate forms inherit traits.
  Dex entries show the evolution family tree with L40 CP and requirement
  labels; Pokémon detail shows an evolution CP preview at the same level and
  IVs, including Shadow targets. Unknown quest types keep the generic **Special
  condition** label; all shipped branches currently map to explicit steps.
- **Roadmap 1.0** — this file now carries the full Poke Genie and Campfire
  parity boards, the v1.1 parity pass and the owner-blocked asks.
- **Release gate and deploy** — typecheck exit 0; **734 tests / 103 files**;
  coverage **74.61% statements / 63.56% branches / 69.08% functions / 77.96%
  lines** against the 74/62/67/77 floor; catalogue **90.7 / 100 KiB** gzip and
  **65.4 / 70 KiB** brotli; web budgets **9/9** at **446.6 / 448 KiB** gzip
  (largest chunk 183.2 KiB; cap raised from 444 for the 1.1.0 blog post);
  native **4/4** at Android **4,249,681 B** HBC / **3,148,774 B** JS and iOS
  **4,236,132 B** / **3,140,575 B** against **4.26/3.16 MB** caps (measured
  artifacts plus ~10 KB jitter; raised from 4.22/3.10 for evolution data);
  startup **9/9** (cold 368 ms first paint / 2,519 ms app-ready, repeat 44 /
  332 ms, 183.4 KiB startup JS and 253.6 KiB total). Browser gates: fresh E2E
  **13/13**, routes **37/37**, offline **8/8**, two-tab **10/10**, browser OCR
  **3/3**, Supabase shims **2/2**, free-tier **13/13**, secret scan clean (242
  files), and accessibility in EN/JA at 320/420 px including the Dex evolution
  tree and v1.1 parity states (2,444 44 px warnings, no WCAG AA failure).
  Screenshots were not refreshed and the UI was not visually reviewed.
- **Release state** — `v1.1.0` is deployed to
  https://trainer-companion-wjxl2c.freebuff.site on 17 December 2026 (entry
  `index-BAe6rBN1.js`, service worker `41f1c24c1474`). Preview and production
  passed the 24-check smoke (production after a cached old shell refreshed),
  `/blog` returned 200 and serves the v1.1.0
  post, and live startup passed 7 of 8 checks (host catalogue 92.4–92.6 KiB on
  the wire; cold app-ready 2,623–2,668 ms, repeat 302–367 ms). Hashes, live
  numbers and rollback are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).

### Released v1.0.2 (17 December 2026, web)

- **Pro features** — box history and undo, custom alert rules on Today, and
  static party share pages in Raid Hub. The Pro screen marks five of its nine
  rows live and keeps four phase 2.
- **Bundles and budgets** — web JS fell from 450.5 to 430.7 KiB gzip; native
  exports measure Android 4,143,933 B HBC / 3,044,859 B JS and iOS 4,132,126 /
  3,036,664 B. Budgets fell from 452 to 436 KiB gzip for web and from 4.29/3.10
  to 4.16/3.06 MB for native.
- **Gates** — typecheck 0; 669 tests / 91 files; coverage 75.16 / 63.74 / 69.16
  / 78.32 against 74 / 62 / 67 / 77; startup 9/9 at 336 ms cold paint / 2,317 ms
  app-ready and 40 / 275 ms repeat; web budgets 9/9; native 4/4; offline 8/8;
  routes 37/37; fresh-install E2E 13/13; two-tab 10/10; free-tier 13/13;
  accessibility pass at 320/420 px in EN/JA covering the Pro screen, read-only
  party page, free/Pro party share, Quick Find (initial and no results), First
  run (steps 1–3), Scan modal (auto, pick, confirm, saved), party invite modal
  (valid and invalid code, Escape close, URL restore, import), Box rename form
  (all/selected scope, Apply), Pro box history (Box/Pokémon,
  expanded, undo, single, hidden, empty), Today alert rules (list, picker, add,
  remove, empty), boss lobby Advanced, raid top counters and Hunt Board row
  states, and event reminder, catch-check and customize switch labels and 24 px
  web targets. The raid top-counters toggle exposes `aria-expanded`; the
  party invite modal has dialog semantics, focus trap and Escape close; IV
  stepper buttons have readable labels; the rename close, bulk-rename text
  actions and Quick Find clear targets are 44 px; and the Scan modal On/Off
  chips have clear labels; static
  EN/JA copy test.
- **Release state** — `v1.0.2` is tagged at `7b1ce74` and deployed to
  https://trainer-companion-wjxl2c.freebuff.site on 17 December 2026 (entry
  `index-BNIfWOMz.js`, service worker `55045806f14e`). Preview and production
  each passed the 24-check smoke, `/blog` returns 200, and About showed
  **1.0.2 · December 2026** at 420 px and 360 px in English. Hashes, live
  startup and rollback are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).

### Released v1.0.1 (14 December 2026, web)

- **Tag and About agree** — `v1.0.1` at `18ad8e1` moves the app, report and
  package versions to 1.0.1 and adds the notification settings note. The live
  entry is `index-CWL_cPe7.js`; the preview and production deploys each passed
  24/24. The service worker moved to `136f1ee3dfdb` with 16 precache files, and
  the share card stays out of the cache. The live 1.6 Mbps startup was measured
  twice; the numbers are in [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).
  Signed native builds and the device tables are still open, so C13 stays
  blocked.

### Tagged v1.0.0 (13 December 2026)

- **Split-record web save** — the web store writes one record per top-level
  part and per chat message, plus the order and rooms. A save writes only the
  changed records and the revision in one transaction; a chat send no longer
  clones the box, scans or parties. Old single-record snapshots migrate on
  load. On the 2,000-Pokémon / 1,200-message benchmark, chat save p95 fell from
  9.9 to 2.0 ms (about 4.9×) and the heap peak from +1.51 to +0.74 MiB (about
  half). The stale-tab, dirty-fallback, cap-eviction and missing-record cases
  have browser proof.
- **Release board** — `FINISH.md` scores v1.0 with 13 binary cards. Seven are
  done; five still need a hosted Supabase project, real Android and iOS devices,
  or a CI remote.
- **v1.0.0 measured on 13 December** — 542 tests / 76 files; web 435.6 KiB gzip (440
  cap); cold first paint 452 ms and app-ready 2,580 ms, repeat 64 ms / 384 ms;
  Android 4,215,215 B HBC / 3,045,211 B JS and iOS 4,202,543 B / 3,037,196 B
  against 4.22 / 3.06 MB caps.
- **Deployed v1.0.0 on 13 December** — same 1.6 Mbps / 150 ms / 4× CPU profile,
  median of three, against https://trainer-companion-wjxl2c.freebuff.site: cold
  first paint 388 ms and app-ready 2,657 ms; repeat 48 ms / 295 ms, with no app
  JS. The site then served the same `index-Dk7wTeS5.js` as the local v1.0.0
  build, so that result held: cold app-ready was 77 ms slower and the repeat
  was 89 ms faster.
- **PLAN-100 wave 1 (13 December; live since 14 December 2026)** — 572 tests / 78 files; web
  438.2 KiB gzip (440 cap); startup 316 ms / 2,338 ms cold and 40 / 286 ms
  repeat; Android 4,228,994 B HBC / 3,052,354 B JS and iOS 4,215,867 B /
  3,044,163 B against 4.24 / 3.06 MB caps; accessibility, 36-route reload and
  client-secret gates green. The cap rose from 4.22 to 4.24 for the measured
  Quick Find and accessibility weight.
- **Release state** — the branch and the `v1.0.0` and `v1.0.1` tags are pushed
  to the public repository. The web build is deployed to
  https://trainer-companion-wjxl2c.freebuff.site: the v1.0.0 build on
  13 December, the `main` tree at `f8fae68` on 14 December
  (`index-Bvq_9La3.js`), then `v1.0.1` at `18ad8e1` (`index-CWL_cPe7.js`). Every
  deploy passed the 24-check production smoke. Every local gate ran: typecheck,
  the full suite, the free-tier audit, the admin and web builds, the native
  export, budgets, startup and both browser suites.

### Shipped in H0 (4 December 2026)

- **Quick Find** — one field over species (EN/JA/dex number), bosses, events,
  pages and scan; ⌘K / Ctrl+K; grouped, de-duplicated, keyboard navigable,
  offline. Page results open tab roots; route results switch tabs atomically.
- **Start here** — three first-run steps derived from real local state (scan,
  party, trainer card) with a persisted Hide.
- **Shell error boundary** — a render error shows a selectable message and a
  reset instead of a blank page.
- **Navigation truth** — modal close and back restore the route's URL (or the
  tab root for a screen that only exists in-session, never `/`); Dex, Dex entry,
  Data and Pro have real paths and one parser builds them on load.
- **Docs and gates** — README updated; native caps raised deliberately to
  3.82/2.76 MB for the measured Quick Find + checklist weight.

### Started in H1 (4 December 2026)

- **Onboarding v2** — the first-run modal is three real destinations (Auto IV,
  the raid party builder, the trainer card), resolved by the same module as the
  Today checklist. Auto IV now owns `/scan`, a reloadable link; the wizard ends
  with “Explore on my own”, not a Skip. Android back steps within it and the web
  dialog traps focus.
- **Empty-state CTAs** — an empty Box opens Auto IV; an empty Saved parties
  screen opens tonight’s party builder, or the boss list when the rotation is
  empty.
- **320 px headers** — tab-root subtitles now use the full header width and stay
  on one line in EN and JA; the More segmented control no longer wraps.
- 319 tests / 46 files; web 372.5 KiB gzip (205.2 largest); native 3.82/2.76 MB
  gate green.

### Still unproven

Native OCR/Auto IV on a device; the 200-screenshot accuracy gate; a hosted
Supabase OAuth round trip; a hosted relay with two real devices (the community
relay build path, BYO setup and wire protocol are implemented and tested
locally, but no hosted credentials were available); the CI verify job (this
workspace has no hosted backend); store billing; a live rotation feed; a weather
provider; automatic sync and signed, expiring hosted party pages; EAS release artefacts;
activation/retention instrumentation.

## How success is measured

Nothing is collected by default. H1 adds an **opt-in, count-only** telemetry
layer (random install id; no box contents, screenshots or identities) with a
panel showing exactly what is stored. Until then baselines are unknown and these
are goals, not claims.

| Metric | Target |
|---|---|
| Time to first saved scan | median < 90 s |
| 24 h activation | 60% of installs |
| Scan → party within 7 days | 35% |
| D1 / D7 / D30 retention | 35% / 15% / 8% |
| Quick Find use | 25% of sessions; zero-result < 8% |
| Data freshness | p95 < 6 h |
| OCR device gate | full read ≥ 98%, CP exact ≥ 99.5%, auto-save precision ≥ 99.5% |
| Crash-free sessions | ≥ 99.5% |
| Cold first paint | p75 < 2.5 s mid-tier Android |
| Native cold start | < 2 s to Today |
| Store rating | ≥ 4.6 |
| Silent uploads | 0 |

## Horizons

| Horizon | Theme | Window | Exit in one sentence |
|---|---|---|---|
| H0 | Find anything, start anywhere | shipped | A stranger can search the app and knows the first three things to do. |
| H1 | Daily-driver polish | next 14 days | No dead ends, no unlabeled controls, no ambiguous first run. |
| H2 | Truthful data | days 15–45 | A real, signed, versioned feed with a ≤ 6 h freshness SLO and rollback. |
| H3 | Confidence on device | days 45–90 | Native OCR passes a 200-screen device gate and ships through EAS. |
| H4 | Social that ships | days 90–150 | Private-enough rooms, trade matching, hosted pages and opt-in sync. |
| H5 | Platform and business | days 150–240 | Billing, widgets/Live Activity, localization and a store launch. |
| v2.0 | Finished | month 9–12 | Every Pro row real or removed; every claim proven; supportable. |

### H1 — Daily-driver polish (next 14 days)

1. **Onboarding v2** (shipped 4 Dec): each Start here step deep-links to its
   destination; empty Box/Parties have the same call to action; the modal ends
   with “Explore on my own”, not a dead Skip.
2. **Accessibility**: labels on every icon control, selected state on the tab
   bar, 44 px targets, large text, reduced motion, contrast re-check.
3. **Unhappy paths**: empty, loading, error and offline states for Box, Dex,
   Scans, Parties, Raid Hub and Chat; a reload escape hatch on the boundary.
4. **Quick Find**: recent searches (local, five, clearable), no-result paths to
   Dex and the boss list, hardware keyboard on native.
5. **Deep links**: every screen has a stable path and survives reload; party
   links open the invite modal.
6. **Settings IA**: Trainer / Scanning / Data & privacy / About, version, build
   and a What’s new screen.
7. **Instrumentation v0**: opt-in counts only, local buffer, transparency panel.
8. **Release checklist**: the gate below lives in the repo and is used per build.

Exit: fresh install → saved scan → party in ≤ 3 minutes signed out; every
interactive element named; every route has documented states; 250+ tests and
budgets green; version and What’s new reachable in two taps.

### H2 — Truthful data (days 15–45)

- Licensed rotation ingestion for bosses, events and cups with fixtures and diff
  review; sample data only as a labelled fallback.
- Bundle contract v2: semver, hash, signature, minimum app version, atomic swap
  and rollback.
- Remote refresh with ETag/brotli, native background task, web
  stale-while-revalidate; a failed refresh keeps the last good bundle.
- Freshness SLO p95 < 6 h; source health as a first-class screen.
- Admin publish workflow with diff, approve, publish, rollback and audit log.
- Weather: ship one provider with manual override, or remove the device option.
- Catalogue stays ≤ 110 KiB gzip / ≤ 75 KiB brotli.

Exit: a real bundle with `sampleRotation: false`; offline, corrupt, bad-signature,
downgrade and rollback tests all pass; 7-day freshness run; admin rollback
exercised; the weather setting is truthful.

### H3 — Confidence on device (days 45–90)

- Device matrix: four Android tiers incl. an OEM skin; three iPhone sizes; two
  current OS versions.
- 200-screenshot gate: 100 per platform, 50 EN + 50 JA; CP, species, IVs,
  full-read, auto-save precision/recall, p50/p95 latency.
- Per-device calibration and signed profile updates with offline fallback.
- Auto IV lifecycle: foreground service, permission denial, battery
  optimisation, ReplayKit start/stop, app backgrounding; no low-confidence save.
- EAS project, signing, internal tracks, versioning, JS-only OTA policy,
  rollback, CI builds.
- Opt-in crash reporting (counts + stacks only), symbol maps per build.
- Device performance: cold start, scan latency, memory on the low tier.
- Store asset drafts and privacy labels.

Exit: gate thresholds met on devices; 1,000 beta reads with false-save < 0.5%
and zero impossible saves; internal builds install/update/roll back; crash-free
beta ≥ 99%; cold start < 2 s p75.

### H4 — Social that ships (days 90–150)

- Decide and document room privacy: recommended private, invite-only rooms with
  E2E message bodies and a relay that only routes ciphertext. If E2E cannot ship
  in the window, keep the public-relay disclosure, rename the feature honestly
  and add blocking/reporting before calling it social.
- Report, block, leave, room deletion, rate limits and a documented abuse path.
- Trade matching (Pro): opt-in wishlist/spare matching, per-field visibility,
  never an automatic box upload.
- Hosted party pages (Pro): a static read-only page link is built locally; signed, expiring pages still need the phase-2 service.
- Automatic sync (Pro): opt-in, per-record conflict resolution, tombstones,
  device list and revoke. Manual backup stays free.
- Self-serve account deletion via a server-side function; export offered first.
- Security review: RLS, token storage, replay, deep-link hijacking, rate limits,
  dependency audit.

Exit: two real devices on different networks with no message loss; documented
threat model; opt-in trade matching with a report path; sync conflict suite and
verified deletion; 100 concurrent rooms / 1,000 messages load test.

### H5 — Platform and business (days 150–240)

- RevenueCat products mapped to the nine rows, restore, grace, refunds,
  localized prices, server-side receipt validation, plain-language paywall.
- Widgets and Live Activity for the next raid and current party, deep-linking to
  the right screen.
- Five additional locales, pseudo-locale screenshots, Japanese QA, translation
  memory.
- Tablet/foldable layouts; landscape only where it earns its place.
- Accessibility certification: VoiceOver/TalkBack scripts, large text, contrast,
  reduced motion, switch control.
- Support runbook, FAQ, opt-in crash/funnel dashboards.
- Store listing, screenshots, video, privacy policy, terms, support URL, age
  rating, legal review, fan-tool disclaimer.

Exit: sandbox purchase/restore/cancel/refund on both stores with offline
entitlement; widget updates within 15 minutes and opens the right screen; five
locales with no truncation; store review passed; support runbook live.

## v2.0 — finished

- All nine Pro rows real or removed; no row is a promise; the free loop intact.
- Every “still unproven” item closed or re-labelled; data real, signed and
  within SLO.
- Zero known P0/P1 bugs; crash-free ≥ 99.5%; cold-start targets met;
  accessibility and localization QA passed; 200-screen gate published.
- Billing compliant; store listings live; support, privacy, terms and data
  ledger public.
- A new trainer installs, scans, builds a party and joins a raid without help in
  under five minutes.
- Activation and retention targets met for eight consecutive weeks, or the
  roadmap revised with the evidence that replaced them.
- The “never” list untouched: no paywalled accuracy, scanning or party builder;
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

**Release**: version and What’s new; rollback path exercised (web cache, native
build, data bundle); device smoke test recorded or explicitly marked unrun.

## Risks

| Risk | Mitigation |
|---|---|
| IP/ToS action | No game-server access, no official art, disclaimer, legal review before monetization |
| Upstream data licence change | Source ledger, fixtures, validation, sample fallback, replaceable adapters |
| OCR regression on a device | 200-screen gate, per-device profiles, confidence floor, manual fallback, beta cohort |
| Public relay privacy incident | Private/E2E rooms or honest rename + moderation; no plaintext archive |
| Billing rejection/refund abuse | Server-side receipt validation, compliant copy, grace periods |
| Bundle growth | Existing gates, lazy chunks, measured caps, weight noted in review |
| Single-maintainer bus factor | CI, docs, admin tooling, reproducible fixtures, this plan |
| Scope creep / fake Pro rows | Nine-row contract, “never” list, horizon exit criteria |
| Native build environment | EAS cloud builds, documented prebuild, CI export gate without SDK |
| Live data outage | Last-good bundle, stale banner, paused live claims, source health |

## From here (next ten working days)

1. Choose the licence and get the legal review (B1, B7, B8).
2. Create one Supabase project and two test accounts; run C8.
3. Put the signed development build on one Android and one iOS phone.
4. Run the hosted relay checklist on the two phones (C9).
5. Run the reminder and share checklist (C11).
6. Collect 100 screens per platform and run the OCR gate (C10).
7. Record signed builds and the rollback (C13).
8. Fill the store listings and privacy labels (G2, G3, G5).
9. Connect a licensed live source and run the 7-day freshness check (H1).
10. Re-score `FINISH.md`; start billing and the v2.0 rows only after that.

## What we will not build

Game automation, spoofing, auto-transfer or game-login features; paywalled
accuracy, scanning, party building or local export; ads during a live event;
queue priority or paid speed; unlicensed leak/scrape feeds; a second settings
screen for every feature; a chat that calls itself private while the relay can
read it.

## Cadence

Weekly: one horizon, one deliverable at a time; Friday demo against its exit
criteria; update this file with evidence. Every release: the gates. Monthly:
re-score metrics, prune the backlog, re-check risks. Quarterly: decide whether
the v2.0 date holds and what evidence changed the plan.

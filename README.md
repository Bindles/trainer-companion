# Trainer Companion

An offline-first Pokémon GO companion for the moments that matter: a raid lobby,
a Community Day, or a box full of Pokémon you are trying to sort out. Scan an
appraisal on your device, rank your collection for PvP, build a six-Pokémon raid
party for the lobby you are actually in, and see what is worth doing in the next
three hours — without a login, a game-server connection, or an uploaded
screenshot.

> Unofficial fan-made tool. Not affiliated with, endorsed by, or sponsored by
> Nintendo, The Pokémon Company, Niantic or Scopely. No official artwork is used.

[![CI](https://github.com/Bindles/trainer-companion/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Bindles/trainer-companion/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live-demo-1E6B4B)](https://trainer-companion-wjxl2c.freebuff.site/demo)
[![Release](https://img.shields.io/github/v/release/Bindles/trainer-companion?label=release&color=1E6B4B)](https://github.com/Bindles/trainer-companion/releases)
[![Platforms](https://img.shields.io/badge/platforms-iOS%20%7C%20Android%20%7C%20web-1E6B4B)](#stack-and-project-layout)
[![Account](https://img.shields.io/badge/account-optional-1E6B4B)](#why-this-exists)

**Live site:** [trainer-companion-wjxl2c.freebuff.site](https://trainer-companion-wjxl2c.freebuff.site) ·
**Live demo:** [trainer-companion-wjxl2c.freebuff.site/demo](https://trainer-companion-wjxl2c.freebuff.site/demo) ·
**Build log:** [trainer-companion-wjxl2c.freebuff.site/blog](https://trainer-companion-wjxl2c.freebuff.site/blog) ·
**Source:** [github.com/Bindles/trainer-companion](https://github.com/Bindles/trainer-companion) ·
**Release record:** [`CHANGELOG.md`](CHANGELOG.md)

## Why this exists

A raid train gives you a few minutes at each stop. A Community Day gives you
three hours. In that time the useful questions are practical: Is this worth
keeping? Which six Pokémon should I bring? Which lobby am I actually in? What
is still worth doing before the event ends? A phone in one hand, gloves,
sunlight and a weak signal are part of the problem.

Trainer Companion starts from a simple rule: **the phone already holds the data,
so the useful answer should be computed on the phone.** The box, scans, parties,
plans and settings stay in local storage. The core loop works offline. An account
is optional, not a gate.

It is built for:

- **Raiders** who want a party for their real lobby (solo, duo, party of 3,
  remote lobby of 6, raid-hour crowd, or custom), not a generic top-ten list.
- **PvP players** who want to know which Pokémon and IV spreads are worth
  keeping without a spreadsheet.
- **Collectors** who want search, triage, PvP ranks and appraisal bars beside
  each Pokémon.
- **Privacy-minded players** who do not want to upload screenshots or connect a
  game account to get an answer.

The web demo at **`/demo`** opens with realistic sample data — 24 Pokémon, two
saved parties, three scan records and four chat rooms — so you can click through
the main screens without an account.

## Screenshots

All screenshots are real captures from the built web app, not mockups. They show
the seeded sample box with the browser clock pinned to 1 Dec 2026, inside the
bundled sample rotation. The app labels that rotation as sample data. See
[`docs/screenshots/README.md`](docs/screenshots/README.md) for capture steps.

| Today | Box | Raids |
|---|---|---|
| <img src="docs/screenshots/today.png" width="260" alt="Today screen with the Auto IV card, sample rotation notice and next-three-hours plan" /> | <img src="docs/screenshots/box.png" width="260" alt="Box screen with 24 sample Pokémon, PvP ranks, appraisal bars and search filters" /> | <img src="docs/screenshots/raids.png" width="260" alt="Raids screen with the Raid Hub and filterable sample bosses" /> |
| **Boss detail** | **Saved parties** | **Chat** |
| <img src="docs/screenshots/boss.png" width="260" alt="Gengar boss detail with lobby presets, a comfortable verdict and top counters" /> | <img src="docs/screenshots/parties.png" width="260" alt="Saved parties with a live box party and a frozen shared snapshot" /> | <img src="docs/screenshots/chat.png" width="260" alt="Chat rooms for raid teams, trades, battles and shiny hunts" /> |
| **Field Kit** | | |
| <img src="docs/screenshots/field-kit.png" width="260" alt="Field Kit with Catch Check, Hunt Board, Event Checklists, Trade Shelf and Search Builder" /> | | |

## Features

### Auto IV and Today

- **On-device scanning.** The web path uses local Tesseract; native paths use
  iOS Vision and Android ML Kit. Screenshots never leave the device.
- **Confidence has a brake.** Low-confidence reads open a review sheet and never
  auto-save. Clean reads can save automatically.
- **Batch import and history.** Pick up to 30 screenshots at once and keep the
  last 500 scans with All, Saved and Review filters.
- **Today.** A short list for the next three hours: events, raid timers, meetup
  cards, getting-started steps and opt-in local alert rules.

### Box, Dex and Battle

- **Box search and facets.** Real query syntax (`iv>90 tag:trade !lucky #150`),
  Top PvP, Hundo, Lucky, Shiny, tags, notes, favourite marks and side-by-side
  compare.
- **Triage and undo.** Bulk tag, rename and transfer. Pro box history keeps a
  recoverable log of changes and transfers.
- **PvP ranks in the collection.** Rank chips on owned Pokémon, plus IV Lab
  which ranks all 4,096 spreads with build dust for Great, Ultra and Master
  League.
- **Battle planner.** Cup calendar, eligible box counts, meta coverage and a Pro
  cup team builder. There is no turn-by-turn PvP simulator.
- **A full Dex.** 1,623 forms, base stats, types, legal movesets, best neutral
  movesets, max CP, raid-catch CP ranges and evolution family trees.

### Raid parties and bosses

- **Lobby-aware party search.** Six slots from your local box, with DPS, TDO,
  TTW, a win verdict, Party Power, friendship, weather, mega evolution, dodge
  and the remote damage penalty.
- **Power-up coaching.** Names the next fast-move breakpoint and its dust cost
  instead of only saying "power up".
- **Saved parties.** A local saved party reads your current box; a shared party
  keeps a frozen snapshot of its slots. Copy a code or send a read-only share
  page — the same code renders the same party.
- **Raids and Raid Hub.** Filterable boss list, host or join a lobby by code,
  light a 15-minute flare, and run the optional Team Up board.

### Field Kit, chat and meetups

- **Field Kit.** Catch Check (CP → possible IVs before you throw), Hunt Board,
  Event Checklists, Trade Shelf and Search Builder.
- **Local-first chat.** Raid team cards, trade boards, replies, reactions, pins
  and read markers. Messages save on the device; a relay adds live updates only
  when configured.
- **Trainer Network and Meetups.** Up to 100 local trainer codes, meetups with
  RSVP, capacity, a 30-minute local reminder, `.ics` export and local groups.
- **Safety and recovery.** Local report and block, JSON/CSV export, move to a
  new phone, recovery export for unreadable storage and Delete everything.

## How it works

```
upstream fixtures ──► versioned catalogue ──► pure TypeScript engine ──► screens
                                                │
                           scanner ──► OCR / bars / IVs ──┘

local repository (SQLite on native, IndexedDB on web) ──► app state
        │
        └── optional: manual backup or public relay (only when configured)
```

1. **The catalogue is built, checked and versioned.** `packages/data` fetches
   upstream fixtures, normalises them, validates every cross-reference and
   writes a versioned bundle. The app ships that bundle, so a cold start never
   waits for a data API.
2. **The engine has no IO.** `packages/engine` owns CP/IV maths, PvP ranks,
   party search, triage, counters, share codes and the Today model. It has no
   clock, network or storage access, so the app, admin console and data pipeline
   get the same answer.
3. **One product on two shells.** Expo and React Native run on iOS and Android.
   Vite and React Native Web run the same screens in a browser. A repository
   interface hides SQLite or IndexedDB from the screens.
4. **Scanning happens on the device.** Web builds use Tesseract.js; native uses
   iOS Vision and Android ML Kit. Profiles can update, but scans and failure
   samples stay local.
5. **The network is optional.** Sign-in and manual cloud backup are
   lazy-loaded. Chat works local-only until a relay is configured. The web build
   is a static bundle plus a small Worker, served with an offline service worker.

## Stack and project layout

**Stack:** React 19, React Native 0.88, Expo 58, React Native Web, Vite 8,
TypeScript 5.9, pure TypeScript engine, Tesseract.js 7, iOS Vision / Android ML
Kit, expo-sqlite, IndexedDB, Service Worker cache, Freebuff Sites + Worker,
Vitest 5, Playwright, GitHub Actions, CodeQL, CycloneDX SBOM, optional Supabase.

```
apps/mobile          Expo / React Native app, Vite web harness, landing site in web/site
apps/admin           Next.js data-QA console with reviewable overrides
packages/engine      pure TypeScript: CP/IV maths, PvP ranks, party builder, triage, Today
packages/data        ingest, normalise, validate, diff and publish versioned bundles
packages/scanner     pure screenshot pipeline: profiles, OCR text, bar quantisation, repair
modules/vision-ocr   native iOS Vision + Android ML Kit bridge and bar sampler
infra                generated SQLite DDL, CI workflows and scheduled data refresh
scripts              E2E, routes, offline, OCR, accessibility, budgets, smoke, drills
docs                 architecture, status, operations, threat model, ADRs, screenshots
blog                 Markdown build log, rendered by the app at /blog
```

The landing site is plain static HTML/CSS in `apps/mobile/web/site/`. Vite copies
it into `dist/site/`, the Worker serves it at `/`, and the service worker leaves
it outside the app-shell precache. The app shell stays at `/today` and `/demo`.

## Run it locally

Requires Node 20 or newer. Bun is optional for the site build and scripts.

```sh
npm install

# App preview (Vite dev server for the web app)
npm run preview:web        # http://localhost:5173

# Build the landing site + app + Worker, then serve with Wrangler
npm run site:build
npm run site:preview       # http://localhost:3000

# Native development build (Expo)
npm run mobile:start
```

`apps/mobile/deploy/` holds the Sites manifest, Wrangler config and Worker
source. `deploy/worker.js` is generated by `site:build` and is not committed.
The live root `/` serves the portfolio landing page; `/demo` opens the seeded
sample app without the first-run tour; `/today` is the normal app entry.

## Test it

```sh
npm run typecheck          # every package and app
npm test                   # builds the catalogue, then 742 Vitest tests across 105 files
npm run e2e                # Playwright web checks
npm run e2e:routes         # route reload matrix
npm run e2e:offline        # offline service-worker reloads
npm run e2e:a11y           # accessibility audits, EN/JA, phone + desktop
npm run e2e:ocr            # built OCR chunk and Scan screen import
npm run smoke:prod         # production checks after deploy
bun scripts/capture-screenshots.ts   # rebuild docs/screenshots from dist
```

Playwright needs Chromium once: `npx playwright install chromium`. CI also runs
the web build budgets, native bundle gate, free-tier audit and two-tab storage
checks. Details are in [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md).

## What is live, and what is not

**Latest release tag:** `v1.1.1` at `9b2f9c5` (17 December 2026). Older tags
`v1.1.0`, `v1.0.2`, `v1.0.1` and `v1.0.0` are unchanged. `main` adds the
portfolio landing page at `/`, the `/demo` entry, richer demo seed data and these
docs on top of that release; the app still reports **1.1.1 · December 2026** in
Settings → About. The GitHub release carries `sbom.cdx.json`.

**Live now**

- The portfolio site at `/`, the seeded demo at `/demo` and the public build log
  at `/blog`.
- Local app features on web: Today, Auto IV, Box, Dex, Raids, PvP planner, Chat,
  Meetups and Field Kit. They work offline after first load.
- Five local Pro features, free to evaluate: box history and undo, power-up
  optimiser, party share pages, custom alert rules and cup team builder.
- Eight of thirteen finish cards are done. Five are owner-blocked (C8–C11, C13).
- Engineering gates: typecheck, unit/integration tests, route reloads, offline
  reloads, browser OCR, accessibility audits, performance budgets, production
  smoke every 6 hours, CodeQL and dependency review.

**Not built, not configured or not verified here**

- **Sample rotation, not a live game feed.** Boss, event and cup dates are
  curated sample content and the app says so. The bundled source timestamp is
  older than six hours, so freshness and stale-data states show honestly. Forms,
  moves and stats are upstream data.
- **Automatic cloud sync is not built and not sold.** Manual account backup is
  built but needs a Supabase project; it is not configured on this deployment.
- **Cross-device relay is not configured.** Chat is local-only by default. The
  optional relay is public, not end-to-end encrypted.
- **No signed native builds or store listings.** Expo iOS and Android targets
  exist; signing, store billing and store submission need owner accounts and
  devices (finish cards C8–C11, C13).
- **Device-only checks are open.** Native OCR needs a 200-screen gate on real
  devices, and reminder, calendar and share checks need physical phones.
- **Deliberately out of scope:** global raid queue, map or nearby feed,
  turn-by-turn PvP simulator, game-server access, spoofing and automation.
- **Known dependency note:** two moderate Dependabot alerts for transitive
  `minimatch` 10.2.6 via Expo tooling are open; the high/critical production
  audit passes.

See [`docs/STATUS.md`](docs/STATUS.md) for service state, [`docs/OPERATIONS.md`](docs/OPERATIONS.md)
for deploy and rollback records, and [`FINISH.md`](FINISH.md) for the 13-card
board.

## Docs

| Document | What it answers |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Module map, data flow, repository boundary, platform split |
| [`docs/STATUS.md`](docs/STATUS.md) | Current release, service state, known limits, how to check |
| [`docs/OPERATIONS.md`](docs/OPERATIONS.md) | Deploy steps, rollback, drills, SLO evidence |
| [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) | Gate order, artifact record, deploy rules |
| [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) | What the app protects and residual risks |
| [`docs/DATA_MAP.md`](docs/DATA_MAP.md) | What stays local and what can leave the device |
| [`FINISH.md`](FINISH.md) · [`ROADMAP.md`](ROADMAP.md) · [`PLAN-100.md`](PLAN-100.md) | Finish board, parity boards and task record |
| [`CHANGELOG.md`](CHANGELOG.md) · [`blog/README.md`](blog/README.md) | Release notes and build log |
| [`SUPPORT.md`](SUPPORT.md) · [`SECURITY.md`](SECURITY.md) · [`PRIVACY.md`](PRIVACY.md) | Help, vulnerability reporting and privacy |

## Licence and data attribution

No licence file has been chosen yet; that is an owner decision (finish card
B1). The repository is public for review. Do not redistribute the bundled data
without checking the upstream terms. Forms, moves and stats come from PvPoke,
PokeMiners and PokeAPI; the rotation is sample content written for this project.

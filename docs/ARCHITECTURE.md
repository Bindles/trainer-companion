# Architecture

Status: 17 December 2026, against the `v1.1.1` release on `main`. Scope:
the shipping app, the web build, the catalogue pipeline and the
optional network paths. This is an engineering map, not a product description.
Start with [`README.md`](../README.md) for the product, [`DATA_MAP.md`](DATA_MAP.md)
for every store and egress, and [`THREAT_MODEL.md`](THREAT_MODEL.md) for the
security boundary.

## System at a glance

```
fixtures (packages/data/fixtures)
        │  build-bundle: normalise → validate → hash → copy
        ▼
catalogue (apps/mobile/assets/bundle.v1.json)
        │
        ├── packages/engine (pure maths, no IO)
        ├── packages/scanner (pure pipeline) ◄── OCR adapter
        ▼
app shell (navigation → screens)
        │
        ▼
Repository interface
        ├── native: SQLite catalog.db + user.db
        └── web: IndexedDB records, localStorage fallback
        │
        └── optional: host session, Supabase Auth/Postgres/Realtime
```

Three rules hold the design together:

1. **The engine has no IO.** It takes data in and returns data out. The app,
   admin console, tests and data pipeline can reuse the same answer.
2. **The device owns the collection.** Screens read and write through one
   `Repository` interface. A network call is never needed for the core loop.
3. **Every network path is optional and named.** Auth, cloud backup, the relay
   and OCR profile refresh are separate, lazy or opt-in paths.

## Repository map

| Path | Responsibility |
|---|---|
| `apps/mobile` | Expo/React Native app and the Vite web build of the same screens. Owns navigation, screens, repository consumers and the service worker. |
| `packages/engine` | Pure TypeScript: CP/IVs, CPM, damage, PvP ranks, party search, counters, triage, naming, power-up costs, evolution and purification, share codes, Today, entitlements. No clock, network or storage. |
| `packages/data` | Upstream fixtures, normalisation, evolution extraction from PokeMiners quest templates and PokeAPI species rows, boss/event/cup fixtures, strict cross-reference validation, versioned bundle writing and copying. |
| `packages/scanner` | Pure screenshot pipeline: profiles, token matching, bar quantisation, CP/IV solving, typed accept/reject result. |
| `modules/vision-ocr` | Thin native edge: iOS Vision and Android ML Kit; Auto IV frame capture and bridge methods. |
| `apps/admin` | Internal Next.js data-QA console over the same generated bundle. |
| `infra` | SQLite DDL, Supabase backup migration and the optional relay notes. |
| `scripts` | Build, benchmark, measurement and browser gates. |

## Runtime composition

`apps/mobile/src/App.tsx` is the composition root. The provider order is
`AuthProvider → RelayProvider → AppProvider → NavProvider → ChatProvider`,
then `AppErrorBoundary` around the shell. `AppProvider` loads the catalogue and
the repository before the first usable screen. The shell renders the current
route, a tab bar and optional modals (scan, onboarding, Quick Find, inbound
party), and sets the web `appReady` marker only after the catalogue and
repository have loaded.

Navigation has one `Route` union and one path parser:

- `navigation.tsx` keeps one stack per tab, the active modal and the history
  URL on web. Switching tabs preserves each tab's stack; tapping the active tab
  resets it.
- `navigation/paths.ts` is the only function that turns a pathname into a tab
  and route, and the only one that writes a route back to a path. A browser
  reload, a native deep link and the route tests therefore agree.
- `parsePath` also owns modals (`/scan`), party invites (`/party/:code`) and
  unknown-path fallback. An invalid invite is removed from the address bar
  instead of leaving a dead URL over Today.

Screens are intentionally ignorant of storage and navigation internals. They
read state from `useApp()` and act through it. A new screen normally means:
add a `Route` member, a path case, a `RouteView` case, both screen registries,
the screen itself, and the route/accessibility cases.

## Data flow

### Catalogue

`packages/data/scripts/build-bundle.ts` calls `buildAndWrite()`. The pipeline
loads JSON fixtures (PvPoke gamemaster, PokeMiners moves, Japanese names,
rankings, the evolution fixture and a source snapshot), normalises them, builds
bosses, events and cups, and validates every cross-reference. A form that points
at a missing move, an unknown evolution item or lure, or a missing evolution
target fails the build; the app must never receive a bundle that can produce a
silent wrong answer.

`buildBundle` writes `schemaVersion: 1`, a content hash in `version`, source
fetch times, counts and `oldestSourceAt`. Bosses, events and cups are curated
fixtures, so `sampleRotation` is `true` and the app labels them accordingly.
The bundle is copied to `apps/mobile/assets` and `apps/admin/public`, so both
read the same bytes.

The native app imports the bundle into its Metro bundle. The web app resolves
`data/catalogue.web.ts`, which fetches the JSON as its own content-hashed asset;
the production HTML can start that request before the entry script. A stale
bundle pauses live countdown and "beatable" claims. Remote refresh and signed
bundles are not in this tree; they are roadmap work.

### Local state

Everything persistent goes through `Repository` in `apps/mobile/src/db/types.ts`:
box, parties, scans, settings, entitlement and chat, plus `replaceSnapshot`
(full import) and `replacePortable` (cloud restore of box, parties and portable
settings only). `exportSnapshot()` feeds JSON export, CSV export and recovery.

- **Native** opens two SQLite databases. `catalog.db` is a disposable replica of
  the catalogue; `user.db` holds the collection and is only written by user
  actions. All app writes pass through one write lock, so a restore cannot land
  between a read and a delete. If SQLite cannot open, the app falls back to an
  in-memory repository for that session and warns.
- **Web** uses `createIndexedDbStore` behind the same memory repository. IndexedDB
  holds one record per top-level part plus one record per chat message, a
  revision and an order list. A save writes only the changed records in one
  transaction with a revision check (compare-and-swap), so a stale tab cannot
  overwrite a newer snapshot. A failed write leaves a per-tab localStorage
  fallback; the next successful load migrates it. Without IndexedDB, the same
  repository uses a localStorage store.
- **Tests** use the memory repository with an injected store, so storage rules
  are exercised without a device.

`AppProvider` is the only owner of the repository instance. It maps the
snapshot into screen state (box, parties, scans, chat, settings), exposes typed
save methods, and owns the recovery paths: a write failure, an unreadable
snapshot or a stale-tab conflict has a visible screen and a retry or export.

### Scan path

The OCR adapter only perceives. `modules/vision-ocr` returns token boxes and
luminance samples from iOS Vision or Android ML Kit; the web adapter runs local
Tesseract over a shared screen or a chosen image. `packages/scanner` then
detects the screen profile, matches species, measures the three bars and solves
CP/level/IVs. The result is typed: either `savable` or a rejected result with a
reason the user can repair. Low confidence never becomes a saved Pokémon.

Screen profiles are bundled and can be refreshed over HTTPS; a cached set keeps
working offline. The optional failure queue keeps at most 20 header crops plus
OCR tokens for calibration, locally.

### Optional network paths

- **Host web session** — the static Worker handles `/api/health`, `/api/me` and
  the host auth routes. It is a web-host feature, not a game backend.
- **Supabase Auth and backup** — optional sign-in and manual backup. The client
  holds only a publishable key; RLS is the boundary. Restore replaces portable
  fields only. The unused Storage and Functions SDKs are replaced by small
  shims on both platforms.
- **Supabase Realtime relay** — chat, meetups and the Team Up board. The app
  keeps no server archive, and the channel is public, not end-to-end encrypted.
- **OCR profile refresh** — a plain HTTPS GET with no collection data.

No path uploads a screenshot, box row or trainer identity by default. The data
map owns the exact list; a new egress needs a data-map row, a disclosure and a
threat-model review.

## Platform split

Metro and Vite resolve different files for the same import:

| Import | Native (Metro) | Web (Vite) |
|---|---|---|
| `db` | `db/index.native.ts` → SQLite | `db/index.web.ts` → IndexedDB-backed repository |
| Auth loader | `auth/loader.native.ts` → URL polyfill + Supabase client | `auth/loader.ts` → Supabase client, no URL polyfill |
| OCR | `native/ocr.native.ts` → native module | `native/ocr.web.ts` → local Tesseract |
| Screens | `screens/registry.tsx` → eager imports | `screens/registry.web.tsx` → two lazy chunks |
| Catalogue | `data/catalogue.ts` → inline JSON | `data/catalogue.web.ts` → fetched asset |

A Metro release bundle is one `.hbc`; `import()` inside it defers evaluation
but splits nothing. Native therefore imports the screen barrels eagerly. Vite
splits the same screens into `collection` and `rest`; the tab bar starts the
chunk on press-down and the shell warms both while idle. The measured reasons
and the rejected alternatives are in
[ADR 0002](adr/0002-web-lazy-chunks-native-eager.md).

The web service worker precaches the shell, the app scripts and the catalogue,
and leaves the OCR runtime and optional auth chunk out. Repeat visits need no
app JS from the network. The native build has no service worker; it ships one
bundle and uses the local catalogue.

## Trust boundaries and failure modes

The device is trusted for the local session but treats imports, deep links,
chat text and pasted relay values as untrusted. Import and move files are size
capped and shape checked; share and invite codes are validated before use; a
recovery diagnostics file is refused as an import. The static host, Supabase and
the relay are external boundaries. Secrets must stay publishable: the relay
setup rejects service-role and `sb_secret_` keys.

| Failure | Behaviour |
|---|---|
| Storage write fails | Keep a fallback, show a storage warning, offer retry and a recovery export. |
| Snapshot is corrupt | Show the recovery screen; export the raw value as diagnostics instead of silently starting empty. |
| Another tab saves first | Reload the newer revision and keep the conflicting edit rather than overwrite it. |
| Bundle is invalid | The build fails validation; the app keeps the bundle it shipped with. |
| OCR is ambiguous | Return a rejected or reviewable result with a reason; never guess. |
| Relay is unavailable | Chat and meetups stay local and the UI says so; no fake delivery. |
| Deep link is malformed | Fall back to a real tab; remove an invalid invite from the URL. |
| Screen render throws | The error boundary shows a selectable message and a reset. |

Security details, residual risks and the hosted checks still open are in
[`THREAT_MODEL.md`](THREAT_MODEL.md). Privacy and retention are in
[`DATA_MAP.md`](DATA_MAP.md).

## Invariants

- The engine and scanner are pure: no network, clock, filesystem or React.
- The app has no game-server connection and no automation.
- Screens do not touch SQLite, IndexedDB, `fetch` or `localStorage` for user
  data; they use the repository or a named platform adapter.
- The catalogue and the collection are separate stores. A bad bundle cannot
  touch `user.db`.
- One parser owns every deep link and reload path.
- Every route has a reload case. The accessibility gate covers the tab roots,
  the public blog, Pro/free party share, Quick Find (initial and no results),
  First run (steps 1–3), the Scan modal (auto, pick, confirm, saved), the party
  invite modal (valid and invalid code, escape close, import), the Box rename
  form (all and selected scope, Apply), Pro box history,
  Today alert-rule, boss lobby Advanced, raid top counters, Hunt Board row, event
  reminder, catch-check weather and customize switch states in EN/JA at 320/420 px.
- A new network call needs a disclosure, a data-map row and a threat-model
  check. A new asset or dependency must pass the bundle and native caps.
- Web and native must show the same product. A platform-specific file is a
  deliberate adapter, not a fork of the logic.

## Where a new feature belongs

| Change | Put it in |
|---|---|
| CP/IV maths, ranks, party search, share payloads, Today | `packages/engine` with a unit test over fixtures |
| OCR parsing, matching, bar quantisation | `packages/scanner`; pixels only in an OCR adapter |
| A new screen | `apps/mobile/src/screens`, plus `navigation.tsx`, `navigation/paths.ts`, `App.tsx` and both registries |
| New persisted data | `db/types.ts`, `Repository` methods, native schema and migration, web record handling, storage tests and `docs/DATA_MAP.md` |
| A new network feature | An opt-in module beside `auth`, `cloud`, `chat` or `ocr`, plus data-map, privacy and threat-model updates |
| New catalogue data | A fixture and validation step in `packages/data`; rebuild and check the bundle budget |
| A platform capability | A `.native` and `.web` adapter with one interface; never branch inside a screen when an adapter will do |

## Related records

- [Product roadmap](../ROADMAP.md) and [complete-product plan](../PLAN-100.md).
- [ADR 0001](adr/0001-local-first-repository.md) — local-first repository.
- [ADR 0002](adr/0002-web-lazy-chunks-native-eager.md) — screen loading.
- [ADR 0003](adr/0003-on-device-ocr-and-no-game-server.md) — OCR and no game server.
- [Data map](DATA_MAP.md), [threat model](THREAT_MODEL.md),
  [operations](OPERATIONS.md), [performance](PERFORMANCE.md).

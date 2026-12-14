# ADR 0002 — Lazy screen chunks on web, eager screens on native

- **Status:** Accepted
- **Date:** 14 December 2026
- **Deciders:** Project owner

## Context

The web app must paint quickly on a throttled phone. Shipping every screen in
the startup entry made the first screen wait for the planner, chat, raid hub and
scanner. The native app has the opposite constraint: a Metro release export is
one Hermes bytecode file, so `import()` only defers evaluation and does not
create a second download. Expo's development server can split async bundles,
but that path has had Android breakage, and the shipped native app does not use
it.

Measurements in the repository:

- Two web chunks plus a warm-on-idle path beat five tab-sized groups: the
  comparison recorded in `apps/mobile/src/screens/registry.web.tsx` measured
  **386.1 KiB** across five groups against **375.7 KiB** for two, and each
  extra lazy boundary costs about **2.6 KiB gzip** in plumbing and stream
  overhead.
- `React.lazy` suspends on the first render even when its module is already in
  memory. The custom registry keeps the evaluated module and renders it
  directly, so a warmed chunk mounts in one commit instead of a fallback commit
  and a second render.
- A native release export contains every screen in one `.hbc`, so a dynamic
  import there would save no download.

## Decision

Split only the web build, into two lazy groups:

- `collection`: Box, Pokémon detail, triage, trash, dex, breakpoint, cup
  candidate and cups (they share the box store and the party engine).
- `rest`: every other screen and modal.

`apps/mobile/src/screens/registry.web.tsx` owns the split. It caches each
evaluated chunk, starts a chunk on tab press-down, and warms both chunks while
the browser is idle. A small wrapper renders an already-evaluated chunk without
`React.lazy`'s extra pass. The service worker precaches both chunks, so a repeat
visit needs no app JS from the network.

`apps/mobile/src/screens/registry.tsx` is the native registry and imports the
same barrels eagerly. Metro resolves it; Vite resolves `.web.tsx` first. Other
platform adapters follow the same rule: `catalogue.ts` is inline on native and
`catalogue.web.ts` is a fetched asset; `db/index.native.ts` is SQLite and
`db/index.web.ts` is IndexedDB.

## Consequences

- The web startup entry does not wait for another tab's screens. The startup
  budget is measured by `scripts/measure-startup.ts` and enforced by
  `scripts/check-budgets.ts`.
- A new screen must be added to both registries, or one platform will not find
  it. The type checker and route gate catch most misses; the accessibility gate
  renders the routes in a browser.
- The split is drawn by measured weight, not by tab. Adding a third chunk needs
  a new measurement, because the plumbing cost can exceed the saving.
- Native keeps one bundle and a larger HBC. The native cap is a release gate,
  so native growth is a deliberate budget decision, not a side effect.
- Web dev-server chunk evaluation is not on the shipping path; production is
  the static build plus the service worker.

## Alternatives considered

- **Keep every screen eager on web.** Rejected: it delays the first screen on
  the profile the app targets.
- **One lazy chunk per tab.** Rejected on the measured 10.4 KiB cost.
- **Use `React.lazy` for both platforms.** Rejected on the measured warm-open
  regression and because native cannot split a release bundle.
- **Dynamic imports on native.** Rejected: no download saving, extra async
  path, and the Expo dev-server bundle path has had Android issues.

# Trainer Now — speed prototype

A deliberately small, read-only "today" surface for the catalogue. It exists to
answer one question: **what is the floor for this app when the shell, not the
full React Native Web app, is the product?**

The prototype does not import Trainer Companion. The main web build has separate
startup changes (static boot shell, inline catalogue fetch, deferred below-fold
sections); those live under `apps/mobile` and are measured by
`scripts/measure-startup.ts`.

## Run it

```sh
bun experiments/trainer-now/build.mjs
bun experiments/trainer-now/measure.mjs
```

`measure.mjs` serves `dist/` on `127.0.0.1:8899`, launches Playwright Chromium,
and runs three cold and three repeat visits at **1.6 Mbps, 150 ms RTT, 4× CPU**.
Cold visits block the service worker; repeat visits install it first. The first
cold visit also types a search and asserts a result.

## What it does differently

- Static HTML/CSS shell, so the first paint is the app's real visual language.
- 3.4 KiB minified vanilla TypeScript renderer; no React, React DOM or RN Web.
- An inline fetch starts the compact payload before the module downloads.
- `now.json` contains only eight sample bosses, four events, counts and a
  dex/names/types search index: 94.7 KiB raw, **18.3 KiB brotli**. The indexed
  form IDs, moves and stats are not shipped.
- The full catalogue is still the source of truth at build time; the build
  script derives the compact payload.
- A tiny service worker precaches `/`, `/app.js` and `/now.json` after the first
  usable frame. Its cache name includes a hash of the app and payload, so a
  rebuild cannot serve the previous `now.json`.

## Measured

| | cold | repeat |
| --- | ---: | ---: |
| first contentful paint | 296–580 ms | 64–124 ms |
| app ready | **0.6–1.3 s** | **0.15–0.35 s** |
| transfer | **21.7–26.7 KiB** | 0 KiB JS |
| app JS | 1.6 KiB transferred | 0 KiB |

These are observed ranges across several three-sample runs on one Windows host,
not a single best run; each run reports its own median. The spread is real: a
loaded host produced 1.3 s cold and 331 ms repeat. Repeat is consistently a
fraction of cold because the service worker owns the network.

The full web build, on the same profile, currently measures roughly **0.33–0.48 s
paint / 2.5–3.0 s app-ready / 191.8 KiB startup JS**. It then fills a ~1.81 MiB
decoded service-worker cache (not wire transfer) after the first usable frame. Its entry is dominated
by React DOM and React Native Web, so no amount of catalogue tuning closes that
gap. The Lite surface does.

These are synthetic throttled numbers, not field data. Use them for relative
decisions, then verify on real phones and a real network.

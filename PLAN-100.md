# PLAN-100 — from v1.0.0 to a complete product

Status: 15 December 2026. This is the master task list for the last 20% and the
v2.0 horizon. It does not replace [`FINISH.md`](FINISH.md) (the v1.0 scorecard) or
[`ROADMAP.md`](ROADMAP.md) (the product horizons). It adds the engineering,
security, legal and support work those files assume.

**No task is done without a check and written evidence.** A task that needs an
account, a device, a signature or a legal decision stays **NEEDS YOU** until you
provide it. Do not mark it done from code alone.

## What 100% means

A product is complete when all four are true:

1. **Release truth** — all 13 v1.0 cards in `FINISH.md` are DONE with evidence.
2. **Product truth** — every v2.0 exit criterion in `ROADMAP.md` is met, and every
   Pro row is real or removed.
3. **Engineering truth** — every gate S1–S9 below passes in CI on the shipped
   commit and on a real device where the gate says so.
4. **Support truth** — a stranger can install, use, recover, report a problem and
   delete their data without private help.

## Current position

- **8/13** v1.0 cards on the FINISH board (C1–C7 and C12). The PLAN task IDs
  below are a separate list: C8–C11 and C13 need hosted keys, devices or signing.
- `v1.1.0` is tagged at `d4d83c3` and deployed (17 December 2026, entry
  `index-BAe6rBN1.js`,
  service worker `41f1c24c1474`); preview and production passed the 24-check
  smoke (production after a cached old shell refreshed), `/blog` serves the
  v1.1.0 post, and the release gate passed: typecheck
  0; **734 tests / 103 files**; coverage 74.61 / 63.56 / 69.08 / 77.96; web
  **9/9 at 446.6 / 448 KiB**; native **4/4** at Android 4,249,681 / 3,148,774 B
  and iOS 4,236,132 / 3,140,575 B; startup **9/9** (cold 368 / 2,519 ms,
  repeat 44 / 332 ms); offline 8/8; routes 37/37; E2E 13/13; two-tab 10/10;
  OCR 3/3; shims 2/2; free-tier 13/13; secret scan clean; accessibility pass
  with 2,444 44 px warnings and no WCAG AA failure. Live runs passed 7 of 8
  startup checks (host catalogue 92.4–92.6 KiB on the wire).
- `v1.0.2` is tagged at `7b1ce74` and deployed (17 December 2026, entry
  `index-BNIfWOMz.js`, service worker `55045806f14e`); preview and production
  passed the 24-check smoke, and About shows 1.0.2 at 420 px and 360 px in
  English. `v1.0.1` stays at `18ad8e1` (14 December 2026, entry
  `index-CWL_cPe7.js`).
- The wave-1 tree (live since 14 December 2026) passes: typecheck, **572 tests / 78 files**, web
  **438.2 / 440 KiB**, native **4/4** at 4.24/3.06 MB, startup **9/9**, web E2E
  **13/13**, two-tab **10/10**, accessibility, 36 route reloads and the client
  secret scan. CI is green on the public repository.
- The 14 December finish-line tree passes: typecheck 0; **593 tests / 82
  files**; coverage 75.6 / 63.9 / 68.9 / 78.4 against 74 / 62 / 67 / 77;
  web **9/9 at 445.0 / 446 KiB**; offline/error gate 8/8; route matrix 37/37;
  accessibility pass. D1, D5, D6, F3 and I1 are DONE.
- The v1.0.2 release (17 December 2026) passes: typecheck 0; **669 tests / 91
  files**; coverage 75.16 / 63.74 / 69.16 / 78.32 against 74 / 62 / 67 / 77; web
  **9/9 at 430.7 / 436 KiB**; free-tier audit 13/13; startup 9/9 (cold 336 ms
  paint / 2,317 ms ready; repeat 40 / 275 ms); offline/error gate 8/8; route
  matrix 37/37; fresh-install E2E 13/13; two-tab 10/10; browser OCR 3/3
  (production OCR chunk and Scan screen import after the shim drop); Supabase
  shim runtime smoke 2/2 (web ESM and native CJS auth + relay setup); client
  secret scan clean; accessibility pass in EN/JA at 320/420 px covering the Pro
  screen, read-only party page, free/Pro party share, Quick Find (initial and
  no results), First run (steps 1–3), Scan modal (auto, pick, confirm, saved),
  party invite modal (valid and invalid code, import), Box rename form (all and
  selected scope, Apply), Pro box history
  (Box/Pokémon, expanded, undo, single, hidden, empty), Today alert rules
  (list, picker, add, remove, empty), boss lobby Advanced, raid top counters and
  Hunt Board row states, and event reminder, catch-check weather and customize
  switch labels and 24 px web targets; static EN/JA copy test. Native
  budget gate 4/4: Android 4,143,933 / 3,044,859 B and iOS 4,132,126 / 3,036,664 B
  against 4.16/3.06 MB caps. Box history, custom alert rules and static party
  share pages are real locally; H7 stays NEEDS YOU until every Pro row is real or
  removed.
- The public repository, `main`, and the `v1.0.0`, `v1.0.1`, `v1.0.2` and `v1.1.0` tags are pushed (`v1.1.0` at `d4d83c3`).
  No Supabase project,
  Android/iOS device, EAS project, store account or legal review exists here.
- The C11-2 fix is in the shipped `v1.0.1` tag.
- `github.com/bindles/parrelel` returns 404. Delivery uses the built-in parallel
  agents instead.

## Standards this plan is measured against

These are targets, not certifications we already hold:

- **Accessibility:** WCAG 2.2 AA (2.5.8 target size, 1.4.3 contrast, 4.1.2 name,
  role, value), Apple HIG and Android accessibility guidance.
- **Security:** OWASP ASVS 5.0 Level 1 for the app and its one optional backend;
  OWASP MASVS for the native builds; RLS tests; no secret in a client bundle.
- **Supply chain:** Dependabot, CodeQL, dependency review, `npm audit`, SBOM,
  lockfile, GitHub Actions pinned to major versions (SHA pinning is a follow-up),
  least-privilege workflow permissions.
- **Release:** SemVer, Keep a Changelog, signed artifacts, staged rollout,
  rollback drill, SBOM per release.
- **Reliability:** SLOs with error budgets, scheduled production smoke, backup and
  restore drill, incident response, postmortems.
- **Privacy:** data map, purpose limitation, local-first default, deletion path,
  store privacy labels, no silent upload.
- **Quality:** every route survives reload, every interactive control is named,
  import/backup paths are fuzzed, no known P0/P1 bug.

## Task list

Status: **DONE**, **DOING** (this delivery), **DO** (repo-owned, later),
**NEEDS YOU** (external input), **LATER** (v2.0, no blocker).

### A. Release truth (`FINISH.md`)

| ID | Task | Check | Status |
|---|---|---|---|
| A1 | Ship the C11-2 fix in a tag (`v1.0.1`, version bump, About matches) | signed tag; build hash in C10/C11/C13 | NEEDS YOU |
| A2 | Remove or ignore the deploy cache; clean tree; one release commit | `git status --short` empty | DONE |
| A3 | Push branch, tag and CI verify job | CI run URL, green | DONE |
| A4 | Hosted account and backup (C8) | 9-row checklist + 3 providers | NEEDS YOU |
| A5 | Hosted relay on two devices (C9) | 8-row checklist | NEEDS YOU |
| A6 | Native OCR 200-screen gate (C10) | 98% full read; 0 impossible saves | NEEDS YOU |
| A7 | Reminder, share and Auto IV device checks (C11) | 14-row checklist | NEEDS YOU |
| A8 | Signed builds and rollback (C13) | 2 artifacts, 2 smoke tables, rollback note | NEEDS YOU |

### B. Governance and legal

| ID | Task | Check | Status |
|---|---|---|---|
| B1 | Choose a licence (or an all-rights-reserved notice) | `LICENSE` committed; owner approval | NEEDS YOU |
| B2 | `SECURITY.md` with private reporting and scope | file linked from README | DONE |
| B3 | `CONTRIBUTING.md` with setup, gates, PR rules | new contributor runs the gates | DONE |
| B4 | `CODE_OF_CONDUCT.md` with a private contact path | file linked from README | DONE |
| B5 | `SUPPORT.md` with recovery and diagnostic steps | file linked from README | DONE |
| B6 | Bug/feature issue forms and PR template | forms appear on GitHub | DONE |
| B7 | Privacy policy and terms, reviewed by counsel | public URLs in both stores | NEEDS YOU |
| B8 | Fan disclaimer, age rating, content rights | store listing approved | NEEDS YOU |

### C. Security and privacy

| ID | Task | Check | Status |
|---|---|---|---|
| C1 | Threat model with trust boundaries and residual risks | `docs/THREAT_MODEL.md` reviewed | DONE |
| C2 | Data map: storage, egress, retention, deletion | `docs/DATA_MAP.md` matches code | DONE |
| C3 | Dependency audit gate | `npm audit --omit=dev --audit-level=high` green in CI | DOING |
| C4 | CodeQL on push, PR and schedule | CodeQL job green | DOING |
| C5 | Dependabot for npm and Actions | first grouped PRs open | DOING |
| C6 | Dependency review and secret-pattern scan on PR | workflows green | DOING |
| C7 | SBOM per release | CycloneDX artifact uploaded | DOING |
| C8 | RLS and Auth checks on the hosted project | 9-row checklist | NEEDS YOU |
| C9 | Relay server-side rate limits and abuse path | load test + documented block path | LATER |
| C10 | Decide private/E2E rooms or keep the public-relay label | decision recorded; copy matches | NEEDS YOU |
| C11 | External penetration test | report and fixes | NEEDS YOU |
| C12 | Incident response and breach notification plan | `docs/INCIDENT_RESPONSE.md` reviewed by counsel | DOING |
| C13 | No secret in a web or native bundle | scan in CI | DOING |

### D. Quality and accessibility

| ID | Task | Check | Status |
|---|---|---|---|
| D1 | Coverage floor (statements/branches/lines) | `vitest --coverage` gate | DONE |
| D2 | Accessibility gate on every tab root and key modal/Pro state, EN/JA, 320/420 px | `npm run e2e:a11y` green | DOING |
| D3 | Every route survives reload and keeps its tab | `npm run e2e:routes` green | DONE |
| D4 | i18n completeness (every visible string has EN and JA) | static check or extracted catalog | DONE |
| D5 | Fuzz/property tests for import, backup and share-code decoders | seeded fuzz suite green | DONE |
| D6 | Offline/error E2E for Today, Box, Dex, Scans, Raid Hub, Chat | one check per screen | DONE |
| D7 | Device matrix: 4 Android tiers, 3 iPhone sizes, 2 OS versions | matrix filled | NEEDS YOU |
| D8 | 200-screen OCR gate | thresholds in `FINISH.md` C10 | NEEDS YOU |
| D9 | Mid-tier Android cold start < 2 s p75 | trace on device | NEEDS YOU |
| D10 | Visual regression on key screens | baseline + diff gate | LATER |
| D11 | Quick Find recents (5, clearable) and no-result paths | E2E + unit tests | DONE |

### E. Reliability and operations

| ID | Task | Check | Status |
|---|---|---|---|
| E1 | SLOs and error budgets for web, startup, relay, data freshness | `docs/OPERATIONS.md` approved | DOING |
| E2 | Backup/restore drill (local export; hosted backup when C8 is done) | dated drill note | DOING |
| E3 | Rollback drill: web cache, native build, data bundle | dated drill note | DOING |
| E4 | Status page or status note | URL or documented channel | LATER |
| E5 | Relay load test: 100 rooms / 1,000 messages | report | LATER |
| E6 | Data freshness p95 < 6 h | 7-day run | NEEDS YOU |
| E7 | On-call and support ownership for a solo maintainer | runbook names a backup | DOING |
| E8 | Scheduled production smoke (6 h) | workflow green for 7 days | DOING |

### F. Observability

| ID | Task | Check | Status |
|---|---|---|---|
| F1 | Opt-in crash reporting with symbol maps | privacy review + beta data | NEEDS YOU |
| F2 | Funnel/activation dashboard | privacy review + dashboard | LATER |
| F3 | Local support export (build, settings, counts, no personal data) | support runbook uses it | DONE |
| F4 | Count-only metrics panel is truthful | E2E + `metrics.test.ts` | DONE |

### G. Release, store and supply chain

| ID | Task | Check | Status |
|---|---|---|---|
| G1 | CI remote with branch protection | required checks on `main` | DOING |
| G2 | EAS project, signing, internal track | install link for both platforms | NEEDS YOU |
| G3 | Store listings: copy, screenshots, video, keywords | review-ready listing | NEEDS YOU |
| G4 | Store privacy labels match `docs/DATA_MAP.md` | labels approved | DOING |
| G5 | Staged rollout and halt criteria | rollout note | NEEDS YOU |
| G6 | SBOM attached to the release | artifact link | DOING |
| G7 | SemVer, changelog and version bump per release | tag + About match | DONE |
| G8 | Rollback runbook | exercised in E3 | DOING |
| G9 | Post-release monitoring checklist | 24 h and 7 d checks | DOING |

### H. Product v2.0 (`ROADMAP.md`)

| ID | Task | Check | Status |
|---|---|---|---|
| H1 | Real signed data feed with freshness SLO and rollback | `sampleRotation: false`; 7-day run | NEEDS YOU |
| H2 | Store billing: sandbox purchase, restore, cancel, refund | both stores | NEEDS YOU |
| H3 | Automatic sync and signed, expiring party pages | conflict suite + two devices | LATER |
| H4 | Widgets / Live Activity | deep link to the right screen | LATER |
| H5 | Five more locales | pseudo-locale + JA QA | LATER |
| H6 | Tablet/foldable layouts | screenshots + interaction test | LATER |
| H7 | Every Pro row real or removed | nine-row contract | NEEDS YOU |
| H8 | Accessibility certification (VoiceOver/TalkBack scripts) | signed checklist | NEEDS YOU |
| H9 | Support runbook, FAQ and store support URL | live URL | DOING |

### I. Documentation and architecture

| ID | Task | Check | Status |
|---|---|---|---|
| I1 | Architecture overview and ADRs | `docs/ARCHITECTURE.md`, `docs/adr/` | DONE |
| I2 | Operations and incident runbooks | `docs/OPERATIONS.md` | DONE |
| I3 | Release checklist | `docs/RELEASE_CHECKLIST.md` | DONE |
| I4 | Store readiness checklist | `docs/STORE_READINESS.md` | DONE |
| I5 | Data source ledger and licences | per-source terms + review date | NEEDS YOU |

## Wave 1 — this delivery

Six parallel workstreams, each with disjoint file ownership:

1. **Governance** — B2–B5, C1, README links.
2. **CI and supply chain** — B6, C3–C7, C13, SBOM, PR/issue templates, CI steps.
3. **Accessibility** — D2 gate plus fixes in shared UI and key screens.
4. **Quick Find** — D11 recents and no-result actions.
5. **Route matrix** — D3 every path loads and reloads.
6. **Privacy and operations** — C2, C12, E1–E3, E7, G4, G6, G8, G9, H9, I2–I4.

## Wave 1 result

All six workstreams landed on 13 December 2026. The locally run gates pass:

- **Code:** typecheck 0; **572 tests / 78 files**; web **9/9** at 438.2 / 440
  KiB; startup **9/9** (cold 316 / 2,338 ms, repeat 40 / 286 ms); native **4/4**
  at Android 4,228,994 B / iOS 4,215,867 B HBC against 4.24 / 3.06 MB; web E2E
  **13/13**; two-tab **10/10**.
- **New gates:** accessibility **PASS** (six tab roots, Quick Find and First run;
  EN/JA; 320/420 px; the gate still warns on controls below the 44 px
  preference but finds no WCAG AA failure; the count varies by run and repeats a
  control per route/viewport); route matrix **36/36** with reload; client secret
  scan
  **clean (217 files)**.
- **Docs:** governance, security, threat model, data map, privacy draft, support,
  operations, incident response, release checklist and store readiness.

Still open after wave 1:

- CI is green on `main`. Dependabot, CodeQL, the SBOM upload and the secret scan
  have run. The native workflow compiles Android and the iOS simulator,
  including the Auto IV extension.
- The tree is clean and the wave-1 work is committed. A2 is done. B6 is done:
  the issue forms and PR template are live on GitHub.
- The production-smoke workflow has not run for 7 days; E8 stays **DOING**.
- `/join/:code` now opens the room and writes `/chat/:code`; a reload reopens
  the room from the URL. The route matrix covers open, reload and close; the
  navigation test covers the parser.
- Unknown paths render Today but keep the URL. The invalid `/party/:code` path
  is rewritten to `/`; other paths are not canonicalised.
- The accessibility gate covers the tab roots, Blog, Pro, the read-only party
  page, Quick Find (initial and no results), First run (steps 1–3), the Scan
  modal (auto, pick, confirm, saved), the party invite modal (valid and invalid
  code, Escape close, URL restore, preset import), the Box rename form (all and
  selected scope, Apply), and the new free/Pro party share, Pro box history
  states (Box/Pokémon, expanded, undo, single, hidden, empty) and Today
  alert-rule states (list, picker, add, remove, empty), boss lobby Advanced
  states, raid top-counters states, Hunt Board row states, and event reminder,
  catch-check weather and customize switch labels and 24 px web targets. The
  party invite modal has
  dialog semantics, focus trap and Escape close; the IV stepper buttons have
  readable labels; the rename close, bulk-rename text actions and Quick Find
  clear buttons meet the 44 px target; and the Scan modal On/Off chips have
  clear labels. The history, picker,
  Advanced, raid top-counters and Hunt Board toggles expose `aria-expanded`, and
  the undo notice is a polite live region with a named dismiss control. The customize and chat-room
  quick-reaction buttons have localized text labels. Every switch has an
  accessible label, and the shared web switch control is 24 px high to meet the
  AA target. It still does not cover every dynamic state. It reports 44 px
  warnings across the expanded matrix; the count varies
  between runs and repeats controls across routes and viewports, so it is not a
  unique-control count. WCAG AA is met.
- The v1.0.2 candidate trimmed the native exports and lowered the cap to
  4.16/3.06 MB, leaving 16.1 KB HBC and at least 15.1 KB JS headroom. Web has
  5.3 KiB left under the 436 KiB cap.
- No device, Supabase project, signing identity, store account or legal review
  exists. The five v1.0 cards stay blocked.

## Wave 2 — finish-line hardening (14 December 2026)

One pass closed the code-owned gaps that did not need a release, device or
account:

- **F3 support export** — More → Data and storage writes
  `trainer-companion-support-YYYY-MM-DD.json` with version, catalogue, counts
  and settings flags. Six unit tests include canary fields that never appear.
- **D6 offline/error gate** — `scripts/e2e-offline.ts` (8 checks): service
  worker control, six core routes reloaded offline (Today, Box, Dex, Scans,
  Raid Hub, Chat), and an aborted catalogue download that shows a plain message
  and a working **Try again** button. The retry was added to `CatalogueSplash`,
  and the rejected boot promise is cleared so the retry refetches.
- **D5 decoder fuzz** — seeded fuzz suites for share codes and move files:
  about 3,000 untrusted or varied inputs plus 250 party round trips; no throws
  and typed failures. No source defect was found.
- **D1 coverage floor** — v8 coverage in `vitest.config.ts` with thresholds
  74/62/67/77; measured 75.58/63.91/68.9/78.42. `npm run test:coverage` is now
  the CI test step, so the suite runs once with the floor.
- **I1 architecture** — `docs/ARCHITECTURE.md` plus ADRs 0001–0003.

Result: typecheck 0; 593 tests / 82 files; coverage gate pass; web 9/9 at
445.0 / 446 KiB; offline gate 8/8; route matrix 37/37; accessibility pass.
`FINISH.md` stays at 8/13: the remaining five cards still need owner input.

## Wave 3 — v1.0.2 release candidate (16 December 2026)

- **Pro rows** — box history and undo, custom alert rules, static party share
  pages, and the five live labels and four phase-2 labels on the Pro screen.
- **D4 copy gate** — `apps/mobile/test/i18n.test.ts` checks every `tr(...)` call
  has two non-empty EN/JA arguments, plus the Pro rows and release notes.
- **D2 Pro states** — `scripts/e2e-a11y.ts` now audits the Pro screen, the
  read-only party page, Quick Find (initial and no results), First run (steps
  1–3), the Scan modal (auto, pick, confirm, saved), the party invite modal
  (valid and invalid code, import), the Box rename form (all/selected scope,
  Apply), free/Pro party share, Pro box
  history states (Box/Pokémon, expanded, undo, single, hidden, empty), Today
  alert-rule states (list, picker, add, remove, empty), boss lobby Advanced
  states, raid top-counters states, Hunt Board row states, and event reminder,
  catch-check weather and customize switches at 320/420 px in EN/JA. The switch
  checks assert the
  accessible labels and 24 px web targets, and the customize and chat-room
  quick-reaction buttons have localized text labels. The party invite modal has
  dialog semantics, focus trap and Escape close; the IV stepper buttons have
  readable labels; the rename close, bulk-rename text actions and Quick Find
  clear targets are 44 px; and the Scan modal On/Off chips have clear labels.
  The history, picker, Advanced, raid top-counters and Hunt Board toggles expose
  `aria-expanded`, the undo notice is a polite live region with a named dismiss
  control, and every switch has an accessible label and a 24 px high web
  target.
  The Advanced lobby control is 44 px high.
- **C4/C5 bundle trim** — native-only URL polyfill loader, Supabase Storage and
  Functions shims, and no web regenerator-runtime shim. Web 430.7 / 436 KiB;
  native 4,143,933 / 3,044,859 B (Android) and 4,132,126 / 3,036,664 B (iOS)
  against 4.16/3.06 MB.
- **Browser OCR gate** — `scripts/e2e-ocr.ts` (`npm run e2e:ocr`) checks the
  production OCR chunk and the Scan screen import in Chromium; **3/3** pass
  after the regenerator-runtime shim drop.
- **Supabase shim runtime smoke** — `scripts/smoke-supabase-shims.ts`
  (`npm run smoke:supabase-shims`) resolves the web ESM and native CJS shims
  through the real Vite and Metro configs, loads them with `createClient` and
  checks the auth session/OAuth URL and relay channel setup paths without
  network; **2/2** pass.
- **G7 release** — version, package lock, About notes and changelog move to
  1.0.2. `v1.0.2` was tagged at `7b1ce74` and deployed on 17 December 2026;
  the live startup passes 7/8 checks because the host does not serve the
  catalogue `.br` twin, and the local build passes 9/9.

## Wave 4 — v1.1.0 parity release (17 December 2026)

- **Parity features** — local-first raid groups on Meetups, DM rooms and a local
  catch feed with per-catch SVG cards on Trainer Network, five favourite colour
  marks with a Box Marked facet and Compare 2, Campfire-style 15-minute raid
  flares, purification preview, Dex max CP and raid catch CP ranges, Catch Check
  HP/level fields.
- **Evolution data** — PokeMiners quest templates and PokeAPI species rows add
  buddy distance, gender ratio and 497 evolution branches across 468 forms
  (1,066 forms with data). Dex entries show the family tree; owned Pokémon show
  the CP preview. Unknown item codes fail fixture extraction and bundle
  validation.
- **Budgets** — web cap 444 → 448 KiB gzip for the v1.1.0 blog post in the lazy
  rest chunk (446.6 measured); native caps 4.22/3.10 → 4.26/3.16 MB for
  evolution data and previews (4,249,681 / 3,148,774 B Android and 4,236,132 /
  3,140,575 B iOS measured).
- **Release** — version 1.1.0 in the app, report and packages; About notes,
  changelog, README, ROADMAP, blog post and docs updated; web deploy
  `index-BAe6rBN1.js` passed 24/24 preview and production smoke. Screenshots
  were not refreshed and the UI was not visually reviewed.

## Order after wave 1

1. Run the full gate on the wave-1 tree; fix regressions.
2. Done: `v1.1.0` is tagged at `d4d83c3` and deployed (G7); `v1.0.2` stays at
   `7b1ce74`. Do
   not move `v1.0.0`, `v1.0.1`, `v1.0.2` or `v1.1.0`.
3. Provide the Supabase project and two devices (A4, A5, C8). Then the device
   gates (A6, A7) and signing (A8).
4. Done in wave 2: D1, D5, D6, F3, I1. D4 now has a static gate; per-release
   copy review remains.
5. Release, store and monitoring (G1–G5, F1).
6. v2.0 product work (H1–H6) only after the release truth is closed.

See `ROADMAP.md#finish-line` for the short order and the exact asks.

## What only you can provide

- A licence decision and legal review of the privacy policy, terms and fan
  disclaimer.
- One Supabase project, publishable key, OAuth providers and two test accounts.
- One Android and one iOS device, or a device farm, plus a calendar and Files app.
- Apple/Google/EAS signing access and store accounts.
- A licensed data source and a decision on E2E relay encryption.
- Store listing assets and final privacy labels.

Until those exist, the five blocked cards stay **BLOCKED**. The code and
runbooks can be ready; the evidence cannot be faked.

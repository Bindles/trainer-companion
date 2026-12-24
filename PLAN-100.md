# PLAN-100 — from v1.0.0 to a complete product

Status: **repo-owned finish done, 17 December 2026 (v1.1.1).** This is the
master task list for the last 20% and the v2.0 horizon. It does not replace
[`FINISH.md`](FINISH.md) (the release scorecard) or [`ROADMAP.md`](ROADMAP.md)
(the product roadmap).

**No task is done without a check and written evidence.** A task that needs an
account, a device, a signature or a legal decision stays **NEEDS YOU** until you
provide it. Do not mark it done from code alone.

## What 100% means

A product is complete when all four are true:

1. **Release truth** — all 13 cards in `FINISH.md` are DONE with evidence.
2. **Product truth** — every v2.0 exit criterion in `ROADMAP.md` is met, and
   every Pro row is real or removed.
3. **Engineering truth** — every gate passes in CI on the shipped commit and on
   a real device where the gate says so.
4. **Support truth** — a stranger can install, use, recover, report a problem
   and delete their data without private help.

## Current position

- **Repo-owned tasks are closed.** All code, CI, drill, documentation and
  support tasks in this plan are **DONE**. Only time-based checks (E8, G9) and
  owner-blocked tasks (**NEEDS YOU**) remain.
- **Release:** `v1.1.1` is tagged at `9b2f9c5` and deployed (17 December 2026,
  entry `index-Co9ZtVNy.js`, service worker `3ac4d4015676`). Settings → About
  shows **1.1.1 · December 2026**. The GitHub release has `sbom.cdx.json`
  (733,940 B) attached. CI `verify` run 50178877927, security run 50178877802,
  CodeQL run 50178877803 and release-SBOM run 50178976149 passed; `main`
  requires `verify`. Older tags `v1.0.0`, `v1.0.1`, `v1.0.2` and `v1.1.0` are
  unchanged. Post-release commit `7772257` fixes the date-coupled Today test
  that broke the scheduled `data-refresh` workflow; dispatch run 50182061010
  passed on it with the `catalogue-bundle` artifact. Post-release main commit
  `e3ce280` aligns Account and Move sync copy with "not built and not sold",
  derives the About heading from `APP_VERSION` and adds
  `apps/mobile/test/copy-guard.test.ts`; the `v1.1.1` tag stays at `9b2f9c5`.
- **Release gate (local, 17 December 2026):** typecheck exit 0; **734 tests /
  103 files**; coverage **74.62% statements / 63.55% branches / 69.11%
  functions / 77.95% lines** against the 74/62/67/77 floor; web budgets **9/9**
  at **445.9 / 448 KiB** gzip (largest chunk 181.6 KiB); native **4/4** at
  Android **4,246,775 B** HBC / **3,143,237 B** JS and iOS **4,234,047 B** /
  **3,135,038 B** against 4.26/3.16 MB; startup **9/9** (cold 348 ms paint /
  2,731 ms app-ready, repeat 40 / 299 ms, 181.8 KiB startup JS, 251.9 KiB
  wire); E2E **13/13**; two-tab **10/10**; routes **37/37**; offline **8/8**;
  OCR **3/3**; shims **2/2**; free-tier **13/13**; secret scan clean (242
  files); accessibility pass with 2,444 44 px warnings and no WCAG AA failure.
  CI, security, CodeQL, dependency review and the release SBOM workflow run on
  the public repository.
- **Score:** **8/13** cards on `FINISH.md` (C1–C7, C12). C8–C11 and C13 need a
  Supabase project, two devices, 200 real OCR screens, signing or counsel.
  No account, device, store listing or legal review exists here.
- **History:** `v1.1.0` at `d4d83c3` added the Roadmap 1.0 parity pass;
  `v1.0.2` at `7b1ce74` added box history, alert rules, party share pages and
  `/blog`; `v1.0.1` at `18ad8e1` shipped the C11-2 fix; `v1.0.0` at `9fe14a9`
  was the first release candidate.

## Standards this plan is measured against

These are targets, not certifications we already hold:

- **Accessibility:** WCAG 2.2 AA (2.5.8 target size, 1.4.3 contrast, 4.1.2 name,
  role, value), Apple HIG and Android accessibility guidance.
- **Security:** OWASP ASVS 5.0 Level 1 for the app and its optional backend;
  OWASP MASVS for native; RLS tests; no secret in a client bundle.
- **Supply chain:** Dependabot, CodeQL, dependency review, production
  `npm audit`, CycloneDX SBOM per release, lockfile, least-privilege workflow
  permissions.
- **Release:** SemVer, Keep a Changelog, signed artifacts, staged rollout,
  rollback drill, SBOM per release.
- **Reliability:** SLOs with error budgets, scheduled production smoke, backup
  and restore drill, incident response, postmortems.
- **Privacy:** data map, purpose limitation, local-first default, deletion path,
  store privacy labels, no silent upload.
- **Quality:** every route survives reload, every interactive control is named,
  import/backup paths are fuzzed, no known P0/P1 bug.

## Task list

Status: **DONE**, **DOING** (waiting on time or an external clock),
**NEEDS YOU** (external input), **LATER** (v2.0 after an owner gate).

### A. Release truth (`FINISH.md`)

| ID | Task | Check | Status |
|---|---|---|---|
| A1 | Ship the C11-2 fix in a tag and keep version/About matched | signed tag; build hash in C10/C11/C13 | NEEDS YOU (tags `v1.0.1`–`v1.1.1` and About match; signing with C13) |
| A2 | Clean tree; one release commit | `git status --short` empty | DONE |
| A3 | Push branch, tags and CI verify job | CI green on `main` | DONE |
| A4 | Hosted account and backup (C8) | 9-row checklist + 3 providers | NEEDS YOU |
| A5 | Hosted relay on two devices (C9) | 8-row checklist | NEEDS YOU |
| A6 | Native OCR 200-screen gate (C10) | 98% full read; 0 impossible saves | NEEDS YOU |
| A7 | Reminder, share and Auto IV device checks (C11) | 14-row checklist | NEEDS YOU |
| A8 | Signed builds and rollback (C13) | 2 artifacts, 2 smoke tables, rollback note | NEEDS YOU |

### B. Governance and legal

| ID | Task | Check | Status |
|---|---|---|---|
| B1 | Choose a licence (or all-rights-reserved notice) | `LICENSE` committed; owner approval | NEEDS YOU |
| B2 | `SECURITY.md` with private reporting and scope | file linked from README | DONE |
| B3 | `CONTRIBUTING.md` with setup, gates, PR rules | new contributor runs the gates | DONE |
| B4 | `CODE_OF_CONDUCT.md` with a private contact path | file linked from README | DONE |
| B5 | `SUPPORT.md` with recovery, diagnostics and FAQ | file linked from README | DONE |
| B6 | Bug/feature issue forms and PR template | forms appear on GitHub | DONE |
| B7 | Privacy policy and terms, reviewed by counsel | public URLs in both stores | NEEDS YOU |
| B8 | Fan disclaimer, age rating, content rights | store listing approved | NEEDS YOU |

### C. Security and privacy

| ID | Task | Check | Status |
|---|---|---|---|
| C1 | Threat model with trust boundaries and residual risks | `docs/THREAT_MODEL.md` reviewed | DONE |
| C2 | Data map: storage, egress, retention, deletion | `docs/DATA_MAP.md` matches code | DONE |
| C3 | Dependency audit gate | `npm audit --omit=dev --audit-level=high` green in CI | DONE |
| C4 | CodeQL on push, PR and schedule | CodeQL job green | DONE |
| C5 | Dependabot for npm and Actions | first grouped PRs open | DONE (10 open Dependabot PRs, grouped npm + Actions config) |
| C6 | Dependency review and secret-pattern scan on PR | workflows green | DONE (graph + alerts enabled 17 Dec; dependency-review rerun 49402387554 job 154733509343 pass; secret scan 242 files clean) |
| C7 | SBOM per release | CycloneDX artifact attached to release | DONE (`release-sbom.yml`; `sbom.cdx.json` attached to `v1.1.1`) |
| C8 | RLS and Auth checks on the hosted project | 9-row checklist | NEEDS YOU |
| C9 | Relay server-side rate limits and abuse path | load test + documented block path | LATER (needs hosted relay C8) |
| C10 | Decide private/E2E rooms or keep the public-relay label | decision recorded; copy matches | NEEDS YOU |
| C11 | External penetration test | report and fixes | NEEDS YOU |
| C12 | Incident response and breach notification plan | `docs/INCIDENT_RESPONSE.md` reviewed by counsel | NEEDS YOU (draft ready; counsel review needed) |
| C13 | No secret in a web or native bundle | scan in CI | DONE (local scan clean 242 files; security workflow green) |

### D. Quality and accessibility

| ID | Task | Check | Status |
|---|---|---|---|
| D1 | Coverage floor (statements/branches/lines) | `vitest --coverage` gate | DONE (74.62 / 63.55 / 69.11 / 77.95) |
| D2 | Accessibility gate on tab roots, key modals/Pro states, EN/JA, 320/420 px | `npm run e2e:a11y` green | DONE (pass; 2,444 44 px warnings, no WCAG AA failure) |
| D3 | Every route survives reload and keeps its tab | `npm run e2e:routes` green | DONE (37/37) |
| D4 | i18n completeness (every visible string has EN and JA) | static check + release notes | DONE |
| D5 | Fuzz/property tests for import, backup and share-code decoders | seeded fuzz suite green | DONE |
| D6 | Offline/error E2E for Today, Box, Dex, Scans, Raid Hub, Chat | one check per screen | DONE (8/8) |
| D7 | Device matrix: 4 Android tiers, 3 iPhone sizes, 2 OS versions | matrix filled | NEEDS YOU |
| D8 | 200-screen OCR gate | thresholds in `FINISH.md` C10 | NEEDS YOU |
| D9 | Mid-tier Android cold start < 2 s p75 | trace on device | NEEDS YOU |
| D10 | Visual regression on key screens | baseline + diff gate | LATER (needs owned baselines and visual review) |
| D11 | Quick Find recents (5, clearable) and no-result paths | E2E + unit tests | DONE |

### E. Reliability and operations

| ID | Task | Check | Status |
|---|---|---|---|
| E1 | SLOs and error budgets for web, startup, relay, data freshness | `docs/OPERATIONS.md` active runbook | DONE (targets marked best effort; evidence recorded) |
| E2 | Backup/restore drill (local export; hosted backup when C8 is done) | dated drill note | DONE local (17 Dec 2026: `scripts/drill-backup-restore.ts`; cloud path waits on C8) |
| E3 | Rollback drill: web cache, native build, data bundle | dated drill note | DONE web/cache (17 Dec 2026: `scripts/drill-rollback.ts --previous` v1.1.0 → v1.1.1 → v1.1.0; catalogue unchanged; native waits on C13) |
| E4 | Status page or status note | URL or documented channel | DONE (`docs/STATUS.md`) |
| E5 | Relay load test: 100 rooms / 1,000 messages | report | LATER (needs hosted relay C9) |
| E6 | Data freshness p95 < 6 h | 7-day run | NEEDS YOU (licensed live feed H1) |
| E7 | On-call and support ownership for a solo maintainer | runbook names a backup | NEEDS YOU (maintainer named; backup maintainer still TBD) |
| E8 | Scheduled production smoke (6 h) | workflow green for 7 days | DOING (runs green since 15 Dec; 7 days due 22 Dec) |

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
| G1 | CI remote with branch protection | required checks on `main` | DONE (required check `verify` on `main`) |
| G2 | EAS project, signing, internal track | install link for both platforms | NEEDS YOU |
| G3 | Store listings: copy, screenshots, video, keywords | review-ready listing | NEEDS YOU |
| G4 | Store privacy labels match `docs/DATA_MAP.md` | labels approved | NEEDS YOU (draft updated for v1.1; approval with counsel) |
| G5 | Staged rollout and halt criteria | rollout note | NEEDS YOU |
| G6 | SBOM attached to the release | asset link | DONE (`v1.1.1` release asset `sbom.cdx.json`) |
| G7 | SemVer, changelog and version bump per release | tag + About match | DONE (`v1.1.1`) |
| G8 | Rollback runbook | exercised in E3 | DONE (web cache drill passed; native steps documented for C13) |
| G9 | Post-release monitoring checklist | 24 h and 7 d checks | DOING (due 18 Dec / 24 Dec) |

### H. Product v2.0 (`ROADMAP.md`)

| ID | Task | Check | Status |
|---|---|---|---|
| H1 | Real signed data feed with freshness SLO and rollback | `sampleRotation: false`; 7-day run | NEEDS YOU |
| H2 | Store billing: sandbox purchase, restore, cancel, refund | both stores | NEEDS YOU |
| H3 | Automatic sync and signed, expiring party pages | conflict suite + two devices | LATER (not built, not sold) |
| H4 | Widgets / Live Activity | deep link to the right screen | LATER (not built, not sold) |
| H5 | Five more locales | pseudo-locale + JA QA | LATER |
| H6 | Tablet/foldable layouts | screenshots + interaction test | LATER |
| H7 | Every Pro row real or removed | five real rows, no promise | DONE (4 later-phase promises removed from engine, Pro screen, tests and audit) |
| H8 | Accessibility certification (VoiceOver/TalkBack scripts) | signed checklist | NEEDS YOU |
| H9 | Support runbook, FAQ and store support URL | live URL | DONE (SUPPORT.md + FAQ, docs/STATUS.md, GitHub Issues URL; email inbox confirmation still owner) |

### I. Documentation and architecture

| ID | Task | Check | Status |
|---|---|---|---|
| I1 | Architecture overview and ADRs | `docs/ARCHITECTURE.md`, `docs/adr/` | DONE |
| I2 | Operations and incident runbooks | `docs/OPERATIONS.md` | DONE |
| I3 | Release checklist | `docs/RELEASE_CHECKLIST.md` | DONE |
| I4 | Store readiness checklist | `docs/STORE_READINESS.md` | DONE |
| I5 | Data source ledger and licences | per-source terms + review date | NEEDS YOU |

## Wave record

### Wave 1 — governance, CI, accessibility, routes (13 December 2026)

Landed governance, CI supply-chain workflows (audit, CodeQL, Dependabot,
dependency review, secret scan, SBOM artifact), the accessibility gate, Quick
Find recents, the route matrix, privacy/operations runbooks and issue forms.
Result: 572 tests / 78 files, web 9/9 at 438.2 / 440 KiB, E2E 13/13, two-tab
10/10, accessibility pass, routes 36/36, secret scan clean.

### Wave 2 — finish-line hardening (14 December 2026)

Added the local support export (F3), offline/error gate (D6, 8/8), decoder fuzz
(D5), coverage floor (D1) and architecture ADRs (I1). Result: 593 tests / 82
files, web 9/9 at 445.0 / 446 KiB, offline 8/8, routes 37/37.

### Wave 3 — v1.0.2 release candidate (16 December 2026)

Shipped box history, custom alert rules and static party share pages; added the
EN/JA copy gate, wider a11y states, browser OCR gate, Supabase shim smoke and
version 1.0.2. Lowered web to 430.7 / 436 KiB and native to 4.143 / 3.045 MB.

### Wave 4 — v1.1.0 parity release (17 December 2026)

Shipped local raid groups, DM rooms, catch feed and cards, favourite marks and
Compare 2, raid flares, purification preview, Catch Check HP/level, evolution
data and previews. Web cap 448 KiB (446.6 measured); native cap 4.26 / 3.16 MB
(Android 4,249,681 / 3,148,774 B; iOS 4,236,132 / 3,140,575 B). E2E 13/13;
734 tests / 103 files.

### Wave 5 — finish pass and v1.1.1 (17 December 2026)

- **Retry race fix** — `load()` in `apps/mobile/src/store.tsx` sets loading on
  every entry so Retry waits for the repository and fallback migration before
  `appReady`. E2E 13/13.
- **Pro rows trimmed** — `PRO_FEATURES` and `PRO_FEATURE_INFO` hold five real
  rows; the Pro screen and Data copy carry no later-phase promises; tests,
  EN/JA copy and free-tier audit updated (13/13).
- **Supply chain** — dependency graph and alerts enabled; dependency-review
  rerun passed; `.github/workflows/release-sbom.yml` writes and attaches the
  CycloneDX SBOM on each published release; required check `verify` set on
  `main`. On `v1.1.1` (`9b2f9c5`): CI `verify` 50178877927, security 50178877802,
  CodeQL 50178877803 and release-SBOM 50178976149 passed; SBOM 733,940 B
  attached. Two moderate Dependabot alerts remain open for transitive
  `minimatch` 10.2.6 via `@expo/fingerprint` (patched in 11.0.8; Dependabot PRs
  open). `7772257` fixes the date-coupled Today test on main; `data-refresh`
  run 50182061010 and CI `verify` run 50182055011 passed on it.
- **Drills** — `scripts/drill-backup-restore.ts` (box edit + 24 seeded Box /
  4 chat rooms exported and restored in a fresh profile) and
  `scripts/drill-rollback.ts --previous` (v1.1.0 → v1.1.1 → v1.1.0 cache and
  entry swap; catalogue unchanged). Native rollback stays with C13.
- **Support and status** — SUPPORT.md FAQ, docs/STATUS.md, operations SLO and
  drill records, incident and store drafts aligned to v1.1.1.
- **Release** — version 1.1.1; 734 tests / 103 files; coverage 74.62 / 63.55 /
  69.11 / 77.95; web 9/9 at 445.9 / 448 KiB; native 4/4 at Android 4,246,775 /
  3,143,237 B and iOS 4,234,047 / 3,135,038 B; startup 9/9 (cold 348 / 2,731 ms,
  repeat 40 / 299 ms); E2E 13/13; tabs 10/10; routes 37/37; offline 8/8; OCR
  3/3; shims 2/2; secret scan clean (242 files); a11y pass (2,444 44 px
  warnings, no WCAG AA failure). Tagged `v1.1.1`, GitHub release with SBOM,
  deployed with 24/24 preview and production smoke.

## What remains

No repo-owned task on the board remains open. These are the known open items:

1. **Time-based:** E8 (7-day production smoke, due 22 December 2026) and G9
   (v1.1.1 24 h / 7 d checks, due 18 / 24 December 2026).
2. **Owner-blocked:** C8–C12, A1/A4–A8, B1/B7/B8, D7–D9, E6/E7, F1, G2–G5,
   I5, H1/H2/H8 and the unbuilt v2.0 rows (C9, E5, D10, F2, H3–H6).
3. **Next patch:** the Account and Move sync copy now matches "not built and
   not sold", the About heading derives from `APP_VERSION`, and
   `apps/mobile/test/copy-guard.test.ts` guards the claim, heading and release
   metadata (main commit `e3ce280`). These are not in the shipped `v1.1.1`
   build. The two moderate `minimatch` alerts wait for an upstream
   Expo/fingerprint update; do not force a major override.

See `ROADMAP.md#finish-line` and `ROADMAP.md#what-only-you-can-provide` for the
short order and the exact asks.

## What only you can provide

- A licence decision and legal review of the privacy policy, terms, incident
  notification and fan disclaimer.
- One Supabase project, publishable key, OAuth providers and two test accounts.
- One Android and one iOS device, or a device farm, plus a calendar and Files app.
- Apple/Google/EAS signing access and store accounts.
- A licensed data source and a decision on E2E relay encryption.
- Store listing assets and final privacy labels; a monitored support inbox.

Until those exist, the five blocked cards stay **BLOCKED**. The code and
runbooks are ready; the evidence cannot be faked.

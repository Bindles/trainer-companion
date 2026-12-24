# Operations — Trainer Companion

Status: **active runbook, 24 December 2026.** It describes the `v1.1.1`
release plus the 24 December portfolio-site and `/demo` deploy on `main`, and the
optional Supabase project. Targets below
are internal best-effort goals, not measured guarantees. The app has no remote
crash reporting and no 24/7 pager; this runbook is written for a solo
maintainer. A backup maintainer is not named yet (see Open gaps).

Related: [`STATUS.md`](STATUS.md), [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md),
[`INCIDENT_RESPONSE.md`](INCIDENT_RESPONSE.md), [`../SUPPORT.md`](../SUPPORT.md),
[`../PRIVACY.md`](../PRIVACY.md), [`../infra/supabase/README.md`](../infra/supabase/README.md),
[`../apps/mobile/BETA.md`](../apps/mobile/BETA.md).

## Service map

| Service | What it does | Where | If it fails |
|---|---|---|---|
| Static web app | Serves `apps/mobile/dist`: landing page at `/`, app shell at `/today` and `/demo`, hashed JS, catalogue JSON/`.br`, `/sw.js`, `/shell/index.html`, `/site/*` | Freebuff Sites host | Web unavailable; native/local unaffected |
| Web Worker | `/api/health`, `/api/me`, same-origin auth routes, `/auth/freebuff/*`, landing at `/`, SPA fallback to `/shell/` | Same host | Health/auth fails; the static app may still load |
| Supabase Auth | Optional Google/Apple/GitHub or host account identity | Supabase project | Sign-in and cloud backup unavailable; local loop works |
| Supabase Postgres/RLS | Optional `trainer_backups` snapshots | Supabase project | Backup/restore unavailable; local data safe |
| Supabase Realtime | Optional public relay rooms, Team Up board, meetup polls | Supabase project | Live rooms fall back to local-only; no server archive |
| GitHub Actions | CI, native compile, production smoke every 6 h, data refresh | GitHub | No automated signal; run the checks by hand |
| OCR profile host | Optional HTTPS profile refresh | Configured URL | Cached/bundled profiles stay in use |
| Data ingest | Daily catalogue refresh; uploads an artifact, never deploys | GitHub Actions | Last good bundle stays; sample labels stay |

There is no game-server connection, no push server and no analytics backend.

## SLOs and current evidence

| SLI | Internal target | How it is measured | Current evidence |
|---|---|---|---|
| Web availability | 99.9% per calendar month (error budget ~43 min 12 s) | Scheduled production smoke every 6 h (a sample, not a full uptime monitor) | 26/26 after the 24 Dec 2026 portfolio deploy (preview and production); 24/24 after the v1.1.1 preview and production deploys (17 Dec 2026) and earlier releases; 6 h workflow exists |
| `/api/health` | 99.9% | Smoke check | 26/26 includes health; v1.1.1 returned `{"ok":true,"app":"trainer-companion","auth":"freebuff"}` |
| Cold app-ready | p75 < 5,000 ms on 1.6 Mbps / 150 ms / 4× CPU | `scripts/measure-startup.ts` | **2,580 ms** v1.0.0 / **2,338 ms** wave-1 local; **2,657 ms** on the 13 Dec v1.0.0 deploy; **2,739–3,654 ms** across three 14 Dec v1.0.1 live runs; **2,666–3,082 ms** across three 17 Dec v1.0.2 live runs; **2,519 ms** local v1.1.0 and **2,623–2,668 ms** across three live v1.1.0 runs; **2,731 ms** local v1.1.1 and **2,622–2,681 ms** across three 17 Dec v1.1.1 live runs (medians of three) |
| Repeat app-ready | p75 < 1,000 ms on the same profile | `scripts/measure-startup.ts` | **384 ms** v1.0.0 / **286 ms** wave-1 local; **295 ms** on the 13 Dec v1.0.0 deploy; **323–539 ms** across three 14 Dec v1.0.1 live runs; **336–415 ms** across three 17 Dec v1.0.2 live runs; **332 ms** local v1.1.0 and **302–367 ms** across three live v1.1.0 runs; **299 ms** local v1.1.1 and **303–316 ms** across three 17 Dec v1.1.1 live runs |
| Startup JS | ≤ 230 KiB compressed | Perf budget | **191.8 KiB** v1.0.0 / **192.6 KiB** wave-1 local; **196.8 KiB** on the 13 Dec v1.0.0 deploy, **197.6 KiB** on the 14 Dec v1.0.1 deploy, **186.0–186.2 KiB** on the 17 Dec v1.0.2 deploy, **188.3 KiB** on the 17 Dec v1.1.0 deploy and **186.5–186.6 KiB** on the 17 Dec v1.1.1 deploy (181.8 KiB local) |
| Relay availability | 99.5% when a relay is configured | Supabase status + a room probe | No hosted project exists here; not measured |
| Data freshness | p95 < 6 h when a live feed is active | `packages/data/out/meta.json` and app stale banner | **Not active.** The shipped rotation is labelled sample data |
| Production smoke | 100% of scheduled runs pass | GitHub Actions `production smoke` | 26/26 on the 24 Dec 2026 preview and production deploys; 24/24 on every earlier release deploy including v1.1.1 (17 Dec); scheduled runs green since 15 Dec 2026 |
| Backup/restore (local) | drill passes when run | `scripts/drill-backup-restore.ts` | Passed 17 Dec 2026: 24 seeded Box items, 4 chat rooms and an edited nickname exported from profile A and matched in fresh profile B |
| Rollback (web cache) | drill passes when run | `scripts/drill-rollback.ts --previous <prev-dist>` | Passed 17 Dec 2026: v1.1.0 → v1.1.1 → v1.1.0; entry and cache version changed each way; catalogue hash unchanged |

The error budget policy: if a month burns 50% of the web budget, freeze feature
work until the cause is fixed; at 100%, ship only reliability fixes until the
next month is green. With no full uptime monitor, treat two consecutive smoke
failures as a P1 incident.

## Signals we have

- **Production smoke** — `.github/workflows/smoke.yml` runs `npm run smoke:prod`
  every 6 hours and on demand. It checks the landing page at `/`, 19 app routes
  (including `/today` and `/demo`), the SPA shell and hashed script, `/sw.js`,
  `/api/health`, a same-origin 401, a foreign-origin 403, and a real 404 for a
  missing asset (26 checks total).
- **CI** — `ci.yml` runs typecheck, tests, free-tier audit, builds, native bundle
  gate, budgets/startup, E2E and two-tab storage. A red run blocks a release.
- **Native workflow** — Android compile/unit tests and iOS simulator build on
  relevant changes.
- **Data refresh** — daily ingest artifact; check the latest workflow run, then
  inspect `meta.json` for source age and `sampleRotation`. Dispatch run
  50182061010 passed on 17 December 2026 and uploaded `catalogue-bundle`.
- **Supabase dashboard** — Auth users, database size, Realtime connections,
  API errors, RLS denies. No custom alerting exists.
- **Support channel** — public GitHub Issues and [`../SUPPORT.md`](../SUPPORT.md)
  are the tracked support path; [`STATUS.md`](STATUS.md) is the status note. The
  `support@trainercompanion.app` address shown in the app is not confirmed as
  monitored yet; that is an owner check.
- **Local metrics** — opt-in counts on the device; they never leave it, so they
  are not a production signal.

## Signals we do not have

- No remote crash reporting, symbol maps or funnel dashboard.
- No pager or 24/7 on-call.
- No full uptime monitor; the 6-hour smoke can miss a short outage.
- No hosted relay/project in this workspace, so no production relay metrics.
- No store review or install telemetry.

## Routine checks

| When | Check |
|---|---|
| Every deploy | Full [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md), then `npm run smoke:prod` |
| Daily | Review the last 4 smoke runs and the support inbox; check the Supabase dashboard if configured |
| Weekly | Run `npm run typecheck`, the test suite and `npm run smoke:prod` by hand; review dependency/security workflow results |
| Monthly | Re-check the SLO table, error budget, backup/restore drill, dependency updates, store listing status and the data freshness clock |
| Quarterly | Incident drill, access review, privacy/data-map review, restore-from-artifact test |

## Deploy and rollback

### Deploy (web)

1. Follow the release checklist. Build with `bun run site:build` (or
   `npm --workspace @pt/mobile run web:build` plus the worker build).
2. Record the entry hash, catalogue hash, `sw.js` version, worker hash and the
   previous deployed artifact.
3. Publish `apps/mobile/dist` and `apps/mobile/deploy/worker.js` through the
   host's Sites flow. This repository has **no deploy command**; the host flow
   is manual and needs owner approval.
4. Run `npm run smoke:prod` (expect 26/26). Open `/` (landing) and `/demo`
   (seeded demo with no onboarding) in a browser, then open Settings → About on
   the live site at 420 px and 360 px, in English and Japanese. Confirm the
   version, notes, console and precache count.
5. Keep the previous artifact and its hashes until the next release is green.

### Last deploy

24 December 2026, 21:51 UTC — portfolio site and `/demo` on `main` (version
still **1.1.1**; tag `v1.1.1` stays at `9b2f9c5`): preview deploy at 21:49:12
UTC and production at 21:51:32 UTC. Entry `index-fS_8fVTr.js` (586,346 B;
SHA-256 `3b1f8c84…`), app shell `index.html` SHA-256 `c04238da…` and
`shell/index.html` SHA-256 `fa3e8d2c…`, landing `dist/site/index.html` 73,223 B
SHA-256 `336e5b86…`, catalogue unchanged (`bundle.v1-C3SjUUwF.json` 728,285 B;
67,002 B / 65.4 KiB brotli; SHA-256 `e97a2e21…`; `.br` SHA-256 `0e8ee52e…`),
worker 54,938 B (SHA-256 `90afdc38…`) and service worker `d139a919e57b`
(16 precache files, caches `/shell/index.html`; SHA-256 `adc8a047…`). `/`
serves the portfolio landing page; `/today` and `/demo` serve the app shell;
`/demo` skips onboarding and seeds 24 Pokémon, 2 saved parties, 3 scan records
and 4 chat rooms; older demo profiles without parties or scans get those sample
records backfilled. Sites redirects `/index.html` to `/` (now the landing) and
`/shell.html` to `/shell`, so the app shell for SW precache and the SPA fallback
lives at `dist/shell/index.html`; the Worker tries `/shell/` then
`/shell/index.html`. Local gates: 742 Vitest tests / 105 files, E2E 13/13,
routes 37/37 (fresh `/demo` profile), offline 8/8, budgets 9/9. Preview and
production passed the 26-check smoke; after full cache propagation a live
browser check on 24 December 2026 at 1440, 390 and 320 px confirmed the landing
copy, images and mobile menu, the `/demo` CTA, seeded parties and scan history,
no horizontal overflow and no console errors. Existing visitors with the old
app-shell service worker from before this deploy may need one reload to drop
the old cache and see the landing at `/`.

17 December 2026, 22:55 UTC, `v1.1.1`: preview deploy at 22:55:24 UTC and
production at 22:55:49 UTC. Entry `index-Co9ZtVNy.js` (573,723 B; SHA-256
`02b7e731…`), `index.html` SHA-256 `6f45cba1…`, catalogue
`bundle.v1-C3SjUUwF.json` (728,285 B; 67,002 B / 65.4 KiB brotli; SHA-256
`e97a2e21…`; `.br` SHA-256 `0e8ee52e…`), worker 54,308 B (SHA-256
`60edaf3c…`, unchanged) and service worker `3ac4d4015676` (16 precache files;
the share card is deliberately not precached; SHA-256 `cbfad940…`). Preview and
production each passed the 24-check smoke on the first run. `/api/health`
returned `{"ok":true,"app":"trainer-companion","auth":"freebuff"}`,
`/sw.js` served `3ac4d4015676` and `/blog` returned 200. A live browser check
on 17 December 2026 confirmed Settings → About shows **1.1.1 · December 2026**,
`WHAT’S NEW IN 1.1.1` in English and `1.1.1の新機能` in Japanese, with no
console errors. The live build was measured three times on 17 December in the
1.6 Mbps / 150 ms / 4× CPU profile with
`bun scripts/measure-startup.ts https://trainer-companion-wjxl2c.freebuff.site`.
Cold app-ready medians were **2,622 ms** (range 2,589–5,516), **2,668 ms**
(range 2,623–2,681) and **2,681 ms** (range 2,653–2,720). Repeat medians were
**303 ms** (range 301–314), **316 ms** (range 290–344) and **316 ms** (range
308–319). Cold first paint medians were 396, 404 and 416 ms; repeat first paint
medians were 40, 48 and 40 ms. The repeat downloaded no app JS in any run.
Startup JS was 186.5–186.6 KiB and the total was 293.0–293.2 KiB. As before,
the live catalogue body was 92.3–92.5 KiB on the wire because the host
compresses the JSON with gzip instead of serving the 67,002-byte `.br` twin.
Each live run passed 7 of the 8 startup checks; the local build passes 9/9.

Previous deploy: `v1.1.0` on 17 December 2026 at 22:09 UTC (`d4d83c3`, entry
`index-BAe6rBN1.js`, service worker `41f1c24c1474`; live cold app-ready
2,623–2,668 ms, repeat 302–367 ms). `v1.0.2` stays at `7b1ce74`
(`index-BNIfWOMz.js`, service worker `55045806f14e`), `v1.0.1` at `18ad8e1`
(`index-CWL_cPe7.js`) and `v1.0.0` at `9fe14a9` (`index-Dk7wTeS5.js`). Tag
`v1.1.0` points at `d4d83c3`. Annotated tag `v1.1.1` (`c175c4d`) points at
release commit `9b2f9c5ffc31fd3e795c0b02084e32305ee7f900` on `main`; the GitHub
release is https://github.com/Bindles/trainer-companion/releases/tag/v1.1.1
(published 23:02:07 UTC on 17 December 2026, `sbom.cdx.json` 733,940 B). On that
commit, CI `verify` run
[50178877927](https://github.com/Bindles/trainer-companion/actions/runs/50178877927),
security run 50178877802, CodeQL run 50178877803 and release-SBOM run
50178976149 passed. `main` requires the `verify` check and blocks force pushes
and deletions. Two moderate Dependabot alerts are open for transitive
`minimatch` 10.2.6 via `@expo/fingerprint` (patched in 11.0.8); dependency
review and the high/critical production audit pass.

Post-release test hardening: main commit `7772257` makes the Today freshness
tests use a sample clock inside the curated boss window with healthy sources,
independent of ingest time. Daily `data-refresh` dispatch run
[50182061010](https://github.com/Bindles/trainer-companion/actions/runs/50182061010)
passed on `7772257` at 23:20 UTC on 17 December 2026 and uploaded the
`catalogue-bundle` artifact; CI `verify` run 50182055011, security run
50182054956 and CodeQL run 50182054823 passed on `7772257`. Three earlier
scheduled runs (50036773705, 49832071544, 49682598591) had failed on the
date-coupled test. The `v1.1.1` tag and shipped web build are unchanged.

Post-release copy polish: main commit `e3ce280` aligns the Account and Move
sync copy with "not built and not sold" (JA "未実装で、販売もしていません"),
derives the About heading from `APP_VERSION` and adds
`apps/mobile/test/copy-guard.test.ts` to guard the sync claim, heading and
release metadata. Local checks on `e3ce280`: typecheck exit 0; copy guard 3/3
and EN/JA copy test 4/4; `git diff --check` exit 0. The `v1.1.1` tag and shipped
web build are unchanged.

### Rollback (web)

1. `git checkout v1.1.0`, run `bun run site:build`, deploy the fresh
   `apps/mobile/dist` and `apps/mobile/deploy/worker.js`, then return to `main`.
   Keep the same origin. To roll back to `v1.1.1`, use `git checkout v1.1.1`
   instead; the `v1.1.1` entry is `index-Co9ZtVNy.js`. The 24 December portfolio
   deploy on `main` uses `index-fS_8fVTr.js` and service worker `d139a919e57b`. A rollback to `v1.1.0`
   serves `index-BAe6rBN1.js`; `v1.0.1` and `v1.0.0` rebuild from `18ad8e1` or
   `9fe14a9`.
2. Run `npm run smoke:prod`; confirm the previous entry hash and service worker
   version are served.
3. Tell users to reload once. The new service worker drops the old cache on
   activate; a tab that stays open may keep the old cache until reload.
4. Record the rollback time, reason, artifact hashes and smoke result in
   `FINISH.md` C13 or the incident record.
5. Local proof: `tsx scripts/drill-rollback.ts --previous <previous-dist>` runs
   the cache and entry swap on a local origin without touching production.

### Native rollback

There is no EAS project or published update here. Reinstall the previous signed
build on the test devices; later, use EAS Update's rollback to the previous
runtime/update. Store builds roll out in stages so a bad build can be halted.
Never reuse a version code/build number.

### Data bundle rollback

The app ships the catalogue inside the web build (hashed JSON + `.br`) and the
native bundle. Rebuild with the previous `packages/data/out/bundle.v1.json` and
`meta.json`, deploy the matching web build and native build, and record the
catalogue hash. The app labels sample data; do not turn on live claims for a
rolled-back sample bundle.

### Database rollback

`infra/supabase/migrations/0001_trainer_backups.sql` is additive and
idempotent. Dropping the table or policies is destructive; take a project
backup first and get owner approval. There is no down migration in the repo.

## Playbooks

### Supabase outage or misconfiguration

1. Confirm with the status page and a direct REST/Realtime probe.
2. The local app keeps working. The account screen shows an error; do not sign
   the user out or clear local data.
3. Backup/restore and relay show their own errors. **Use local only** keeps chat
   local.
4. If the project is misconfigured (wrong key, RLS changed), stop retries, keep
   the last known good settings, and follow the security incident path if data
   may have been exposed.
5. After recovery, verify a two-account RLS check and one backup/restore before
   announcing recovery.

### Relay abuse or public-channel incident

1. The app has no moderation server. A block/report is local and can only hide
   content on that device; the report text is copied by the user.
2. If the community relay is being abused, remove `EXPO_PUBLIC_COMMUNITY_RELAY_*`
   from the build or tell users to use **Use local only**. Rotating a public
   project key means a new build; a project-level restriction may be faster.
3. Preserve evidence (room code, timestamps, frames) only if the reporter
   consents. Do not post personal data in a public issue.
4. If private data was posted, treat it as a privacy incident; see
   [`INCIDENT_RESPONSE.md`](INCIDENT_RESPONSE.md).

### Data-refresh failure

1. Open the failed `data-refresh` run and read the failing step. `npm run ingest`
   can succeed while `npm test` fails on a date-coupled test; check the test
   name and log first.
2. The workflow uploads an artifact only on success and never deploys; the last
   good bundle remains live. Do not hand-edit `packages/data/out`.
3. Reproduce with `npm run ingest`, then `npm test`; compare `meta.json` source
   ages and `sampleRotation`.
4. If source data is stale, keep the sample/stale labels and pause live claims.
   Publish only after review; rollback to the previous bundle if a new one is
   wrong.

### Sign-in failure

1. Distinguish "no Supabase values" (expected; local dashboard) from a real
   provider/redirect failure.
2. Check the Supabase Auth logs, allowed redirect URLs, provider status and the
   site origin.
3. For the host Freebuff path, check `/auth/freebuff/session` 401/404 and the
   Worker logs. A 404 means the route is not mounted.
4. Never ask a user to paste a service-role key. Only the public publishable/anon
   key is valid.

### Backup/restore drill

**Local (works today):**

1. In browser profile A, edit a box item through the UI, then export JSON.
2. In a fresh profile B, import the file; confirm the summary and the box/party
   counts.
3. Confirm scans, chat and the local trainer circle behave as documented
   (import replaces the snapshot; cloud restore is portable-only).
4. Delete the test profiles. Record the date and result.

Run `bun scripts/drill-backup-restore.ts` after `bun run site:build`. Result on
**17 December 2026**: profile A exported 24 seeded Box items (one renamed with
`Backup Drill …`), 0 parties, 0 scans and 4 seeded chat rooms in a 29,343-char
local file. Fresh profile B imported it and matched Box ids, the nickname,
parties, scans and chat rooms. That record predates the 24 December 2026 demo
seed, which now adds 2 saved parties and 3 scan records; a new drill should
export and restore those too, and the export/import paths stay covered by the
store and move tests.

**Cloud (needs A4/C8):**

1. Apply `0001_trainer_backups.sql`; sign in as account A; upload a backup.
2. Sign in as account B; confirm it cannot read A's row.
3. Restore A on a second device; confirm box, parties and portable settings
   match, and local scans/chat/circle survive.
4. Upload six backups; confirm the trigger keeps five.
5. Delete all backups as A; confirm B is unaffected.

### Rollback drill

Keep the previous web artifact. Deploy the current build, then redeploy the
previous one, run smoke, and record the hashes. Repeat for the native build when
a signed build exists.

**Web cache — exercised 17 December 2026.** `tsx scripts/drill-rollback.ts
--previous /tmp/tc-v110-dist` started with `v1.1.0` (`index-BAe6rBN1.js`, cache
`trainer-companion-41f1c24c1474`), switched the same local origin to `v1.1.1`
(`index-Co9ZtVNy.js`, cache `trainer-companion-3ac4d4015676`), then switched
back. Each step loaded the matching entry and left only the matching cache.
The catalogue `bundle.v1-C3SjUUwF.json` had SHA-256 `e97a2e21…` in both builds,
so no catalogue rollback was needed. The production rollback command stays in
`### Rollback (web)` above.

**Native — not exercised.** No signed build exists (FINISH C13). The steps stay
in `### Native rollback`.

## On-call and escalation

| Role | Who | Responsibility |
|---|---|---|
| Incident lead | Maintainer | Confirm, contain, decide, write the record |
| Backup | **TBD — name one** | Cover absence, review P0 decisions |
| Security | Maintainer; private advisory | Triage, preserve evidence, coordinate disclosure |
| Legal / privacy | **TBD — counsel** | Breach notification, policy and store questions |
| Host support | Freebuff Sites support | Hosting, Worker, DNS, logs |
| Supabase support | Supabase | Auth/Postgres/Realtime outage or abuse |
| Store support | Apple / Google | Review, rollout, takedown |

Targets (best effort, not 24/7): P0 acknowledge within **24 hours** and contain
as soon as possible; P1 within **1 business day**; P2 within **3 business days**;
P3 next release. If the maintainer is unavailable, the backup owns the decision.
The support inbox and the GitHub security advisory are the intake points.

## Open gaps

- No pager, full uptime monitor, crash reporting or remote metrics.
- No named backup maintainer or monitored `support@trainercompanion.app` inbox
  confirmed; public GitHub Issues and `SUPPORT.md` are the tracked path.
- No hosted Supabase project, relay, store listing or signed build. The cloud
  backup/restore drill, relay load test and native rollback stay open with C8,
  C9 and C13.
- Local backup/restore and web-cache rollback drills passed on 17 December 2026.
  Scheduled smoke has run green since 15 December; the 7-day check that was due
  22 December 2026 has not been run yet.
- The data freshness SLO is not active until the live feed exists.
- Host log retention and the Freebuff session policy are not reviewed here.
- The live Settings → About screen was checked in English and Japanese in a
  browser on 17 December 2026, with no console errors; the served entry matches
  the local build.

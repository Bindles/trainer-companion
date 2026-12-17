# Operations — Trainer Companion

Status: **proposed runbook, 17 December 2026.** It describes the v1.1.0
deployment (the last deploy) and the optional Supabase project. Targets marked
**proposed** are goals, not measured guarantees. The app has no remote crash reporting and no
24/7 pager; this runbook is written for a solo maintainer. A backup is not
named yet (see Open gaps).

Related: [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md),
[`INCIDENT_RESPONSE.md`](INCIDENT_RESPONSE.md), [`../PRIVACY.md`](../PRIVACY.md),
[`../infra/supabase/README.md`](../infra/supabase/README.md),
[`../apps/mobile/BETA.md`](../apps/mobile/BETA.md).

## Service map

| Service | What it does | Where | If it fails |
|---|---|---|---|
| Static web app | Serves `apps/mobile/dist` (hashed JS, catalogue JSON/`.br`, `/sw.js`, `/ocr/*`) | Freebuff Sites host | Web unavailable; native/local unaffected |
| Web Worker | `/api/health`, `/api/me`, same-origin auth routes, `/auth/freebuff/*` | Same host | Health/auth fails; the static app may still load |
| Supabase Auth | Optional Google/Apple/GitHub or host account identity | Supabase project | Sign-in and cloud backup unavailable; local loop works |
| Supabase Postgres/RLS | Optional `trainer_backups` snapshots | Supabase project | Backup/restore unavailable; local data safe |
| Supabase Realtime | Optional public relay rooms, Team Up board, meetup polls | Supabase project | Live rooms fall back to local-only; no server archive |
| GitHub Actions | CI, native compile, production smoke every 6 h, data refresh | GitHub | No automated signal; run the checks by hand |
| OCR profile host | Optional HTTPS profile refresh | Configured URL | Cached/bundled profiles stay in use |
| Data ingest | Daily catalogue refresh; uploads an artifact, never deploys | GitHub Actions | Last good bundle stays; sample labels stay |

There is no game-server connection, no push server and no analytics backend.

## Proposed SLOs and current evidence

| SLI | Proposed SLO | How it is measured | Current evidence |
|---|---|---|---|
| Web availability | 99.9% per calendar month (error budget ~43 min 12 s) | Scheduled production smoke every 6 h (a sample, not a full uptime monitor) | 24/24 after the v1.1.0 preview and production deploys (17 Dec 2026), the v1.0.2 deploys (17 Dec 2026) and the v1.0.0/v1.0.1 deploys (13–14 Dec 2026); 6 h workflow exists |
| `/api/health` | 99.9% | Smoke check | 24/24 includes health |
| Cold app-ready | p75 < 5,000 ms on 1.6 Mbps / 150 ms / 4× CPU | `scripts/measure-startup.ts` | **2,580 ms** v1.0.0 / **2,338 ms** wave-1 local; **2,657 ms** on the 13 Dec v1.0.0 deploy; **2,739–3,654 ms** across three 14 Dec v1.0.1 live runs; **2,666–3,082 ms** across three 17 Dec v1.0.2 live runs; **2,519 ms** local v1.1.0 and **2,623–2,668 ms** across three 17 Dec v1.1.0 live runs (medians of three) |
| Repeat app-ready | p75 < 1,000 ms on the same profile | `scripts/measure-startup.ts` | **384 ms** v1.0.0 / **286 ms** wave-1 local; **295 ms** on the 13 Dec v1.0.0 deploy; **323–539 ms** across the three 14 Dec v1.0.1 live runs; **336–415 ms** across the three 17 Dec v1.0.2 live runs; **332 ms** local v1.1.0 and **302–367 ms** across the three 17 Dec v1.1.0 live runs |
| Startup JS | ≤ 230 KiB compressed | Perf budget | **191.8 KiB** v1.0.0 / **192.6 KiB** wave-1 local; **196.8 KiB** on the 13 Dec v1.0.0 deploy, **197.6 KiB** on the 14 Dec v1.0.1 deploy and **186.0–186.2 KiB** on the 17 Dec v1.0.2 deploy, and **188.3 KiB** on the 17 Dec v1.1.0 deploy |
| Relay availability | 99.5% when a relay is configured | Supabase status + a room probe | No hosted project exists here; not measured |
| Data freshness | p95 < 6 h when a live feed is active | `packages/data/out/meta.json` and app stale banner | **Not active.** The shipped rotation is labelled sample data |
| Production smoke | 100% of scheduled runs pass | GitHub Actions `production smoke` | 24/24 on 13 Dec, on the 04:41 and 19:52 builds on 14 Dec, on the 17 Dec v1.0.2 preview and production deploys, and on the 17 Dec v1.1.0 preview and production deploys; schedule every 6 h |

The error budget policy: if a month burns 50% of the web budget, freeze feature
work until the cause is fixed; at 100%, ship only reliability fixes until the
next month is green. With no full uptime monitor, treat two consecutive smoke
failures as a P1 incident.

## Signals we have

- **Production smoke** — `.github/workflows/smoke.yml` runs `npm run smoke:prod`
  every 6 hours and on demand. It checks 18 routes, the SPA shell, the hashed
  script, `/sw.js`, `/api/health`, a same-origin 401, a foreign-origin 403, and a
  real 404 for a missing asset (24 checks total).
- **CI** — `ci.yml` runs typecheck, tests, free-tier audit, builds, native bundle
  gate, budgets/startup, E2E and two-tab storage. A red run blocks a release.
- **Native workflow** — Android compile/unit tests and iOS simulator build on
  relevant changes.
- **Data refresh** — daily ingest artifact; inspect `meta.json` for source age
  and `sampleRotation`.
- **Supabase dashboard** — Auth users, database size, Realtime connections,
  API errors, RLS denies. No custom alerting exists.
- **Support inbox** — `support@trainercompanion.app` is the address shown in the
  app. Confirm it is monitored before publishing; a support request is the only
  user-visible signal.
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
4. Run `npm run smoke:prod` (expect 24/24). Open Settings → About on the live
   site at 420 px and 360 px, in English and Japanese. Confirm the version,
   notes, console and precache count.
5. Keep the previous artifact and its hashes until the next release is green.

### Last deploy

17 December 2026, 22:09 UTC, `v1.1.0`: entry `index-BAe6rBN1.js`
(577,127 B; SHA-256 `15851503…`), catalogue `bundle.v1-C3SjUUwF.json`
(728,285 B; 67,002 B / 65.4 KiB brotli; SHA-256 `e97a2e21…`; `.br` SHA-256
`0e8ee52e…`), worker 54,308 B (SHA-256 `60edaf3c…`, unchanged) and service
worker `41f1c24c1474` (16 precache files; the share card is deliberately not
precached; SHA-256 `05d3bf0a…`). The preview deploy came first at 22:08 UTC and
passed 24/24. After the production deploy at 22:09 UTC, the first smoke caught
an old cached shell naming the previous entry; once the origin served
`index-BAe6rBN1.js`, the next run passed 24/24. `/blog` returned 200 and the served
`group-rest` chunk includes the v1.1.0 post; `/api/health` returned
`{"ok":true,"app":"trainer-companion","auth":"freebuff"}`. The live About
screen was not rechecked in a browser; the served entry is the same
`index-BAe6rBN1.js` as the local build, which shows **1.1.0 · December 2026**
in Settings → About. The live build was measured on 17 December in the
1.6 Mbps / 150 ms / 4× CPU profile with
`bun scripts/measure-startup.ts https://trainer-companion-wjxl2c.freebuff.site`.
Three runs gave cold app-ready medians of **2,623 ms** (range 2,564–5,835),
**2,656 ms** (range 2,627–2,674) and **2,668 ms** (range 2,637–2,931), and
repeat medians of **306 ms** (range 299–337), **302 ms** (range 299–325) and
**367 ms** (range 333–424). Cold first paint medians were 388, 372 and 388 ms;
repeat first paint medians were 40, 52 and 64 ms. The repeat downloaded no app
JS in any run. Startup JS was 188.3 KiB and the total was 294.7–294.9 KiB. As
on the earlier deploys, the live catalogue body was 92.4–92.6 KiB on
the wire because the host compresses the JSON with gzip instead of serving the
67,002-byte `.br` twin next to it. Each live run passed 7 of the 8 startup
checks; the local build passes 9/9. The previous deploy was `v1.0.2`
(`7b1ce74`, `index-BNIfWOMz.js`, service worker `55045806f14e`) on
17 December 2026; `v1.0.1` stays at `18ad8e1` (`index-CWL_cPe7.js`) and
`v1.0.0` at `9fe14a9` (`index-Dk7wTeS5.js`). Tag `v1.1.0` points at `d4d83c3`; the full
release record stays on `main`.

### Rollback (web)

1. `git checkout v1.0.2`, run `bun run site:build`, deploy the fresh
   `apps/mobile/dist` and `apps/mobile/deploy/worker.js`, then return to `main`.
   Keep the same origin. The v1.0.2 entry was `index-BNIfWOMz.js`; a rollback to
   v1.0.1 or v1.0.0 is the same rebuild from `18ad8e1` or `9fe14a9`.
2. Run `npm run smoke:prod`; confirm the previous entry hash and service worker
   version are served.
3. Tell users to reload once. The new service worker drops the old cache on
   activate; a tab that stays open may keep the old cache until reload.
4. Record the rollback time, reason, artifact hashes and smoke result in
   `FINISH.md` C13 or the incident record.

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

1. Open the failed `data-refresh` run; read the ingest error.
2. The workflow uploads an artifact and never deploys; the last good bundle
   remains live. Do not hand-edit `packages/data/out`.
3. Re-run `npm run ingest`, then `npm test`; compare `meta.json` source ages and
   `sampleRotation`.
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

1. In browser profile A, create a box item and a party, then export JSON.
2. In a fresh profile B, import the file; confirm the summary and the box/party
   counts.
3. Confirm scans, chat and the local trainer circle behave as documented
   (import replaces the snapshot; cloud restore is portable-only).
4. Delete the test profiles. Record the date and result.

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
a signed build exists. This drill is **not yet exercised** in this workspace.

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
- No named backup maintainer or monitored support inbox confirmed.
- No hosted Supabase project, relay, store listing or signed build.
- The local and cloud backup drills, rollback drill and relay load test are not
  run yet.
- The data freshness SLO is not active until the live feed exists.
- Host log retention and the Freebuff session policy are not reviewed here.

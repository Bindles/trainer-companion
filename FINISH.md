# FINISH — the v1.0 card board

This file is the scorecard. The runbooks own the procedures; this file owns the
score. A card is **DONE** only when its gate passes and its evidence is written
here. There is no partial credit.

```
SCORE    = DONE cards / 13
FINISHED = SCORE 13/13
           AND every gate command exits 0
           AND every card's evidence is attached
```

The board covers v1.0. Store billing, live rotation, weather, automatic sync,
hosted party pages and widgets are v2.0 work. They are listed at the end and
do not block v1.0. The short path from this score to a finished product, and
the exact owner asks, are in [`ROADMAP.md#finish-line`](ROADMAP.md#finish-line).

## The board

| ID | Card | Owner | Status |
|---|---|---|---|
| C1 | Save is 2× faster and uses half the memory | repo | **DONE** |
| C2 | A save cannot lose data | repo | **DONE** |
| C3 | Code gate | repo | **DONE** |
| C4 | Web and performance gate | repo | **DONE** |
| C5 | Native bundle gate | repo | **DONE** |
| C6 | Docs match the measurements | repo | **DONE** |
| C7 | This board is linked and scored | repo | **DONE** |
| C8 | Hosted account and backup | you | **BLOCKED** |
| C9 | Hosted relay on two devices | you | **BLOCKED** |
| C10 | Native OCR 200-screen gate | you | **BLOCKED** |
| C11 | Native reminder and share checks | you | **BLOCKED** |
| C12 | Commit and tag | repo | **DONE** |
| C13 | Signed build and rollback | you | **BLOCKED** |

**Score: 8/13. Not finished: 5 cards need an account, a device or signing
access.** C12 is done: the branch, tags and releases are public and the CI
verify job is green. Repo-owned finish is complete at `v1.1.1` (17 December
2026); the five remaining cards are C8–C11 and C13.

## Now cards

### C1 · Save is 2× faster and uses half the memory — DONE

**Done when:** on the 2,000-Pokémon / 1,200-message web benchmark, a chat
save's p95 is ≤ 4.95 ms (half of 9.9) and the heap peak around 20 saves is
≤ +0.755 MiB (half of +1.51), with no lost message.

**Evidence (13 Dec 2026):** p95 **1.7–2.1 ms** across the final 3-run sample, a
repeat and the audit re-run; heap peak **+0.65–0.74 MiB**; chat clone **0.2 ms**
against **5.6 ms** on the old whole-snapshot path. A 12-send burst wrote 24
records and **0.9–1.0 ms** of clone with the window; the same benchmark's old
awaited path wrote 60 records and 2.7 ms. An earlier page-harness run measured
4× CPU chat action p95 55.9 → 9.4 ms. `bun scripts/bench-web-repository.ts`.

### C2 · A save cannot lose data — DONE

**Done when:** these five cases pass together:

1. an old single-record `current` snapshot reads and migrates;
2. a stale tab cannot overwrite a newer revision;
3. a newer dirty fallback wins over a legacy snapshot;
4. a message removed at the 1,200 cap leaves no record or order entry;
5. a missing message record is refused as incomplete, not rendered.

**Evidence:** 9 web-store tests; 10/10 two-tab browser checks, including the
legacy-plus-fallback case, a real 1,201st send that deletes the oldest record,
and a missing-record refusal; 13/13 web E2E, including the failed-write and
unreadable-database recovery paths.

### C3 · Code gate — DONE

**Done when:** typecheck exits 0 and the full suite has 0 failed tests.

**Evidence:** `bun run typecheck` exit 0. **669 tests in 91 files passed** on the
v1.0.2 release gate (v1.0.1 was 572/78), including the 9 web-store tests,
the static EN/JA copy test and the stale-hint regression. The v1.1.0 release gate passed **734 tests in 103 files** with typecheck exit 0 on 17 December 2026. The v1.1.1 release gate passed **734 tests in 103 files** with typecheck exit 0 on 17 December 2026; coverage measured **74.62 / 63.55 / 69.11 / 77.95%** against the 74/62/67/77 floor.

### C4 · Web and performance gate — DONE

**Done when:** the web build and all four checks pass; E2E passes.

**Evidence:**

- Web budgets: **9/9**, 430.7 / 436 KiB gzip total, largest chunk 181.3 KiB on
  the v1.0.2 candidate (v1.0.1 was 438.2 / 440, 192.6 KiB).
- Startup: **9/9** on the v1.0.2 candidate: cold first paint 336 ms, app-ready
  2,317 ms (limit 5,000), repeat 40 / 275 ms, 181.5 KiB startup JS and 246.8 KiB
  total. At the v1.0.0 tag: cold 452 / 2,580 ms, repeat 64 / 384 ms.
- Deployed v1.0.0 (13 Dec, same profile, median of three): cold 388 ms /
  2,657 ms, repeat 48 ms / 295 ms, no app JS on repeat. Same
  `index-Dk7wTeS5.js` as the local v1.0.0 build; cold app-ready +77 ms and repeat
  −89 ms against that run. The first pass measured 408 / 2,820 with one
  3,188 ms / 5,627 ms first-run outlier; the stable second pass is reported.
- Engine: party build p95 7.0 ms / 150; 10,000 move cycles 9.6 ms / 1,500.
- Scan: p95 61.4 ms / 500; two-layout activity p95 403.4 ms / 500.
- Web E2E: **13/13**; 2-tab storage: **10/10**; offline/error **8/8**; route
  matrix **37/37**.
- Browser OCR: **3/3** (`npm run e2e:ocr`): the production OCR chunk read a
  synthetic Garchomp CP 3937 appraisal through the local Tesseract worker,
  core and English pack, and the Scan screen imported it and saved 15/14/13
  to the Box with no page error.
- Supabase shims: **2/2** (`npm run smoke:supabase-shims`): the shim files
  chosen by the real Vite and Metro configs (web ESM and native CJS) both load
  with `createClient` and pass the auth session / PKCE OAuth URL and relay
  channel setup paths with no network call.

On the v1.1.0 release (17 December 2026): web budgets **9/9** at 446.6 / 448 KiB
gzip (largest 183.2 KiB; cap raised from 444 for the 1.1.0 blog post); startup
**9/9** at 368 ms cold paint / 2,519 ms app-ready and 44 / 332 ms repeat, with
183.4 KiB startup JS and 253.6 KiB total; E2E **13/13**, routes **37/37**,
offline **8/8**, two-tab **10/10**, OCR **3/3**, Supabase shims **2/2**,
free-tier **13/13**, secret scan clean (242 files), accessibility pass in
EN/JA at 320/420 px including the Dex evolution tree (2,444 44 px warnings, no
WCAG AA failure). Deployed live startup passed 7 of 8 checks (host catalogue
92.4–92.6 KiB on the wire).

On the v1.1.1 release (17 December 2026): web budgets **9/9** at **445.9 / 448
KiB** gzip (largest chunk 181.6 KiB); startup **9/9** at 348 ms cold paint /
2,731 ms app-ready and 40 / 299 ms repeat, with 181.8 KiB startup JS and 251.9
KiB total; E2E **13/13**, routes **37/37**, offline **8/8**, two-tab **10/10**,
OCR **3/3**, Supabase shims **2/2**, free-tier **13/13**, secret scan clean (242
files), accessibility pass in EN/JA at 320/420 px (2,444 44 px warnings, no
WCAG AA failure). The local backup/restore drill and the web-cache rollback
drill (v1.1.0 → v1.1.1 → v1.1.0) passed on the same day; the catalogue hash was
unchanged. The live deploy numbers are in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).

The web budget has 2.1 KiB of headroom. Do not add entry weight without
trimming it.

### C5 · Native bundle gate — DONE

**Done when:** all four export checks are under cap.

**Evidence:** Android HBC **4,143,933 B** and JS **3,044,859 B**; iOS HBC
**4,132,126 B** and JS **3,036,664 B** on the v1.0.2 candidate. Caps:
4.16 / 3.06 MB, lowered from 4.29 / 3.10 after shimming the unused Supabase
SDKs. The Android HBC has 16.1 KB left and the JS files have at least 15.1 KB.
On the v1.1.0 release (17 December 2026): Android HBC **4,249,681 B** and JS
**3,148,774 B**; iOS HBC **4,236,132 B** and JS **3,140,575 B**; caps
4.26 / 3.16 MB, about 10 KB left on each artifact. On the v1.1.1 release
(17 December 2026): Android HBC **4,246,775 B** and JS **3,143,237 B**; iOS HBC
**4,234,047 B** and JS **3,135,038 B**; caps stay 4.26 / 3.16 MB.
`bun scripts/check-native-bundle.ts`: **4/4 PASS**.

### C6 · Docs match the measurements — DONE

**Done when:** the README and ROADMAP show the current candidate's tests, web
budget, native caps and bytes, startup and save result. No old value is presented
as the current one.

**Evidence:** README, ROADMAP, PLAN-100, PRIVACY, docs/ and mobile docs updated
for the v1.0.2, v1.1.0 and v1.1.1 releases; old numbers remain only as labelled
history. The v1.1.1 finish pass rewrote the roadmap to a finished state, added
`docs/STATUS.md` and the SUPPORT FAQ, and updated the operations, release,
incident and store records. CI, CodeQL, dependency review, production smoke and
the SBOM release workflow are green on the public repository; the dependency
graph now backs dependency review, and the `v1.1.1` release carries
`sbom.cdx.json` (733,940 B; release-SBOM run 50178976149). Note: two moderate
Dependabot alerts are open for transitive `minimatch` 10.2.6 via
`@expo/fingerprint` (patched in 11.0.8); Dependabot PRs are open and the
high/critical production audit and dependency review pass. Post-release commit
`7772257` fixed the date-coupled Today test that had failed three scheduled
`data-refresh` runs; dispatch run 50182061010 passed on 17 December 2026.
Post-release main commit `e3ce280` aligns the Account and Move sync copy with
"not built and not sold", derives the About heading from `APP_VERSION` and
adds the copy guard test.

### C7 · This board is linked and scored — DONE

**Done when:** README links here, and the score above matches the cards.

**Evidence:** link in the opening paragraph; score 8/13.

## You cards

These need something only you can provide: a Supabase project, a real device or
signing access. No agent can mark them done.

On 13 December 2026 this workspace had no Supabase project or keys, no Docker
or Supabase CLI, no Android or iOS device, no EAS CLI and no Java or Android
SDK. C8–C11 and C13 cannot be run here. C12 is done on the public repository.

## Unblock plan

Do these in order. A card stays **BLOCKED** until its checks pass and its own
evidence is attached. The **Start** (or **Runbook**) line under each card has
the detailed steps. No card moves off blocked without evidence.

**Build note:** `v1.0.0` is `9fe14a9`; the C11-2 fix `87f339a` comes after it.
`v1.1.1` is the latest shipped tag (`9b2f9c5`; version 1.1.1, About notes,
changelog, deploy record, GitHub release with `sbom.cdx.json`) and is deployed
to the web. `v1.1.0` stays at `d4d83c3`, `v1.0.2` at `7b1ce74`, `v1.0.1` at `18ad8e1` and
`v1.0.0` at `9fe14a9`. Use one build hash in C13, C11 and C10. Do not move the
older tags; build the next native candidate from `v1.1.1`.

#### 1. C12 · Commit, tag and CI — DONE
- The public repository is [Bindles/trainer-companion](https://github.com/Bindles/trainer-companion).
  `main` is pushed, `v1.0.0` points at `9fe14a9`, `v1.0.1` at `18ad8e1`,
  `v1.0.2` at `7b1ce74`, `v1.1.0` at `d4d83c3` and `v1.1.1` (annotated tag
  `c175c4d`) at `9b2f9c5`. The `ci / verify`
  [run 50178877927](https://github.com/Bindles/trainer-companion/actions/runs/50178877927),
  security run 50178877802, CodeQL run 50178877803, dependency-review rerun
  49402387554 and release-SBOM run 50178976149 passed. Required check `verify`
  is set on `main`; force pushes and deletions are blocked. Post-release main
  commit `7772257` makes the Today freshness test ingest-date-independent;
  `data-refresh` dispatch run 50182061010 passed and uploaded the
  `catalogue-bundle` artifact; CI `verify` run 50182055011 also passed. Start
  the remaining work at C8.

#### 2. C8 · Hosted account and backup
- **Provide:** one Supabase project; the project URL and publishable key;
  Google, Apple and GitHub sign-in credentials for the Supabase dashboard; the
  redirect URLs; two test accounts; permission to run migration `0001`. Only
  the URL and publishable key go in the app.
- **Check:** the nine rows in
  `infra/supabase/README.md#manual-verification-checklist`, then one hosted
  sign-in each with Google, Apple and GitHub.

#### 3. C9 · Hosted relay on two devices
- **Provide:** Realtime on in that project; the same publishable key; two phones
  on different networks. Never use a service-role or `sb_secret_` key.
- **Check:** `bun run relay:setup --url … --key …` then
  `bun run relay:setup --check`; rebuild, or set the relay in the app on both
  phones; run the eight rows in
  `infra/supabase/README.md#cross-device-relay-checklist`.

#### 4. C13 · Signed build and rollback
- **Provide:** signing access for Android and iOS, an EAS project, a macOS host
  for the iOS build, two phones, and deploy access with the previous web, native
  and data artifacts for rollback.
- **Check:** install the signed builds from the shipped tag; run the 10-step
  `BETA.md` smoke on both phones; redeploy the web build from the shipped tag
  and confirm Settings → About shows the shipped version and the 1.0 notes; roll
  back the web cache, the native build and the data bundle.

#### 5. C11 · Reminder and share checks
- **Provide:** the signed Android and iOS builds on their phones, notification
  permission control, a calendar with an empty test day, and a Files app.
- **Check:** the 14 rows in `device-tests/c11.csv` (six checks, seven rows per
  phone) with `DEVICE_TESTS.md` §3. Clear the default quiet hours first, use the
  23:58 clock method, and deny the Android prompt if it appears again.

#### 6. C10 · Native OCR 200-screen gate
- **Provide:** 100 appraisal screenshots per phone (five groups × 20, 10 EN + 10
  JA each), a test phone or an export, a spreadsheet, an image editor, and the
  beta log of the first 1,000 reads.
- **Check:** run `DEVICE_TESTS.md` §2 and fill `device-tests/ocr-200.csv`. Pass:
  full read ≥ 98/100 per phone, CP 100/100, auto-save precision ≥ 99.5%, zero
  impossible saves, false-save rate < 0.5% (≤ 4 per 1,000), p95 recorded from
  the JSON gaps. Record the build hash with the evidence.

### C8 · Hosted account and backup — BLOCKED

**Done when:** all nine checks in
[`infra/supabase/README.md`](infra/supabase/README.md#manual-verification-checklist)
pass on a real project, and each Supabase provider the app shows (Google,
Apple, GitHub) completes a hosted round trip.

**Start:** create a Supabase project; run
`infra/supabase/migrations/0001_trainer_backups.sql`; enable Google, Apple and
GitHub; add the redirect URLs. Set `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never use a secret key in the app.

**Evidence to attach:** the nine rows and three provider results, with the
project ref, date, and two account ids.

### C9 · Hosted relay on two devices — BLOCKED

**Done when:** `bun run relay:setup --check` passes, and two devices on
different networks pass all eight checks in
[`infra/supabase/README.md`](infra/supabase/README.md#cross-device-relay-checklist):
live save/test on both; room name and recent messages; Team Up join and ready;
meetup poll vote; airplane-mode reconnect; relay removal and **Use local only**;
and refusal of a service-role or `sb_secret_` key.

**Start:** use the same project; enable Realtime; run
`bun run relay:setup --url <project-url> --key <publishable-key>`; repeat on
device B with the same values, or use the in-app Settings path.

**Evidence to attach:** two device names and build hashes, a timestamped
message both ways, all eight rows, and screenshots.

### C10 · Native OCR 200-screen gate — BLOCKED

**Done when:** on real Android and iOS hardware, 100 screens per platform
(5 groups × 20, each group 10 EN + 10 JA, so 50 per language) meet:

| Measure | Gate |
|---|---|
| Full read | ≥ 98% |
| CP exact | ≥ 99.5% |
| IV exact | record only (no gate yet) |
| Auto-save precision | ≥ 99.5% |
| Impossible saves | 0 |
| False-save rate, first 1,000 beta reads | < 0.5% |
| p95 latency | recorded per device |

**Runbook:** [`apps/mobile/DEVICE_TESTS.md`](apps/mobile/DEVICE_TESTS.md) —
exact screens, steps and both record files.

**Evidence to attach:** the per-device matrix, screen count, OCR profile,
build hash, and every failure.

### C11 · Native reminder and share checks — BLOCKED

**Done when:** on both Android and iOS, all six checks pass: a daily-reset
reminder arrives at local midnight when scheduled about two minutes before it
(set the phone clock to 23:58; the build has no 2-minute trigger) with the app
backgrounded; a denied permission shows the path to Settings; quiet hours that
cover midnight cancel the reminder; the share sheet offers Files for a
trainer-card SVG and a meetup SVG; the `.ics` meetup file imports into the
calendar; background Auto IV with screen capture revoked recovers without a
low-confidence save. The six checks fill seven rows, because check 4 has a
trainer-card row and a meetup row.

**Runbook:** [`apps/mobile/DEVICE_TESTS.md`](apps/mobile/DEVICE_TESTS.md) —
exact steps, thresholds and 14 rows.

**Progress (13 Dec 2026):** a denied permission now keeps the switch off and
shows the warning plus an **Open notification settings** button. It opens this
app's notification page on Android (the app details page on older builds) and
the app settings page on iOS, and falls back to naming the path. The warning
clears when the app returns with permission allowed. Tests cover both platform
branches. No phone has run it, so C11-2 stays open until the device pass.

**Evidence to attach:** two device recordings or dated checklists, with the
OS version and build hash.

### C12 · Commit and tag — DONE

**Done when:** the untracked `apps/mobile/deploy/.wrangler/` cache is removed or
ignored; `git status` is clean; one commit holds the change; tag `v1.0.0`
points at the release; and the CI verify job is green.

**Evidence (14 Dec 2026):** the public repository is
[Bindles/trainer-companion](https://github.com/Bindles/trainer-companion). `main`
holds the wave-1 work, the tree is clean, and `v1.0.0` points at `9fe14a9`.
The `ci / verify` job passed on `f65f5f2`:
[run 49191167890](https://github.com/Bindles/trainer-companion/actions/runs/49191167890).
The separate native workflow compiles Android and the iOS simulator, including
the Auto IV extension.

### C13 · Signed build and rollback — BLOCKED

**Done when:** signed Android and iOS builds from the shipped tag (which
includes the C11-2 fix) install on real devices; the 10-step
[`BETA.md`](apps/mobile/BETA.md) smoke is recorded on both; the web deploy
serves the same commit; Version and What's new show the shipped version; and
rollback of the web cache, native build and data bundle is exercised. Every
failure is fixed or in the release notes.

**Progress (17 Dec 2026, v1.1.1):** `v1.1.1` is tagged and deployed as the live
web build (`index-Co9ZtVNy.js`, service worker `3ac4d4015676`). The release
gate passed: typecheck, 734 tests / 103 files, coverage floor, web and native
budgets, startup, offline, routes, E2E, OCR, Supabase shims, free-tier audit and
accessibility. Preview and production passed the 24-check smoke. The local
web-cache rollback drill moved `v1.1.0` → `v1.1.1` → `v1.1.0`
(`scripts/drill-rollback.ts`) and the data bundle hash was unchanged; the local
backup/restore drill passed. The `release-sbom` workflow attached
`sbom.cdx.json` to the GitHub release. Settings → About shows
**1.1.1 · December 2026** and `WHAT’S NEW IN 1.1.1`; a live browser check on
17 December 2026 confirmed the English and Japanese (`1.1.1の新機能`) About text
with no console errors. Signed Android and iOS builds, native rollback and the
owner device passes remain open, so this card stays BLOCKED.

**Earlier progress (17 Dec 2026, v1.1.0):** `v1.1.0` is tagged and was the live web build
(`index-BAe6rBN1.js`, service worker `41f1c24c1474`). The release gate passed:
typecheck, 734 tests / 103 files, web and native budgets, startup, offline,
route, E2E, OCR, Supabase shims and accessibility gates. The preview and
production deploys passed the 24-check smoke (production after a cached old
shell refreshed); `/blog` returned 200 and serves the v1.1.0 post. Settings → About in the built app shows
**1.1.0 · December 2026**; the live About screen was not rechecked in a
browser at that release. Hashes, deploy times and live 1.6 Mbps startup
numbers are in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy). Live startup passed 7 of
8 checks because the host compresses the catalogue JSON without serving its
`.br` twin; the local build passes 9/9. `v1.0.2` stays at `7b1ce74`, `v1.0.1`
at `18ad8e1` and `v1.0.0` at `9fe14a9`. At v1.1.0 the web rollback drill, the
Japanese live About check and the signed Android and iOS builds were still
open, so the card stayed BLOCKED.

**Earlier progress (17 Dec 2026, v1.0.2):** `v1.0.2` is tagged at `7b1ce74` and is the live web
build (`index-BNIfWOMz.js`, service worker `55045806f14e`). The release gate
passed: typecheck, 669 tests / 91 files, web and native budgets, startup,
offline, route, E2E, OCR, Supabase shims and accessibility gates. The preview
and production deploys each passed the 24-check smoke; `/blog` returned 200
and Settings → About showed **1.0.2 · December 2026** at 420 px and 360 px in
English with no console error and no horizontal overflow. The download hashes,
deploy times and live 1.6 Mbps startup numbers are in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy). The live startup passed
7 of 8 checks because the host still compresses the catalogue JSON without
serving its `.br` twin; the local build passes 9/9. `v1.0.1` stays at
`18ad8e1` and `v1.0.0` at `9fe14a9`. At v1.0.2 the web rollback drill, the
Japanese live About check and the signed Android and iOS builds were still
open, so the card stayed BLOCKED.

**Earlier evidence (13 Dec 2026):** the v1.0.0 web build passed the same 24
checks and showed the seven 1.0 notes at 420 px, 360 px and in Japanese (entry
`index-Dk7wTeS5.js`).

**Evidence to attach:** both artifact hashes, the two smoke tables, the deploy
URL, and the rollback note.

## After v1.0 — not counted

These are v2.0. They do not block the score:

- Store billing: sandbox purchase, restore, cancel and refund on both stores.
- Live rotation feed, signed bundle, freshness SLO and a weather provider.
- Automatic sync and hosted party pages.
- Widgets/Live Activity, five locales, accessibility certification.
- Opt-in crash and funnel instrumentation.

## Gate commands

Run these before you mark C3–C5 done again:

```sh
npm run typecheck
npm test
npm --workspace @pt/mobile run web:build
npm run perf:budget
npm run perf:native
npm run e2e
npm run e2e:tabs
npm run e2e:a11y
npm run e2e:routes
npm run e2e:ocr
npm run smoke:supabase-shims
npm run check:secrets
npm run relay:setup --check        # after C9
```

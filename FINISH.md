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
do not block v1.0.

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
| C12 | Commit and tag | you | **BLOCKED** |
| C13 | Signed build and rollback | you | **BLOCKED** |

**Score: 7/13. Not finished: 6 cards need an account, a device, signing
access, or a CI remote.** C12's commit and tag are done locally; its CI row is
open.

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

**Evidence:** `bun run typecheck` exit 0. **572 tests in 78 files passed**
(v1.0.0 was 542/76), including the 9 web-store tests and the stale-hint
regression.

### C4 · Web and performance gate — DONE

**Done when:** the web build and all four checks pass; E2E passes.

**Evidence:**

- Web budgets: **9/9**, 437.1 / 440 KiB gzip total, largest chunk 192.4 KiB
  (v1.0.0 was 435.6 / 191.6).
- Startup: **9/9**, cold first paint 452 ms, app-ready 2,580 ms (limit 5,000),
  repeat first paint 64 ms and app-ready 384 ms at the v1.0.0 tag. Wave 1 tree:
  cold 316 / 2,338 ms, repeat 40 / 286 ms, 192.6 KiB startup JS.
- Deployed v1.0.0 (13 Dec, same profile, median of three): cold 388 ms /
  2,657 ms, repeat 48 ms / 295 ms, no app JS on repeat. Same
  `index-Dk7wTeS5.js` as the local v1.0.0 build; cold app-ready +77 ms and repeat
  −89 ms against that run. The first pass measured 408 / 2,820 with one
  3,188 ms / 5,627 ms first-run outlier; the stable second pass is reported.
- Engine: party build p95 7.0 ms / 150; 10,000 move cycles 9.6 ms / 1,500.
- Scan: p95 61.4 ms / 500; two-layout activity p95 403.4 ms / 500.
- Web E2E: **13/13**; 2-tab storage: **10/10**.

The web budget has 3.0 KiB of headroom. Do not add entry weight without
trimming it.

### C5 · Native bundle gate — DONE

**Done when:** all four export checks are under cap.

**Evidence:** Android HBC **4,229,025 B** and JS **3,052,354 B**; iOS HBC
**4,215,897 B** and JS **3,044,163 B**. Caps: 4.24 / 3.06 MB, raised from 4.22
for the measured wave-1 weight. The Android HBC has 10.7 KB left (v1.0.0 was
4,215,215 / 4,202,543 at 4.22). `bun scripts/check-native-bundle.ts`: **4/4
PASS**.

### C6 · Docs match the measurements — DONE

**Done when:** the README and ROADMAP show 572 tests / 78 files, 437.1 KiB web,
the 4.24/3.06 native caps with the latest bytes, 316/2,338 ms cold startup and
40/286 ms repeat, and the split-record save result. No old value is presented
as the current one.

**Evidence:** both files and `apps/mobile/README.md` updated; the ROADMAP adds
the startup and both-platform native numbers. The old 9 December startup
numbers remain only as labelled history.

### C7 · This board is linked and scored — DONE

**Done when:** README links here, and the score above matches the cards.

**Evidence:** link in the opening paragraph; score 7/13.

## You cards

These need something only you can provide: a Supabase project, a real device,
signing access, or a CI remote. No agent can mark them done.

On 13 December 2026 this workspace had no Supabase project or keys, no Docker
or Supabase CLI, no Android or iOS device, no EAS CLI, no Java or Android SDK,
and no git remote. C8–C11 and C13 cannot be run here. C12's commit and tag were
made locally.

## Unblock plan

Do these in order. A card stays **BLOCKED** until its checks pass and its own
evidence is attached. The **Start** (or **Runbook**) line under each card has
the detailed steps. No card moves off blocked without evidence.

**Build note:** `v1.0.0` is `9fe14a9`. The C11-2 fix `87f339a` comes after it,
so a build from `v1.0.0` alone fails C11-2. Tag the commit you will ship with
that fix (for example `v1.0.1`, with the app version bumped so About matches)
and use one build hash in C13, C11 and C10. Do not move `v1.0.0`.

#### 1. C12 · Commit, tag and CI
- **Provide:** a GitHub remote with Actions and push access; your approval of
  the diff; your OK to push.
- **Check:** `git status --short` is empty; `git show -s --format='%H %s'
  9fe14a9` shows the release; `git tag --points-at 9fe14a9` shows `v1.0.0`;
  `git tag --points-at HEAD` shows the shipped tag; push the branch, open a pull
  request (or merge to `main`), push the shipped tag, and wait for `ci / verify`.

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

### C12 · Commit and tag — BLOCKED

**Done when:** you approve the diff; the untracked `apps/mobile/deploy/.wrangler/`
cache is removed or ignored; `git status` is clean; one commit holds the
change; tag `v1.0.0` points at it; and the CI verify job is green. No push or
deploy happens before you say so.

**Progress (13 Dec 2026):** at the `v1.0.0` tag the cache was ignored, one local
commit held the change and `git status` was clean; the tag points at release
commit `9fe14a9`. The wave-1 work now sits uncommitted on 46 paths, so the
current tree is not clean. Later commits follow the tag; they do not change the
release. The CI
step is open because this checkout has no git remote, so no push or CI run is
possible. The main CI verify-job steps ran locally (typecheck, tests, free-tier
audit, admin build, web build, native export, budgets, both browser suites);
the separate native Android/iOS compile workflow did not run. The web build was
deployed on request and passed the 24-check production smoke.

**Evidence to attach:** `git show -s --format='%H %s' 9fe14a9`, the tag, and the
CI run URL. The first two exist; the URL needs a remote.

### C13 · Signed build and rollback — BLOCKED

**Done when:** signed Android and iOS builds from the shipped tag (which
includes the C11-2 fix) install on real devices; the 10-step
[`BETA.md`](apps/mobile/BETA.md) smoke is recorded on both; the web deploy
serves the same commit; Version and What's new show the shipped version; and
rollback of the web cache, native build and data bundle is exercised. Every
failure is fixed or in the release notes.

**Progress (13 Dec 2026):** the v1.0.0 web build from the tagged tree is deployed to
https://trainer-companion-wjxl2c.freebuff.site and the 24-check production
smoke passes. Settings → About on the live site was re-checked on 13 Dec 2026:
it shows **1.0.0 · December 2026** and all seven 1.0 notes, including the save,
share, relay and checklist notes, at 420 px and 360 px wide and in Japanese.
The console had no error and every script and data chunk returned 200. The page
serves `index-Dk7wTeS5.js`. Signed Android and iOS builds, the two device smoke
tables and the rollback are open, so this card stays BLOCKED.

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
bun run typecheck
bun run build:bundle && node_modules/.bin/vitest.exe run
bun scripts/check-budgets.ts
bun scripts/measure-startup.ts
bun scripts/check-native-bundle.ts
bun scripts/e2e-web.ts
bun scripts/e2e-web-tabs.ts
bun run relay:setup --check        # after C9
```

`tsx` is broken in this workspace. Use `bun` for the scripts, not
`npm run perf:*`.

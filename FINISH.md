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

**Evidence:** `bun run typecheck` exit 0. **542 tests in 76 files passed** in
8.3 s, including the 9 web-store tests and the stale-hint regression.

### C4 · Web and performance gate — DONE

**Done when:** the web build and all four checks pass; E2E passes.

**Evidence:**

- Web budgets: **9/9**, 435.6 / 440 KiB gzip total, largest chunk 191.6 KiB.
- Startup: **9/9**, cold first paint 452 ms, app-ready 2,580 ms (limit 5,000),
  repeat first paint 64 ms and app-ready 384 ms.
- Engine: party build p95 7.0 ms / 150; 10,000 move cycles 9.6 ms / 1,500.
- Scan: p95 61.4 ms / 500; two-layout activity p95 403.4 ms / 500.
- Web E2E: **13/13**; 2-tab storage: **10/10**.

The web budget has 4.4 KiB of headroom. Do not add entry weight without
trimming it.

### C5 · Native bundle gate — DONE

**Done when:** all four export checks are under cap.

**Evidence:** Android HBC **4,215,215 B** and JS **3,045,211 B**; iOS HBC
**4,202,543 B** and JS **3,037,196 B**. Caps: 4.22 / 3.06 MB. The Android HBC
has 4.8 KB left. `bun scripts/check-native-bundle.ts`: **4/4 PASS**.

### C6 · Docs match the measurements — DONE

**Done when:** the README and ROADMAP show 542 tests / 76 files, 435.6 KiB web,
the 4.22/3.06 native caps with the latest bytes, 452/2,580 ms cold startup and
64/384 ms repeat, and the split-record save result. No old value is presented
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

**C8 and C9** can share one Supabase project, in either order. **C12** needs a
remote, your diff approval and your OK to push. **C13** needs signing access.
**C11** needs one phone per platform. **C10** needs the most time. Run each
card's gate and attach its evidence above; no card moves off BLOCKED early.

1. **C8** — Create a Supabase project and the Google, Apple and GitHub OAuth
   apps. Run migration `0001`, set the two `EXPO_PUBLIC_SUPABASE_*` values, then
   the card's nine checks and three sign-ins.
2. **C9** — Turn on Realtime in that project. Run `bun run relay:setup` on two
   phones on different networks, then the card's eight checks.
3. **C12** — Add a git remote. After you approve the diff and the push, push the
   commit and tag, then let CI verify.
4. **C13** — Provide signing access and a macOS host for iOS. Build from
   `v1.0.0`, run the 10-step smoke on both phones, and roll back the web cache,
   native build and data bundle.
5. **C11** — Use any native build from the tag on one Android and one iOS
   phone. Run the six checks on each.
6. **C10** — Run the 200-screen matrix on real Android and iOS phones.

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

**Progress (13 Dec 2026):** the cache is ignored; one local commit holds the
change and `git status` is clean; tag `v1.0.0` points at release commit `9fe14a9`.
Later commits follow the tag; they do not change the release. The CI
step is open because this checkout has no git remote, so no push or CI run is
possible. The main CI verify-job steps ran locally (typecheck, tests, free-tier
audit, admin build, web build, native export, budgets, both browser suites);
the separate native Android/iOS compile workflow did not run. The web build was
deployed on request and passed the 24-check production smoke.

**Evidence to attach:** `git show -s --format='%H %s' 9fe14a9`, the tag, and the
CI run URL. The first two exist; the URL needs a remote.

### C13 · Signed build and rollback — BLOCKED

**Done when:** signed Android and iOS builds from the `v1.0.0` commit install
on real devices; the 10-step [`BETA.md`](apps/mobile/BETA.md) smoke is recorded
on both; the web deploy serves the same commit; Version and What's new show it;
and rollback of the web cache, native build and data bundle is exercised. Every
failure is fixed or in the release notes.

**Progress (13 Dec 2026):** the web build from this tree is deployed to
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

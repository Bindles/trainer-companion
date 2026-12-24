# Release checklist — Trainer Companion

Status: **v1.1.1 released, 17 December 2026.** Use this for every web or native
release. It is deliberately strict: a release is not a build that happens to
pass; it is a recorded, reproducible artifact with a rollback and an SBOM.

Two environment notes:

- Run `npm ci` first on a fresh clone. CI uses the `npm` scripts; local Linux
  or Windows workspaces can also run TypeScript scripts with `bun`, but the
  public CI result is authoritative.
- The checkout is public. Do not deploy without the owner's explicit approval.

## 0. Scope and approval

- [ ] The release has an owner, a version and a one-line purpose.
- [ ] The diff is reviewed; no unrelated change rides along.
- [ ] `git status --short` is clean except files named in the release record.
- [ ] The owner approves the tag, the deploy and (if used) the store build.
- [ ] Blocking cards are known: C8–C11 and C13 in [`../FINISH.md`](../FINISH.md)
      are **BLOCKED** until a hosted project, devices or signing exists. C12 is
      done. A web release can ship while the five cards are open; a native store
      release cannot.

## 1. Version and notes

- [ ] `apps/mobile/app.json`: `expo.version`, `ios.buildNumber`,
      `android.versionCode`. Raise the build number/version code for every upload;
      never reuse them.
- [ ] `apps/mobile/src/version.ts`: `APP_VERSION` and `BUILD_LABEL`; `BUILD_NOTES`
      contains only work in this build.
- [ ] `apps/mobile/src/moderation.ts`: `REPORT_APP_VERSION` matches the app
      version (report text uses it).
- [ ] Root `package.json` and `apps/mobile/package.json` versions match.
- [ ] `apps/mobile/test/copy-guard.test.ts` passes: sync copy uses "not built
      and not sold" in EN and JA, the About heading uses `APP_VERSION`, and the
      release metadata matches it.
- [ ] `CHANGELOG.md` has the version, date and user-visible changes.
- [ ] `README.md` and `ROADMAP.md` measurements and the release state are true.
- [ ] `FINISH.md` evidence is updated; no card moves to DONE without its gate.

`v1.1.1` is the latest shipped tag (17 December 2026) with version 1.1.1,
About notes, changelog, GitHub release with `sbom.cdx.json`, and a live web
deploy; preview and production passed the 24-check smoke at that release.

**Post-release portfolio deploy (24 December 2026):** `main` adds the landing
page at `/`, the `/demo` entry, the `/shell/index.html` app-shell copy for the
service worker and SPA fallback, refreshed screenshots, the rewritten README
and updated docs. The app version stays 1.1.1 and tag `v1.1.1` stays at
`9b2f9c5`. Live build: entry `index-fS_8fVTr.js` (586,346 B), service worker
`d139a919e57b`, worker 54,938 B. Local gates: typecheck 0, 742 Vitest tests /
105 files, web budgets 9/9, E2E 13/13, routes 37/37 (including a fresh `/demo`
entry with no stored state), offline 8/8, a11y pass. Preview and production
passed the 26-check smoke and a 1440 / 390 / 320 px browser check. `v1.1.0` stays at
`d4d83c3`, `v1.0.2` at `7b1ce74`, `v1.0.1` at `18ad8e1` (with the C11-2 fix
`87f339a`) and `v1.0.0` at `9fe14a9`. Do not move older tags. A later release
needs its own bump and tag.

## 2. Gates

Run in this order. Stop on the first failure and fix the cause.

| Gate | Command | Pass |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Unit/integration | `npm test` | 0 failed |
| Free-tier audit | `bun scripts/free-tier-audit.ts` (CI: `npm run audit:free`) | 13/13 |
| Admin build | `npm --workspace @pt/admin run build` | exit 0, static output |
| Web build | `bun run site:build` (builds `dist` and `deploy/worker.js`) | exit 0 |
| Web budgets | `bun scripts/check-budgets.ts` | 9/9; total ≤ 448 KiB gzip |
| Startup | `bun scripts/measure-startup.ts` | 9/9; app-ready ≤ 5,000 ms |
| Native bundle | `bun scripts/check-native-bundle.ts` (CI: `npm run perf:native`) | 4/4; HBC ≤ 4.26 MB, JS ≤ 3.16 MB |
| Web E2E | `bun scripts/e2e-web.ts` | 13/13 |
| Two-tab storage | `bun scripts/e2e-web-tabs.ts` | 10/10 |
| Accessibility | `npm run e2e:a11y` (Pro/free and v1.1 states, including the Dex evolution tree) | 0 violations, or a recorded exception |
| Route reload | `npm run e2e:routes` (wave-1 gate) | every route loads and reloads |
| Browser OCR | `npm run e2e:ocr` | built OCR chunk and Scan screen import pass |
| Supabase shims | `npm run smoke:supabase-shims` | web ESM and native CJS auth + relay paths pass |
| Security | CodeQL, dependency audit/review, secret scan and security-workflow SBOM artifact | green |
| Release SBOM | `release-sbom` workflow on the published GitHub release | `sbom.cdx.json` attached to the release |
| Drills | `budget` scripts `drill-backup-restore.ts`, `drill-rollback.ts --previous <prev-dist>` | local restore and web cache swap pass (native with C13) |
| Production smoke | `npm run smoke:prod` (after deploy) | 26/26 |

If a browser is missing, install it once with
`npx playwright install chromium` (`npx playwright install --with-deps chromium`
on Linux). A skipped startup check is not a pass.

## 3. Build and artifact record

Record these in the release note or `FINISH.md`:

- [ ] Commit and tag: `git rev-parse HEAD`, `git tag --points-at HEAD`.
- [ ] `apps/mobile/dist/index.html` entry: `index-<hash>.js`.
- [ ] Service worker version and the 16-file precache list.
- [ ] Catalogue: `bundle.v1-<hash>.json` and `.br`; `meta.json` build time and
      `sampleRotation`.
- [ ] Worker hash: `apps/mobile/deploy/worker.js`.
- [ ] SBOM: `sbom.cdx.json` attached to the GitHub release by `release-sbom`.
- [ ] Android: HBC bytes and JS bytes.
- [ ] iOS: HBC bytes and JS bytes.
- [ ] SHA-256 of each artifact kept for rollback.
- [ ] The previous web artifact and hashes are kept, or the missing file is
      logged with a rebuild commit and a reason.

## 4. Deploy (web)

- [ ] Deploy `apps/mobile/dist` and `apps/mobile/deploy/worker.js` through the
      host's Sites flow. There is no deploy script in this repository; the
      publish is manual and needs owner approval.
- [ ] Keep the same origin. Do not change the service-worker scope or the
      redirect URLs as part of a routine release.
- [ ] Run `npm run smoke:prod` (expect 26/26) and `npm run smoke:prod:json` if a
      machine record is needed.
- [ ] Create or confirm the GitHub release for the tag; wait for the
      `release-sbom` workflow and confirm `sbom.cdx.json` is attached.
- [ ] Open the live site and check:
  - [ ] `/` shows the landing page; `/demo` opens the seeded demo with no
        onboarding dialog; `/today` and `/shell/` serve the app shell.
  - [ ] Settings → About shows the new version and the new What's new notes.
  - [ ] 420 px and 360 px, English and Japanese, no horizontal overflow.
  - [ ] No console errors; every script and data chunk returns 200.
  - [ ] `/sw.js` is the new build and precaches every build asset (16 files
        on 14 December 2026).
  - [ ] `/api/health` returns `ok: true, app: "trainer-companion"`.
  - [ ] Signed-out `/api/me` is 401; a foreign origin is 403.
  - [ ] A deep link (`/dex/25`, `/tools`, `/scan`) reloads.
- [ ] Record the deploy URL, time, hashes and smoke result.

## 5. Native build (when signing exists)

- [ ] `eas login`, `eas build --profile preview --platform android` and
      `--platform ios` from the shipped tag. See
      [`../apps/mobile/BETA.md`](../apps/mobile/BETA.md).
- [ ] Record the EAS build IDs, artifact hashes and the signing identity.
- [ ] Install on the device matrix; run the 10-step BETA smoke and the C11/C10
      runbooks with `device-tests/*.csv`.
- [ ] Verify the About version/build matches the tag; test notifications,
      sharing, Auto IV, import/export and offline start.
- [ ] Do not submit to a store until C10, C11 and C13 have evidence.

## 6. Rollback

### Web

- [ ] Redeploy the previous `dist` and `worker.js`.
- [ ] Run `npm run smoke:prod`; confirm the previous entry hash and SW version.
- [ ] Tell users to reload once; old service-worker caches drop on activate.
- [ ] Record the rollback time and reason.

### Native

- [ ] Reinstall the previous signed build on the test devices; later use EAS
      Update rollback to the previous update/runtime.
- [ ] Halt the staged store rollout if a bad build is live.
- [ ] Never reuse a version code/build number.

### Data bundle

- [ ] Rebuild with the previous `packages/data/out/bundle.v1.json` and
      `meta.json`; deploy the matching web/native build.
- [ ] Record the catalogue hash. Keep sample labels if the previous bundle is
      sample data.

### Database

- [ ] The `0001` migration is additive and idempotent. Do not drop the table or
      policies without a project backup and owner approval.

## 7. After release

- [ ] 24 h (due 18 December 2026 for v1.1.1): last four smoke runs, support
      channel, store vitals (if any), no new P0/P1; startup and error reports
      checked.
- [ ] 7 days (due 24 December 2026 for v1.1.1): smoke trend, SLO/error budget,
      dependency/security alerts, data freshness, backup/restore spot check.
- [ ] Update `FINISH.md` C13 / the release record with the 24 h and 7 d result.
- [ ] If a failure is found, follow [`INCIDENT_RESPONSE.md`](INCIDENT_RESPONSE.md)
      and roll back rather than "watching it".

## 8. Evidence record

Copy this block into `FINISH.md` or the release note:

```
Version:
Tag / commit:
Date:
Owner approval:
Web entry hash:
Catalogue hash / sampleRotation:
Worker hash:
SBOM asset:
Android HBC / JS:
iOS HBC / JS:
Gates: typecheck __; tests __/__; budgets __/9; startup __/9; native __/4;
       E2E __/13; tabs __/10; OCR __/3; shims __/2; a11y __; routes __; security __; smoke __/26
Deploy URL / time:
Rollback artifact kept:
24 h result:
7 d result:
Known limitations:
```

### v1.1.1 evidence record (17 December 2026)

- **Version / tag:** 1.1.1, annotated tag `v1.1.1` (`c175c4d`) points at
  release commit `9b2f9c5ffc31fd3e795c0b02084e32305ee7f900` on `main`.
- **Web entry:** `index-Co9ZtVNy.js` (573,723 B; SHA-256 `02b7e731…`).
- **Catalogue:** `bundle.v1-C3SjUUwF.json` (SHA-256 `e97a2e21…`; `.br`
  `0e8ee52e…`), `sampleRotation: true`, unchanged from v1.1.0.
- **Worker:** 54,308 B (SHA-256 `60edaf3c…`, unchanged).
- **Service worker:** `3ac4d4015676` (16 precache files; SHA-256 `cbfad940…`).
- **Native:** Android 4,246,775 B HBC / 3,143,237 B JS; iOS 4,234,047 B /
  3,135,038 B (caps 4.26 / 3.16 MB).
- **Gates:** typecheck 0; 734 tests / 103 files; coverage 74.62 / 63.55 /
  69.11 / 77.95; web 9/9 at 445.9 / 448 KiB; startup 9/9; native 4/4; E2E
  13/13; tabs 10/10; routes 37/37; offline 8/8; OCR 3/3; shims 2/2; free-tier
  13/13; a11y pass (2,444 44 px warnings, no WCAG AA failure); secret scan
  clean (242 files); local backup/restore and web rollback drills pass.
- **Release:** https://github.com/Bindles/trainer-companion/releases/tag/v1.1.1
  published 17 December 2026 at 23:02:07 UTC with `sbom.cdx.json` (733,940 B);
  release-SBOM run 50178976149, security run 50178877802, CodeQL run 50178877803
  and CI `verify` run 50178877927 passed; dependency-review rerun 49402387554
  passed. `main` requires `verify`. Two moderate Dependabot alerts for transitive
  `minimatch` via `@expo/fingerprint` remain open with Dependabot PRs.
- **Deploy:** preview 22:55:24 UTC and production 22:55:49 UTC on 17 December
  2026; both smoke 24/24. Live startup passed 7/8 (host gzip catalogue
  92.3–92.5 KiB); cold app-ready 2,622–2,681 ms, repeat 303–316 ms.
- **Known limitations:** signed native builds, C8–C11, C13 and the monitored
  email inbox are still open with the owner. Settings → About was checked in a
  live browser in English and Japanese on 17 December 2026 with no console
  errors.

## 9. Do not ship if

- a gate is skipped or a failure is explained away;
- a secret, service-role key or signing key is in the client or the diff;
- the version and About screen disagree;
- the rollback artifact is missing and no rebuild commit is recorded;
- the privacy/data map and store labels do not match the build;
- a device, hosted or signing card is claimed without its evidence.

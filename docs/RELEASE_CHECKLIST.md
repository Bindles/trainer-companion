# Release checklist — Trainer Companion

Status: **v1.1.0 released, 17 December 2026.** Use this for every web or native
release. It is deliberately strict: a release is not a build that happens to
pass; it is a recorded, reproducible artifact with a rollback.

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
- [ ] `CHANGELOG.md` has the version, date and user-visible changes.
- [ ] `README.md` and `ROADMAP.md` measurements and the release state are true.
- [ ] `FINISH.md` evidence is updated; no card moves to DONE without its gate.

`v1.1.0` is at `d4d83c3` and is the latest shipped tag (17 December 2026) with
version 1.1.0, About notes and changelog; preview and production passed the 24-check smoke and
`/blog` serves the v1.1.0 post. `v1.0.2` stays at `7b1ce74`, `v1.0.1` at
`18ad8e1` (with the C11-2 fix `87f339a`) and `v1.0.0` at `9fe14a9`. Do not move
older tags. A later release needs its own bump and tag.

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
| Security | CodeQL, dependency audit/review, secret scan and SBOM workflows | green |
| Production smoke | `npm run smoke:prod` (after deploy) | 24/24 |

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
- [ ] Run `npm run smoke:prod` (expect 24/24) and `npm run smoke:prod:json` if a
      machine record is needed.
- [ ] Open the live site and check:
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

- [ ] 24 h: last four smoke runs, support inbox, store vitals (if any), no new
      P0/P1; startup and error reports checked.
- [ ] 7 days: smoke trend, SLO/error budget, dependency/security alerts, data
      freshness, backup/restore spot check.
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
Android HBC / JS:
iOS HBC / JS:
Gates: typecheck __; tests __/__; budgets __/9; startup __/9; native __/4;
       E2E __/13; tabs __/10; OCR __/3; shims __/2; a11y __; routes __; security __; smoke __/24
Deploy URL / time:
Rollback artifact kept:
24 h result:
7 d result:
Known limitations:
```

## 9. Do not ship if

- a gate is skipped or a failure is explained away;
- a secret, service-role key or signing key is in the client or the diff;
- the version and About screen disagree;
- the rollback artifact is missing and no rebuild commit is recorded;
- the privacy/data map and store labels do not match the build;
- a device, hosted or signing card is claimed without its evidence.

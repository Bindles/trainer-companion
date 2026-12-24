# Status — Trainer Companion

Status note, 17 December 2026. This repository page is the project's status
channel. It is updated with each release and at the start of an incident. There
is no pager, SMS list or email status list; a solo maintainer runs this on a best
effort basis. See [`INCIDENT_RESPONSE.md`](INCIDENT_RESPONSE.md) for severities.

## Current release

- **Version:** `1.1.1` (annotated tag `v1.1.1` → `9b2f9c5`, 17 December 2026)
- **GitHub release:** https://github.com/Bindles/trainer-companion/releases/tag/v1.1.1
  with `sbom.cdx.json` attached
- **Post-release fix:** main commit `7772257` makes the Today freshness test
  independent of the ingest timestamp; `data-refresh` dispatch run 50182061010
  passed and uploaded the artifact; CI `verify` run 50182055011 passed on
  `7772257`. The v1.1.1 tag stays at `9b2f9c5`.
- **Post-release copy polish:** main commit `e3ce280` aligns Account and Move
  sync copy with "not built and not sold", derives the About heading from
  `APP_VERSION` and adds a copy guard test. The live build is unchanged.
- **Live browser check (17 December 2026):** Settings → About shows
  `1.1.1 · December 2026`, English `WHAT’S NEW IN 1.1.1` and Japanese
  `1.1.1の新機能`; the console has no errors.
- **Live app:** https://trainer-companion-wjxl2c.freebuff.site
- **Web entry:** `index-Co9ZtVNy.js`
- **Service worker:** `3ac4d4015676`
- **Release notes:** [`CHANGELOG.md`](../CHANGELOG.md)

## Service state

| Service | State | Notes |
|---|---|---|
| Web app (static build + Worker) | **Operational** | Served from Freebuff Sites. `/api/health` answers JSON. |
| Local app features (Box, Dex, Raids, Battle, chat, Meetups, Field Kit) | **Operational** | Work offline with the bundled catalogue. No account needed. |
| Optional account and manual cloud backup | **Not configured here** | Needs a Supabase project (FINISH C8). Local loop is unaffected. |
| Optional cross-device relay | **Not configured here** | Needs a Supabase project (FINISH C9). Chat works local-only until then. |
| Scheduled production smoke | **Operational** | GitHub Actions every 6 hours. Schedule history is in the Actions tab. |
| Data refresh workflow | **Operational (artifact only)** | Dispatch run 50182061010 passed on 17 Dec 2026 (commit 7772257) and uploaded `catalogue-bundle`; never deploys. The shipped rotation is labelled sample data. |
| Signed native builds and stores | **Not available** | Needs signing access and devices (FINISH C13). |

## Known limits to expect

- The live host serves the catalogue JSON compressed with gzip (about 92–93 KiB)
  instead of its 67,002-byte `.br` twin. Live startup checks pass 7 of 8; the
  local build passes 9/9.
- The rotation, bosses, events and cups are sample data. Stale data pauses live
  claims and the app says so.
- Pro billing is not connected. Pro can be unlocked locally for evaluation at no
  charge, and the Pro screen lists only five working features.
- No remote crash reporter or funnel dashboard. Support is best effort through
  GitHub Issues; the `support@trainercompanion.app` inbox is not confirmed as
  monitored.
- Native OCR, notifications, sharing and signing are not verified on a physical
  device here.
- Two moderate Dependabot alerts are open for transitive `minimatch` 10.2.6 via
  `@expo/fingerprint` (GHSA-c859-jr93-m5j4, GHSA-g3hv-75wg-m249; patched in
  11.0.8). Dependabot PRs are open; the high/critical production audit and
  dependency review pass.

## How to check

1. Open https://trainer-companion-wjxl2c.freebuff.site/api/health and confirm
   `{"ok":true,"app":"trainer-companion","auth":"freebuff"}`.
2. Open https://trainer-companion-wjxl2c.freebuff.site/sw.js and confirm the
   cache version `3ac4d4015676`.
3. Run `npm run smoke:prod` for the 24-check production smoke (or read the
   latest `production smoke` run in GitHub Actions).
4. Open **More → Settings → About** and confirm `1.1.1 · December 2026` and the
   1.1.1 notes in English or Japanese.
5. Read [`OPERATIONS.md`](OPERATIONS.md) for deploy, rollback and drill records.

## Incident updates

During a P0/P1 incident this page gets a dated update: what happened, what is
affected, what users should do, and when the next update comes. Do not put
personal data in a public status note. That note will be headed with the date
and severity, and will link the release or commit that closed it.

## Reporting a problem

- Bugs and questions: https://github.com/Bindles/trainer-companion/issues
- Support runbook and FAQ: [`../SUPPORT.md`](../SUPPORT.md)
- Security or privacy vulnerability: private advisory per
  [`../SECURITY.md`](../SECURITY.md). Never open a public issue with exploit
  details or personal data.

# Security policy

Trainer Companion is an offline-first fan tool with one optional backend
(Supabase) and one optional public relay. This policy covers the client, the web
Worker, the Supabase migration and the relay setup.

## Supported versions

| Version | Supported |
|---|---|
| 1.x (latest shipped tag) | Yes |
| Older tags, unshipped commits, branches | No |

The latest shipped release is `v1.1.1` (17 December 2026), which includes the
C11-2 fix from `v1.0.1`, the v1.0.2 Pro features and the v1.1 parity pass.
Fixes land on the latest 1.x line.

## Report a vulnerability

Use GitHub private reporting: **Security → Report a vulnerability** on the
repository. This opens a private security advisory visible only to you and the
maintainer.

- Do **not** open a public issue, discussion or pull request with exploit
  details.
- If private reporting is unavailable, contact the maintainer through their
  GitHub profile and ask for a private channel before sharing details.
- Include the version or build hash, platform, the affected screen or file, the
  steps to reproduce, the impact, and whether any data left the device.
- Redact access tokens, relay keys, trainer codes and personal data from logs
  and screenshots.

Test only against your own device, your own browser profile, or a Supabase
project you own. Do not access another user's rows, disrupt a hosted service, or
run a denial-of-service test.

There is **no bug bounty**. Reports are handled on a best-effort basis by a solo
maintainer; there is no guaranteed response time. Confirmed issues are fixed on
the latest 1.x line and recorded in `CHANGELOG.md` when disclosure is safe.

## In scope

- The Expo / React Native client and the Vite web harness.
- Local storage, export/import, move files and recovery files.
- Deep links, share codes and the web Worker auth routes.
- `infra/supabase/migrations/0001_trainer_backups.sql` and its row-level
  security policies.
- Relay endpoint validation and the client's relay key handling.

## Out of scope

- Pokémon GO, Niantic, Nintendo or The Pokémon Company services. The app never
  connects to a game server.
- The Supabase platform, GitHub, Freebuff Sites and other providers.
- Physical access to an unlocked device, social engineering, or spam.
- Denial of service, traffic flooding and automated scanning of a hosted
  deployment.

## The relay is public

The optional cross-device relay is one project-wide Supabase Realtime broadcast
channel. Anyone with the project URL and publishable key can read live frames.
It has no end-to-end encryption, no moderation archive and no server-side block
list. The app warns about this on Chat, Meetups and Team Up.

Do not post private information, a home address, a trainer code you do not want
to share, or anything you would not put in a public room. Report and block hide
rows on one device only; they cannot remove a room code from the relay or stop
another person reading it.

## Secrets

The client may contain the Supabase URL and the **publishable** (or legacy
**anon**) key. It must never contain a service-role key, an `sb_secret_` key, a
private key or a provider client secret. The relay setup refuses secret keys
before saving them. If you find a secret in a web or native bundle, report it
immediately and rotate the key.

## Hardening in the repository

- Row-level security tests and an opt-in local Supabase suite
  (`npm run test:supabase`).
- CI typecheck, the full offline suite, the free-tier audit, budgets, browser
  E2E and native bundle checks.
- Wave 1 of `PLAN-100.md` adds `npm audit`, CodeQL, dependency review,
  Dependabot, dependency review, a client-bundle secret scan, a security-workflow
  SBOM artifact and a CycloneDX SBOM attached to each published release.
- No account is required for the core loop; the relay is opt-in and local-only
  stays the default when no endpoint is configured.

This document is reviewed with the threat model in
[`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md). It is not a legal contract or a
warranty.

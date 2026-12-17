# Threat model

Status: 17 December 2026. Scope: the current tree (the `v1.1.1` release:
the Roadmap 1.0 parity pass, evolution data and previews, purification preview,
raid flares, local-first raid groups, DM rooms, catch cards/feed, favourite
marks, five real Pro rows and the v1.0.2 Pro features), the static web
deployment and Worker, the Supabase backup migration and the optional Realtime
relay. This is a working model, not a certification or a legal opinion.

## Assets

| Asset | Where it lives | Why it matters |
|---|---|---|
| Box, scans, IVs, nicknames | Device (SQLite on native, IndexedDB/localStorage on web) | Personal collection and play history |
| Chat rooms, raid/trade cards, Team Up listings | Device; live frames on the relay | Can contain trainer codes, plans and location hints |
| Trainer circle, meetup plans, RSVPs | Device only | Other people's codes and private plans |
| Auth session (access/refresh token) | OS keychain via SecureStore on native; origin localStorage on web | Account takeover if stolen |
| Supabase URL + publishable key | Build env or device settings | Public by design; not a secret |
| Relay endpoint + key | Device settings; excluded from export/backup | Public by design; wrong key breaks the relay |
| Cloud backup payload | Supabase row `trainer_backups` | Box, parties and portable settings, base64(gzip) |
| OCR images and failure crops | Device only | May contain trainer names or screen content |
| Usage counts | Device only, opt-in | Install id and four counters |
| Recent Quick Find queries | Device only, up to five | Search history; reveals interest, never exported or backed up |
| Browser recovery snapshot | Per-tab localStorage after a failed IndexedDB save | Full local snapshot, including collection and chat |

## Trust boundaries

1. **Device** — trusted for the local session, untrusted input from imports,
   deep links, chat text and pasted relay values. `/chat/:code` puts a room code
   in the URL, browser history and any shared link; the room is still public by
   design. A failed IndexedDB save can leave a full snapshot in per-tab
   localStorage until the next successful save or Delete everything.
2. **Static host and Worker** — serves the SPA, `/api/health`, `/api/me` and the
   Freebuff auth routes. A host compromise is outside the app's control.
3. **Supabase Auth / PostgREST / Realtime** — external. RLS and JWT validation
   are the boundary. The client holds only a publishable/anon key.
4. **Public relay** — untrusted readers. It is one project-wide broadcast
   channel with no archive and no end-to-end encryption.
5. **OCR images** — read on the device. Web uses local Tesseract files; native
   uses Vision/ML Kit. Images are not uploaded by the app.
6. **Build and dependency pipeline** — npm, GitHub Actions, Expo/EAS. A
   compromised dependency or action can reach the client bundle.

## Threats and mitigations

| Threat | Path | Mitigation | Residual risk |
|---|---|---|---|
| XSS in chat, imports or share text | User text rendered as HTML | React escapes text; no `dangerouslySetInnerHTML`, `eval` or `new Function` in app code | A future dependency or a DOM sink could reintroduce it; no CSP was found in the Worker |
| Auth token theft | XSS, host compromise, shared browser | SecureStore chunked on native; origin localStorage on web; tokens never logged; sign-out clears | Web token is readable by same-origin script; a compromised host can steal it |
| RLS bypass | Modified client calls PostgREST | `user_id` defaults from `auth.uid()`; select/insert/delete policies; no update grant; anon has no privileges; five-row trigger | Hosted project and provider behavior are not verified here (C8 blocked) |
| Relay eavesdropping | Anyone with URL + public key reads live frames | Public warning on Chat, Meetups and Team Up; no private data in the default copy; no archive | No E2E encryption; a room code is the only join control |
| Malicious import or move file | Pasted JSON, file share | Format check, 32 MiB cap on both the move and import paths, array/shape checks, settings sanitizers, recovery-file refusal | A very large file is rejected before JSON.parse; there is no signature, so a crafted but valid file still needs the normal review |
| Deep-link hijack | Another app claims `trainercompanion://` | Share codes are validated; no secret in a link; OAuth uses PKCE and an explicit callback | A malicious app can receive a callback; native deep links are not device-verified |
| Supply-chain compromise | npm package, GitHub Action, Expo plugin | Lockfile, `npm ci`, audit, CodeQL, dependency review, Dependabot, SBOM | A new malicious release can pass before advisory data exists |
| Secret in a client bundle | Build env or device setting | Only publishable/anon keys allowed; relay setup refuses `sb_secret_`/service_role; CI bundle scan | A mistaken build value can still ship; rotate immediately |
| Backup payload exposure | Supabase row or provider logs | RLS, immutable rows, no anon grant, five-row cap, client never sends a user id | Payload is not end-to-end encrypted; Supabase and its encryption at rest are trusted |
| OCR image leak | Screenshot or Auto IV frame | Read on device; no upload path in the scanner | A user can share a screenshot that contains a trainer name |
| Local data loss | Storage failure, uninstall, device loss | Dirty fallback, recovery file, JSON/CSV export, move file, optional cloud backup | No automatic sync; deleted data without an export is gone |
| Report/block bypass | Blocked sender uses another device | Blocks are local; report text is copied by the user | The relay has no moderation or server-side block |
| Denial of service / spam | Public relay or hosted form | Client-side local quotas only; no server-side rate limit in this repo | A determined user can ignore client limits; C9 is open |

## Out of scope

- Game-server attacks, game automation, spoofing and account bans.
- Physical access to an unlocked device and malware with device-level control.
- Compromise of Niantic, Nintendo, Supabase, GitHub, Freebuff or a store.
- Traffic flooding against a hosted deployment.

## Review

- Reviewed: 13 December 2026, against `v1.0.0` plus the committed C11-2 fix.
- Updated: 17 December 2026, against `v1.1.1`. The local stores (flares,
  groups, catch feed, favourite marks) add no network path; DM rooms reuse the
  ordinary chat relay, so the public-relay disclosure applies to them. v1.1.1
  removes later-phase Pro promises and fixes a retry loading race; it adds no
  network path. Dependency graph, alerts and release SBOM strengthen the supply
  chain; the hosted RLS and relay boundaries remain unverified until C8/C9.
- Re-review before the next public store listing, and after any change to auth,
  relay, backup payload or a new data egress.
- The hosted RLS and relay checks in `FINISH.md` C8/C9 are still blocked. Until
  they pass, this model treats the hosted boundary as unverified.
- Legal review of the privacy policy and terms is required before a public store
  release.

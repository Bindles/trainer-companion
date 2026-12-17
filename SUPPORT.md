# Support

Trainer Companion is maintained by one person. Support is best effort and has no
response-time guarantee. The core loop works signed out and offline; most
problems can be fixed on the device.

## First checks

1. Open **More → About** and note the version and build. On the live web build
   the About screen shows the deployed version.
2. Read the known limits in [`README.md`](README.md) and
   [`FINISH.md`](FINISH.md). A native OCR, notification or share check that was
   never run on a device is marked unverified, not fixed.
3. Reload the page or restart the app. A storage error screen has its own
   **Retry** and **Export recovery file** buttons.

## Safe diagnostics

Use **More → Data and storage → Export support file** before you send a report.
It writes `trainer-companion-support-YYYY-MM-DD.json` with the app version and
build label, platform, language, catalogue version and counts, local data
counts, OCR profile and failure counts, settings flags and, if usage counts
exist on the device, the four counters and whether counting is on.

It has no box contents, species, IVs, nicknames, notes, trainer name or code,
friend list, chat text or room codes, account id, install id, relay URL or
token. It stays on your device until you attach it to a GitHub issue or send
it to support@trainercompanion.app.

## Recover or move data

- **Export a copy:** **More → Data and storage → Export JSON** (full backup) or
  **Export CSV** (collection table). Keep the file; it never uploads.
- **Move to a new phone:** **Move to a new phone** writes the normal JSON export
  on the old phone. On the new phone, open the same screen, choose the file and
  check the summary (Box, parties, scans, chat) before the one confirmed
  replace.
- **Recovery file:** if the app shows **Local storage needs attention**, use
  **Export recovery file** before closing the tab. A diagnostics-only recovery
  file is not importable over your collection; a file that contains a snapshot
  can be imported from **Data and storage** after storage works again.
- **Cloud backup:** if you signed in, **Account & sync → Back up now** stores one
  manual snapshot. **Restore** replaces the box, parties and portable settings
  after confirmation. It does not restore scans, chat, the raid circle, meetup
  plans, raid flares, raid groups, catch posts, box history, alert rules or Pro
  status.
- **Delete everything:** **More → Settings → Delete everything** clears the
  local repository, relay endpoint, OCR failures, usage counts, blocks and
  reports, then resets settings and keeps only the chosen language. This cannot
  be undone. Export first. It does not delete cloud backups or your sign-in
  identity; use **Delete all backups** and the account deletion path for those.

## Report a bug

Open a GitHub issue with:

- version and build hash, platform (web, Android, iOS) and OS version;
- the screen or path, and the steps that led there;
- what you expected and what happened;
- a screenshot or short recording for a visual problem;
- console or native logs with tokens, keys, trainer codes and personal data
  removed;
- for a data problem, an export or recovery file only if you are comfortable
  sharing it. Remove personal data first.

Do not include a Supabase secret key, an access token or another person's
trainer code.

## Security and privacy

- A vulnerability goes to [`SECURITY.md`](SECURITY.md), never a public issue.
- What stays on the device, what can leave it and how to delete it is in
  [`PRIVACY.md`](PRIVACY.md) and [`docs/DATA_MAP.md`](docs/DATA_MAP.md).
- The optional relay is a public broadcast channel. Anyone with the project URL
  and public key can read live rooms. Do not post private information.

## What support cannot do

- Recover data that was deleted and never exported.
- Remove a room code from a public relay or stop another person reading it.
- Change a hosted Supabase project's rows without the account owner.
- Provide a signed native build, a store refund or a game-account fix. This is an
  unofficial fan tool and never touches the game server.

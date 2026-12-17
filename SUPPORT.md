# Support

Trainer Companion is maintained by one person. Support is best effort and has no
response-time guarantee. The core loop works signed out and offline; most
problems can be fixed on the device. The public support URL is
[GitHub Issues](https://github.com/Bindles/trainer-companion/issues).

Service state is recorded in [`docs/STATUS.md`](docs/STATUS.md).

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

## FAQ

**Do I need an account?** No. Scanning, Box, Dex, Raids, Battle, Field Kit,
Meetups, local chat and export work signed out. An account is optional for a
trainer identity and manual cloud backup.

**Does scanning upload my screenshots?** No. OCR runs on the device. The photo,
bar crops and scan history stay in local storage unless you export them.

**Why does Today say "sample" or "paused"?** The bundled rotation, bosses,
events and cups are sample data, not a live game feed. When the bundle is older
than six hours the app pauses live countdowns and "you can beat it" claims. The
cached rotation stays visible with the label.

**What does Pro include?** Five working local features: box history and undo,
power-up optimiser, party share pages, custom alert rules and cup team builder.
There are no later-phase promises on the Pro screen. Billing is not connected in
this build; the Pro buttons unlock it locally for evaluation at no charge.
Automatic multi-device sync is not built and not sold.

**Why does Retry take a moment or keep the loading screen up?** That is
expected. Retry keeps the loading screen up until the saved data finishes
loading, so an early screen cannot hide an incomplete recovery. If storage is
still unreadable, use **Export recovery file** before closing the tab.

**Where is my data, and how do I delete it?** Box, parties, scans, settings,
chat and plans stay in local storage on the device (or browser profile). Export a
backup first, then use **Delete everything**. See [`PRIVACY.md`](PRIVACY.md) and
[`docs/DATA_MAP.md`](docs/DATA_MAP.md).

**Can anyone read a room I join?** With a relay configured, the relay is a
public project channel, not end-to-end encrypted. Do not post private
information. **Use local only** keeps chat on the device.

**Where do I report a security problem?** Use the private advisory path in
[`SECURITY.md`](SECURITY.md), not a public issue.

**Is `support@trainercompanion.app` monitored?** That inbox is shown in the app,
but it is not confirmed as monitored in this workspace. Use GitHub Issues for the
fastest public path; do not include secrets, trainer codes or box exports there.

## Report a bug

Open a [GitHub issue](https://github.com/Bindles/trainer-companion/issues) with:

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
- Current service state is in [`docs/STATUS.md`](docs/STATUS.md).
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

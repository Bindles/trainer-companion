# Changelog

Release notes for Trainer Companion. A card counts as done only when its gate
passes; the live score is in [`FINISH.md`](FINISH.md).

## Unreleased

- A denied notification permission keeps the warning and adds an **Open
  notification settings** button on Android and iOS.

## v1.0.0 — 13 December 2026

The first release candidate. It is committed and tagged `v1.0.0` in this
workspace. The web build is deployed at
[https://trainer-companion-wjxl2c.freebuff.site](https://trainer-companion-wjxl2c.freebuff.site).
The commit is not pushed, because this checkout has no git remote. A short
release post is in [`blog/v1.0.0.md`](blog/v1.0.0.md).

### A save is faster and safer

- The web store now writes records instead of one whole snapshot: box, parties,
  scans, settings, entitlement, the seed flag, each chat message, the message
  order and the rooms.
- A save writes only the records that changed, plus the revision, in one
  transaction. An edit to one Pokémon no longer clones the box, the scans or
  the chat history.
- A chat send updates the screen first and writes its message, the order and
  the rooms without cloning the other collections.
- Old single-record `current` snapshots migrate on load. No schema version
  bump and no data loss.
- A stale tab still cannot overwrite a newer revision. A newer dirty fallback
  still wins. A message removed at the 1,200 cap leaves no record or order
  entry. A missing message record is refused as incomplete instead of being
  rendered.

Measured on the 2,000-Pokémon / 1,200-message web benchmark:
chat save p95 **9.9 → 2.0 ms** (about **4.9×** faster); synchronous clone
**5.6 → 0.2 ms**; heap peak around 20 saves **+1.51 → +0.74 MiB** (about half).
At 4× CPU the chat action p95 fell from 55.9 to 9.4 ms.

### Social and field tools

- Trainer Network: a local raid circle, a shareable trainer card and a 12-digit
  friend code, with search, team filters, favourites and edit/remove.
- Meetups: a local plan board with strict date/time checks, RSVP, a 30-minute
  reminder, an invite and a chat room with an RSVP poll.
- Team Up board: opt-in publishing of an open lobby, with join by room code,
  expiry, republish on full/started/done and withdrawal.
- Chat, Meetups and Team Up can use one shared community relay, a
  bring-your-own Supabase Realtime project, or stay local only. The relay is a
  public broadcast channel, not a private archive, and the app says so.
- Field Kit: Catch Check, Hunt Board, Event Checklists, Trade Shelf and Search
  Builder. Event checklists tick themselves from the box and from the Hunt
  Board.
- Move to a new phone: a signed-out JSON export and import with a summary and
  one confirmed replace.
- Share cards and calendar files: a trainer card, a meetup card and an `.ics`
  meetup file are generated on the device and opened in the OS share sheet.
- Report and block in Chat and the Team Up board, with a local receipt and no
  moderation server.
- A real daily-reset reminder on native, quiet hours, per-meetup and per-event
  reminders. No fake rotation or egg switches.
- Opt-in local usage counts that are off by default, with a card that shows,
  exports and clears them.
- Delete everything also clears the relay endpoint, OCR failure crops, usage
  counts, the block list and report receipts.

### Optional account and backup

- Google, Apple and GitHub sign-in through Supabase; the client is lazy and
  never part of the startup entry.
- One manual cloud backup of the box, parties and portable settings, protected
  by row-level security and capped at five snapshots per account.
- Restore leaves scans, chat, the raid circle, meetup plans, Pro status and the
  OCR failure queue on the device.
- Account lifecycle: export first, delete backups, sign out everywhere,
  request identity deletion, then erase the device.
- Without Supabase values the account screen opens the local dashboard and the
  app says cloud backup is unavailable.

### Release evidence

- Typecheck exits 0.
- **542 tests in 76 files** pass.
- Web budgets **9/9**: 435.6 / 440 KiB gzip, largest chunk 191.6 KiB.
- Startup **9/9**: cold first paint 452 ms, app-ready 2,580 ms; repeat 64 ms /
  384 ms; startup JS 191.8 KiB.
- Native bundle **4/4**: Android 4,215,215 B HBC / 3,045,211 B JS; iOS
  4,202,543 B / 3,037,196 B; caps 4.22 / 3.06 MB.
- Web E2E **13/13**; two-tab storage **10/10**.
- Production smoke **24/24** after the web deploy, including `/move` and
  `/relay`.
- Engine party p95 7.0 ms / 150 ms; scan p95 61.4 ms / 500 ms.

### Known limits

These are not fixed in this release and are tracked as blocked cards in
`FINISH.md`:

- No hosted Supabase project exists here, so the nine backup checks and the
  Google/Apple/GitHub round trips have not run.
- No two devices on different networks have used the hosted relay.
- Native OCR and Auto IV have not been compiled or run on a device. The
  200-screen accuracy gate (100 per platform, 50 EN + 50 JA) is open.
- The native reminder, permission, quiet-hours, share-sheet, `.ics` and Auto IV
  recovery checks have not run on Android or iOS hardware.
- No EAS project or signed Android/iOS build exists. The 10-step beta smoke and
  rollback are not recorded.
- No git remote exists in this workspace, so the CI verify job has not run.
  Every main CI verify-job step was run locally instead. The separate native
  Android/iOS compile workflow did not run.

# Privacy — Trainer Companion

> **Draft for legal review.** This describes the current tree honestly: the
> v1.1.1 release (code version 1.1.1), which is also the live web build since
> 17 December 2026. It is not legal
> advice and it is not a published privacy policy yet. A qualified
> lawyer must review it, the operator's Supabase and hosting terms, and the
> store privacy labels before release. Effective date, controller name and
> contact address are placeholders until the owner supplies them.

Trainer Companion is an unofficial fan-made companion app. It is not affiliated
with, endorsed by, or sponsored by Nintendo, The Pokémon Company, or Niantic.

## The short version

- The core app works signed out and offline. Your box, scans, chat, trainer
  circle, box history, alert rules, meetups, raid flares, raid groups, catch
  feed, favourite marks, hunts and settings stay on your device by default.
- Nothing is uploaded unless you choose it: a manual cloud backup, an optional
  relay, or a sign-in.
- Screenshots are read on the device. This build has **no analytics endpoint, no
  ad SDK, no crash reporter and no sale of data**.
- **Delete everything** removes the active local data, but it does not delete
  your account, your cloud backups or the other people's copies of messages you
  sent. Those have separate controls.

## What stays on your device

| Data | Why it is there |
|---|---|
| Box, saved parties, scans | The collection and history you create |
| Box history (Pro) | Last 100 edits, power-ups, renames and transfers, with before/after snapshots of Pokémon (including transferred ones, up to 5,000 snapshots in total), so the newest change can be undone |
| Alert rules (Pro) | Boss and weather-boost rule targets and timestamps; checked locally on Today, with no background notifications |
| Chat rooms, messages, cards and reactions | Local-first chat; the local store is authoritative |
| Trainer circle (names, codes, notes) | Your private raid circle |
| Meetup plans and RSVPs | Local plans and reminders |
| Raid flare | One active 15-minute flare on the selected boss, with its room code and lit time; it reaches other devices only when a relay is configured |
| Raid groups | Group name, home base, optional note, up to 20 circle members and a linked room code; excluded from cloud backups |
| Catch feed | Up to 30 Box snapshots (species, CP, IVs, moves, trainer name) for the local feed; excluded from cloud backups; a share card leaves only when you send it |
| Favourite colour marks | One of five colours per Box Pokémon id; travels with a manual cloud backup |
| Hunts and event-checklist ticks | Local wishlists and progress |
| Settings and your trainer profile | The app needs them to work the way you configured it |
| Pro/entitlement state | Local UI state; store billing is not implemented |
| Quick Find recent searches (5) | A local convenience list; never backed up |
| OCR failure crops (only if you turn it on, 20 max) | Local calibration data; no upload |
| Usage counts (only if you turn it on) | A random install id, two timestamps and four counters; no network |
| Blocked trainers and report receipts | Local safety records; a report is copied by you, not sent |
| Relay URL and public key, free-limit counters | Device-local configuration |
| Cached OCR screen profiles, share-cache files | Device tuning and files you chose to share |

The native app stores the main collection in SQLite (`user.db`). The web build
uses IndexedDB and can keep a failed-write fallback in `localStorage`. See
[`docs/DATA_MAP.md`](docs/DATA_MAP.md) for every store and limit.

## What can leave your device

### 1. Manual cloud backup (optional)

If you sign in and tap **Back up now**, the app sends one snapshot to the
Supabase project configured for the build (or one you configure). The snapshot
contains:

- your box and saved parties;
- your portable settings, including your own trainer profile (name, handle,
  trainer code, team, level, bio, favourite type), chat and PvP preferences,
  notification/quiet-hour settings, favourite colour marks, and your Pro-trial
  timestamp.

It does **not** contain scans, chat, your trainer circle, meetup plans, raid
flares, raid groups, catch posts, hunts, event-checklist ticks, box history,
alert rules, OCR failure crops, usage counts, entitlement or screenshot
thumbnails. The payload is compressed and
base64-encoded; the database stores at most five snapshots per account.
Row-level security limits each row to the signed-in account. The service-role
key is never in the app.

If you use your own Supabase project, you are the operator of that project and
its retention and region are your choice. If the build ships a shared community
project, the app publisher operates it.

### 2. Optional account identity

Signing in with Google, Apple, GitHub or the host's Freebuff session sends your
provider identity to the relevant service: account id, email address, display
name, avatar URL and provider. Supabase or the host stores that identity. The
app keeps the session token in the OS keychain on native and in origin-scoped
`localStorage` on web. The app may copy your display name and handle into a
still-default local trainer profile; it does not put your email into the local
collection or a cloud backup.

The hosted web preview can use the host's Freebuff session. Its HttpOnly cookie
is set by the host and is not readable by the app. The app fetches the profile
to show the account screen. Signing out posts to the host's sign-out route.

### 3. Optional cross-device relay

If you configure a relay (or the build ships a community relay), the app joins a
Supabase Realtime broadcast channel. Live frames can include:

- room name, topic and recent-message handshake (the latest 30 messages);
- chat text and raid, trade or poll cards;
- Team Up listings, lobby join/ready state and poll votes;
- a meetup's shared title, topic and RSVP poll.

The app keeps no server archive, but **Supabase and the relay operator may keep
service logs** under their own policies. The channel is public to anyone with the
project URL and public key. It is **not end-to-end encrypted**, is not a private
group chat and has no server-side moderation. The app shows this warning on
Chat, Meetups and the Team Up board. **Use local only** turns every relay off.

### 4. Hosting and host logs

The web build is static files plus a Worker. The host, its CDN and the provider
can see standard request data: IP address, user agent, path, query, timestamp
and status. Paths can contain a room code or share code (`/party/…`, `/join/…`),
and an OAuth callback can contain provider parameters. A Pro party share link is
a plain `/party/<code>` URL: anyone with the link can open that read-only page,
and the code appears in host logs. The repository does not
control or audit the host's logs or retention. The host's privacy policy must be
reviewed with this one.

### 5. OCR profile refresh

If a profile URL is configured, the app makes an HTTPS GET for screen profiles.
It sends no collection data or screenshot; the host sees standard request data.

## What this build does not do

- No ad SDK, advertising identifier, tracking pixel or data sale.
- No analytics or crash-reporting endpoint. The usage counters are local only.
- No screenshot upload. Images are read in memory; the app does not save a
  screenshot or a thumbnail in v1.0.0.
- No game-server access, no game login and no automation.
- No location, contacts, health, microphone or camera collection. The photo
  picker reads only the screenshots you select.
- No automatic background sync. A backup happens only when you tap it.
- No promise that a public relay room is private.

## Retention

| Data | How long |
|---|---|
| Box, parties, settings, trainer circle, meetups, hunts, checklists | Until you delete them or uninstall the app |
| Raid flare | Until Put out, replaced, cloud restore or **Delete everything**; expires after 15 minutes |
| Raid groups | Up to 12, until deleted, **Delete everything**, or a cloud restore keeps the local copy |
| Catch feed | Up to 30, until removed, **Delete everything**, or a cloud restore keeps the local copy |
| Favourite colour marks | Up to 5,000 valid entries, until cleared, replaced by a cloud restore or **Delete everything** |
| Box history (Pro) | Last 100 changes (up to 5,000 snapshots), until undone, replaced or **Delete everything**; cleared by a cloud restore |
| Alert rules (Pro) | Until you remove the rule, **Delete everything**, or a cloud restore clears them |
| Scans | Last 500, until **Delete everything** |
| Chat | Last 1,200 messages, until deleted; the welcome room is recreated |
| Quick Find recents | Last 5, until cleared or **Delete everything** |
| OCR failures | Last 20, until deleted |
| Usage counts | Until cleared or **Delete everything** |
| Block list / reports | Up to 100 / 100 / 20, until cleared |
| Cloud backups | Last 5 snapshots, until you delete them |
| Account identity | Until you complete account deletion with support |
| Relay frames | Live only in this app; Supabase/host logs follow their policies |
| Share files | OS cache until the OS evicts them or you uninstall |
| Cached OCR profiles | Until overwritten or app data is cleared |
| Host logs | The host's policy, not the app's |

## Your controls

- **Export first.** Data and storage exports the full local snapshot as JSON;
  CSV exports the box. The file goes where you save or send it. A JSON export
  includes chat, your trainer circle, Pro box history and Pro alert rules, so
  treat it as personal data.
- **Delete everything.** Removes the active box, parties, scans, box history,
  alert rules, chat, settings, trainer circle, meetups, hunts, checklist ticks, relay
  configuration, OCR failures, usage counts, block list, reports and Quick Find
  recents. It keeps the chosen language, the catalogue, the welcome room and
  your signed-in account.
- **Delete cloud backups.** Account & sync → Delete all backups. The current
  device's local collection is not touched.
- **Sign out.** Local sign-out ends this device; **Sign out on every device**
  revokes the other sessions.
- **Delete your account identity.** The client cannot delete the Supabase
  identity. Account & sync opens an email request to
  `support@trainercompanion.app`; support must remove the identity and its cloud
  backups. The local collection stays until you erase it.
- **Relay off.** Use local only, or remove the project. Local rooms and messages
  remain.
- **OCR failures off.** The queue is opt-in and can be exported or deleted.
- **Usage counts off.** The switch is off by default; clearing removes the
  counts and the install id.

## Known limits (be honest)

1. **Delete everything does not delete everything everywhere.** It keeps the
   account session, cloud backups, the cached OCR profiles and share-cache files.
   Use the controls above for those. It now removes the browser failed-write
   fallback copies; a browser that denies storage access can still leave one
   until storage is cleared. See `docs/DATA_MAP.md`.
2. **Other people keep their copies.** Deleting a local chat message or room does
   not delete it from another device, the relay or a screenshot someone took.
3. **The relay is public.** It is suitable for room codes and raid coordination,
   not secrets. Do not post private information.
4. **Host logs.** Room/share codes and OAuth parameters can appear in a URL and
   therefore in host logs.
5. **Account deletion is manual.** It is a support request, not a self-serve
   server function.
6. **No remote crash data.** If the app crashes, the publisher does not receive a
   report in this build.

## Children

Trainer Companion is not directed to children. The optional account, public
relay and user-generated chat mean the store age rating and any children's
privacy obligations need legal review. Do not let a child use the public relay
without supervision. The app does not knowingly collect a child's personal
information; if that changes, this section and the store labels must change.

## Security

Collection data stays on the device by default. The optional backend uses HTTPS
and row-level security; the public publishable/anon key is the only key in the
client. Session tokens use the OS keychain on native and origin-scoped
`localStorage` on web. The relay is not end-to-end encrypted; the app says so.
No security measure is perfect. Report a vulnerability through the private
channel in [`SECURITY.md`](SECURITY.md), not a public issue.

## International transfers

A Supabase project, the web host and the relay operator may process data in a
region chosen by the operator. The app does not choose or guarantee a region.
The operator must document the region and any transfer safeguards before
publishing this policy.

## Changes and contact

This draft is dated **17 December 2026** and covers the current tree (the v1.1.1
release, live since 17 December 2026 and based on v1.1.0 and v1.0.2). v1.1.0
added the evolution catalogue data and previews, the purification preview, Catch
Check HP/level fields, raid flares, local-first raid groups, DM rooms, catch
cards and a local catch feed, favourite colour marks and Compare 2. These stay on
the device; favourite marks travel with a manual cloud backup, while flares,
groups and catch posts are excluded. v1.1.1 removes four later-phase Pro
promises and fixes a storage retry race; it adds no data store and no network
path. Material changes must update the effective date, the in-app What's new
notes and the store labels.

- Privacy and deletion requests: `support@trainercompanion.app` (confirm the
  inbox is monitored before publishing).
- Security or privacy vulnerability: use the private report path in
  [`SECURITY.md`](SECURITY.md). Do not open a public issue with personal data.
- Data map for engineers: [`docs/DATA_MAP.md`](docs/DATA_MAP.md).
- Store label draft: [`docs/STORE_READINESS.md`](docs/STORE_READINESS.md).

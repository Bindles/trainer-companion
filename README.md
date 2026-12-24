# Trainer Companion

An offline-first Pokémon GO companion for iOS and Android. Scan an appraisal
without a screenshot, keep a real collection, rank it for PvP, build a
six-Pokémon raid party for the lobby you are actually in, and see what is worth
doing in the next three hours — without a login, a game-server connection, or an
account.

> Unofficial fan-made tool. Not affiliated with, endorsed by, or sponsored by
> Nintendo, The Pokémon Company, or Niantic. No official artwork is used.

[![CI](https://github.com/Bindles/trainer-companion/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Bindles/trainer-companion/actions/workflows/ci.yml)
[![Live app](https://img.shields.io/badge/live-app-1E6B4B)](https://trainer-companion-wjxl2c.freebuff.site)
[![Release](https://img.shields.io/github/v/release/Bindles/trainer-companion?label=release&color=1E6B4B)](https://github.com/Bindles/trainer-companion/releases)
[![Platforms](https://img.shields.io/badge/platforms-iOS%20%7C%20Android%20%7C%20web-1E6B4B)](#what-is-in-this-repository)
[![Account](https://img.shields.io/badge/account-optional-1E6B4B)](#why-this-exists)

**Live app:** [trainer-companion-wjxl2c.freebuff.site](https://trainer-companion-wjxl2c.freebuff.site) · **Blog:** [`blog/`](blog/README.md) · **Public source:** [github.com/Bindles/trainer-companion](https://github.com/Bindles/trainer-companion) · **Release record:** [`CHANGELOG.md`](CHANGELOG.md) · **Roadmap:** [`ROADMAP.md`](ROADMAP.md)

## Why this exists

A community day gives you three hours. A raid train gives you a few minutes at
each stop. In that time you need to answer practical questions: Is this worth
keeping? What is the best PvP rank? Which six Pokémon should I bring? What is
still worth doing before the event ends? A phone in one hand, gloves, sunlight
and a weak signal are part of the problem.

Most companion apps solve that by asking for an account, uploading the box and
showing a feed. Trainer Companion starts with a different rule: **the phone
already holds the data, so the useful answer should be computed on the phone.**
The box, scans, parties, plans and settings stay in local storage. The core loop
works offline. A login is optional, not a gate.

The product goal is narrow and measurable: open the app, get the next useful
answer, and close it. The longer story — what broke, what was measured, what was
rejected — is in the [blog](blog/README.md) and in [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md).

## How it works

```
upstream data ──► versioned catalogue ──► pure TypeScript engine ──► screens
                                              │
                         scanner ──► OCR / bars / IVs ──┘

local repository (SQLite on native, IndexedDB on web) ──► app state
        │
        └── optional: manual backup or public relay (only when you ask)
```

1. **The catalogue is built, checked and versioned.** `packages/data` fetches
   upstream fixtures, normalises them, validates every cross-reference and
   writes a versioned bundle. The app ships that bundle, so a cold start does
   not need a data API.
2. **The engine has no IO.** `packages/engine` owns CP/IV maths, PvP ranks,
   party search, triage, counters, share codes and the Today model. It has no
   clock, network or storage access, so the app, admin console and data pipeline
   can use the same answer.
3. **The interface is one product on two shells.** Expo and React Native run on
   iOS and Android. Vite and React Native Web run the same screens in a browser.
   The repository interface hides SQLite or IndexedDB from the screens.
4. **Scanning happens on the device.** The web path uses local Tesseract; native
   paths use iOS Vision and Android ML Kit. Screen profiles can update, but the
   scans, crops and failure samples stay local unless the trainer explicitly
   exports them.
5. **The network is optional.** Sign-in and manual cloud backup are lazy-loaded.
   Chat, meetups and Team Up use a local relay by default; a shared relay or your
   own Supabase project is a choice, and the app says when it is public.

The web build is a static bundle plus a small Worker. The native build is an
Expo app with a SQLite repository and native OCR modules. Both start from the
same catalogue and engine.

## What is live, and what is not

The public repository is [github.com/Bindles/trainer-companion](https://github.com/Bindles/trainer-companion);
`main` tracks this workspace and `v1.1.1` is the latest shipped tag
(`9b2f9c5`). The live web
build is the **v1.1.1 deploy of 17 December 2026**: `index-Co9ZtVNy.js`, with
five real Pro rows (four later-phase promises removed), the storage retry fix,
the v1.1.0 parity pass and the v1.0.2 local Pro features. It reports
**1.1.1 · December 2026** in Settings → About, so the site, the tag and the
GitHub release agree. The GitHub release carries `sbom.cdx.json`. `v1.1.0`
stays at `d4d83c3` (`index-BAe6rBN1.js`), `v1.0.2` at `7b1ce74`
(`index-BNIfWOMz.js`), `v1.0.1` at `18ad8e1` (`index-CWL_cPe7.js`) and `v1.0.0`
at `9fe14a9` (`index-Dk7wTeS5.js`). Preview and production passed the 24-check
production smoke on the first run; live startup passed 7 of 8 checks because
the host compresses the catalogue JSON instead of serving its `.br` twin.
Hashes, live startup and rollback are in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy). Service state is in
[`docs/STATUS.md`](docs/STATUS.md) and support is [`SUPPORT.md`](SUPPORT.md).

[`FINISH.md`](FINISH.md) uses 13 binary cards. Eight pass today. Five still need
something this workspace does not have: a hosted Supabase project, two real
devices on different networks, 200 real OCR screens, or signing and store
accounts. The app labels sample rotation data as sample data. No card is marked
done without evidence.

See [`ROADMAP.md`](ROADMAP.md) for the finished-state roadmap, the full Poke
Genie and Campfire feature-parity boards and the owner-blocked finish line;
[`PLAN-100.md`](PLAN-100.md) owns the task list and records that every
repo-owned task is closed.

## Blog

The web app has a public [`/blog`](https://trainer-companion-wjxl2c.freebuff.site/blog)
page. It renders the Markdown posts in [`blog/`](blog/) from this repository, so
a post is written once and GitHub and the app show the same file. The page needs
no account and is not covered by the first-run tour. It is live in the v1.1.1
deploy at that URL, including the v1.1.0 release post.

## Contents

- [Why this exists](#why-this-exists) · [How it works](#how-it-works) · [What is live](#what-is-live-and-what-is-not) · [Blog](#blog)
- [Screens](#screens) · [Repository map](#what-is-in-this-repository) · [Run it](#run-it) · [Data](#data) · [Product boundaries](#product-boundaries)
- [What was verified](#what-was-verified) · [What was not verified](#what-was-not-verified) · [Commands](#commands)
- [Policies](#project-policies) · [Licence](#licence-and-data-attribution)

## Screens

These are real captures from the web build, not mockups. The stale-catalogue
warning is visible because the bundled sample rotation is older than six hours;
the app says so instead of hiding it. See
[`docs/screenshots/README.md`](docs/screenshots/README.md) for the capture steps.

| Box | Field Kit |
|---|---|
| <img src="docs/screenshots/box.png" width="300" alt="Box screen with a demo collection, PvP rank and appraisal bars" /> | <img src="docs/screenshots/field-kit.png" width="300" alt="Field Kit screen with Catch Check, Hunt Board and Event Checklists" /> |

| Raids | Today |
|---|---|
| <img src="docs/screenshots/raids.png" width="300" alt="Raids screen with the Raid Hub and sample bosses" /> | <img src="docs/screenshots/today.png" width="300" alt="Today screen with the Auto IV card and start-here checklist" /> |

## What is in this repository

```
apps/mobile          Expo / React Native app, 32 routes + 4 modals, Vite preview harness
apps/admin           internal Next.js data-QA console with reviewable overrides
packages/engine      pure TypeScript: CP/IV maths, PvP ranks, party builder, triage, share codes
packages/data        ingest, normalise, validate, diff and publish versioned bundles
packages/scanner     pure screenshot pipeline: profiles, OCR text, bar quantisation, repair
modules/vision-ocr   native iOS Vision + Android ML Kit bridge and bar sampler
infra                generated SQLite DDL, CI, scheduled data-refresh workflow
scripts              bundle bench, free-tier audit, migration writer
```

The engine is deterministic and has no IO, clock or network access. It is shared
by the app, the admin console, the data pipeline and the share-code renderer, so
the party your friend opens is the party you built.

## Run it

```sh
npm install
npm test                 # builds the bundle, then 734 tests
npm run typecheck
npm run audit:free       # five Pro rows, no paywalled scanner or party builder
bun run site:build       # build apps/mobile/dist and deploy/worker.js for Sites
```

The web release is a static bundle plus a Worker that wraps Freebuff sign-in.
Its manifest lives in `apps/mobile/deploy/`; Freebuff Sites injects the
production auth origin and serves the assets. `deploy/worker.js` is generated by
`site:build` and is not committed.

### Find anything, start anywhere

**Quick Find** is one field over the whole app: species (English or Japanese
name, or a dex number such as `25`), raid bosses, events, every page and the
scan action. Open it from the ⌕ button on Today, or with **⌘K / Ctrl+K** in the
browser harness. Results are grouped, de-duplicated by species and ranked exact
name first; arrow keys move, Enter opens, Esc closes, and a result that belongs
to another tab switches tabs without losing the current route's URL. The index
is built from the bundled catalogue in memory, so it works offline and nothing
is uploaded.

A first-run **Start here** card on Today tracks three real steps — scan a
Pokémon, build a party, make the trainer card yours — and disappears once they
are done or the trainer hides it. It is derived from local state, so scanning
before opening Today never shows an unchecked step.

### Field Kit and event checklists

The **Field Kit** (`/tools`) keeps the between-battle jobs in one place without
adding tabs: Catch Check (CP → possible IVs for wild, raid and shadow
encounters, with optional HP and level fields that narrow the list like a
manual IV calculator), Hunt Board (shiny, hundo, lucky, XXL and XXS targets), Event
Checklists, Trade Shelf (a local LF/FT offer from wants and spares) and Search
Builder (a filter string for Pokémon GO's own search box). Each tool has a
reloadable `/tools/...` URL, appears in Quick Find, and shares the same local
box and catalogue as the core screens.

**Event Checklists** (`/tools/events`) turns Today's events into short lists
from the featured species, raids and bonuses. Catches already in the Box and
hunts marked found on the Hunt Board tick themselves off; raid and bonus tasks
are one-tap manual checks. Only manual checks are stored (bounded, sanitized
event/item keys, 400 max), live/paused/upcoming/ended comes from the same clock
as Today, and cloud backups strip checklist progress so restoring a snapshot
never overwrites the device's own checks. The screen adds a cockpit summary
(percent, active count, next countdown), All/Active/Upcoming filters,
collapsible event cards with phase pills and cleared badges, and progress on
the Field Kit card and Today's Events header.

### Trainer Network and Meetups

The two social screens cover the parts of a group raid that happen before and
around the lobby, without an account or a contact upload.

**Trainer Network** (`/friends`) is the local raid circle. It shows a shareable
trainer card and 12-digit friend code from the profile, a searchable circle with
team filters and favourites, inline edit/remove, and one-tap suggestions from
trainers you have recently raided with. A **Message** action opens a DM room
for that trainer (reusing the saved DM room) with the public-relay warning
still visible. A local **Catch feed** lists up to 30 catches added from the Box,
with Share card and Remove; the feed stays on the device and is excluded from
cloud backups. Names, codes and notes stay under `settings.social.friends` on
the device (100 max) and are explicitly excluded from cloud backups; Copy card,
Copy code and group invites are the explicit ways they leave. The entry points are **More → Profile → Community**,
the Raid Hub circle panel, and Quick Find.

**Meetups** (`/meetups`) is a local planner for community play. A plan has a
title, place, strict local date/time (rolled dates and malformed times are
rejected), capacity, duration and an optional note; RSVP is Going / Maybe /
Can't. It can schedule a 30-minute local notification, share a plain-text invite,
and open a normal chat room with a three-option RSVP poll. A plan is editable in
place; editing clears a pending reminder so it cannot fire with the old title,
an existing room takes the new title/date/place in its name and topic, and its
poll question follows the new title. Upcoming and past plans are
separate, the board is capped at 30 sanitized plans, and the next plan appears
on Today and in More → Profile → Community. Plans and RSVPs remain on the
device; sharing an invite or opening a room is the explicit way to send them.

Below the board, **Raid groups** keeps up to 12 local-first groups with a name,
home base, optional note and up to 20 members picked from the trainer circle.
**Open room** links a normal chat room on demand and **Copy invite** copies the
invite with its room code. Groups stay on the device, are excluded from cloud
backups, and do not provide public group discovery.

### Moving, sharing and safety

**Move to a new phone** (`/move`) is the signed-out migration path. It writes
the normal JSON export on the old phone, explains how to carry the file, then
reads it on the new phone and shows a summary (Box, parties, scans, chat) before
one confirmed replace. The file never uploads anywhere. A signed-in trainer can
use the manual cloud backup instead; automatic sync is not built and not sold.

**Share cards and calendar files** are generated on the device: a 1200×630
trainer, meetup or catch card as SVG, and an `.ics` file for a meetup. The
invite text, card and calendar file carry everything a recipient needs without
a relay or an account. A catch card is built from a Box Pokémon and can also be
added to the local catch feed on Trainer Network. On web the files download.
On a phone the SVG or `.ics` is written to the app cache and opened in the OS
share sheet. On iOS the share item declares `public.svg-image` for an SVG and
`com.apple.ical.ics` for an `.ics` file; the system uses that type to offer
Files and, for the invite, Calendar. If file sharing is unavailable, a meetup
falls back to text and the app says so; a catch card reports that sharing is
unavailable on the device.

**Report and block** live in Chat and the Team Up board. A block hides that
sender's messages and listings on this device only; it cannot remove a room code
from the public relay or stop the other person reading it. A report is a local
receipt plus text the trainer copies and sends to support. There is no
moderation server, and the app does not send the report.

**Usage counts** are off by default. When on, the app stores a random install
id, two timestamps and four integer counters (app opens, saved scans, saved
parties, JSON exports) on this device. There is no analytics endpoint in this
build; the Settings card shows the exact values and can export or clear them.

**Delete everything** clears the repository tables, the relay endpoint, OCR
failure crops, usage counts, the block list and report receipts, then resets
settings to their defaults and keeps only the chosen language. It never writes
the old settings row back. The catalogue and the welcome room stay, so the app
still works offline.

**Notifications** are now truthful. Settings has one app-wide switch: the daily
reset reminder on iOS and Android, which repeats at local midnight and
respects quiet hours. Meetup plans schedule a 30-minute reminder from their own
screen, and event pages schedule a 10-minute reminder when the event is current
and the bundle has live dates. The sample-data build keeps event reminders off.
Those per-item reminders are not controlled by the daily-reset switch or quiet
hours. Rotation and egg reminders are not offered because this build has no
live feed for them. The web preview schedules no local notifications.

**`npm run smoke:prod`** checks the deployed site from outside: SPA deep links,
`/api/health`, the hashed script, `/sw.js`, a same-origin signed-out 401 and a
foreign-origin 403. A scheduled GitHub workflow runs it every six hours. The
v1.0.0 deploy passed **24/24** on 13 December 2026. The 14 December `main`
deploy passed **24/24**, and the v1.0.1 deploy that day passed **24/24** on
production and **24/24** on preview.

### Auto IV (default scan mode)

Automatic IV is the default. It watches changed appraisal frames on-device,
shows each result as a local notification while Pokémon GO stays in front, and
saves high-confidence reads automatically. Ambiguous reads open the normal
confirm screen.

- **Android** — a `mediaProjection` foreground service keeps watching changed
  frames (about one OCR read per 1.1 s) and queues results for the app. No
  overlay, no accessibility service and no video recording. See
  [`apps/mobile/AUTO_IV.md`](apps/mobile/AUTO_IV.md).
- **iOS** — a ReplayKit Broadcast Upload Extension reads at most one frame every
  1.2 s, appends compact results to a coordinated App Group queue and posts a
  local banner. The extension target is generated during prebuild by
  `apps/mobile/plugins/withAutoIvBroadcast.js`; App Group signing is documented
  in the same file.
- **Web** — real Tesseract OCR over a screen/window shared once with
  `getDisplayMedia`; only the appraisal header is read, changed frames are
  processed continuously in about **112 ms** p50, and confident reads auto-save.

OCR language follows the app language and can switch automatically when a pass
sees the other script. Screen profiles can be refreshed over HTTPS without an
app update (validated, cached, offline fallback). An opt-in local failure queue
keeps at most 20 header crops plus OCR tokens for calibration; nothing is
uploaded. The browser accuracy gate now reports recommended confidence
thresholds and a reliability curve from labelled runs.

Manual screenshot import remains under **Photo import** as the fallback. `npm run build:auto-pack` regenerates the 1,623-form native solver pack
(207 KB) after a catalogue update. Frames are never stored or uploaded.

### Mobile (web preview harness)

```sh
npm --workspace @pt/mobile run web
# http://localhost:3000
```

The browser harness uses a persistent in-browser repository seeded with a demo
box. The shipping native app uses `expo-sqlite`; the screens talk to the same
repository interface and cannot tell which one is underneath.

Each web save is a revision compare-and-swap in IndexedDB. If another tab has
already saved a newer revision, this tab reloads that snapshot instead of
overwriting it (and says so in a notice). A failed IndexedDB write leaves a
per-tab dirty fallback, so two tabs can fail without deleting each other's
unsaved edit; the newest fallback is migrated on the next load. A stale or
conflicting edit is retained and reported rather than silently deleted, and
the browser test covers two failing tabs and concurrent saves.

The snapshot is split into records: box, parties, scans, settings,
entitlement and the seed flag, plus the chat rooms, the message order and one
record per message. A save writes only the records it needs: editing a Pokémon
writes its box part, and a chat send writes its message, the order and the
rooms. It never clones the other collections. All changed records and the
revision commit in one transaction, and an older single-record snapshot is
migrated on load.

A chat send updates local state first, writes its message record, the order
and the rooms without waiting, and sends to the relay before storage finishes.
Rapid chat saves share a 120 ms window; other saves stay immediate, so a
500-scan import never waits in it. On the 2,000-Pokémon / 1,200-message web
benchmark, a chat save's action p95 fell from 9.9 to 2.0–2.1 ms (about 4.9×
faster) and the synchronous clone from 5.6 to 0.2 ms. The heap peak around 20
saves fell from +1.51 to +0.65–0.74 MiB (about half), with about 41 KiB
retained. A 12-send burst 40 ms apart writes 24 records and 0.9–1.0 ms of
clone with the window; without it, 36 records and 2.1 ms. The same benchmark's
old awaited path writes 60 records and 2.7 ms. The original whole-snapshot
path wrote 6 snapshots and 29.6 ms in the earlier page-harness run; at 4× CPU
it wrote 8 snapshots and 398.5 ms. The first chat
save after 120 ms of quiet is still immediate, and `flush`/`close` (and retry)
force the window, so the last edit is written before the repository closes.
The loaded state is unchanged. `npm run bench:web-repository` runs the A/B.

Native development builds:

```sh
npm --workspace @pt/mobile run start
# then press i / a for an Expo development build
```

Native OCR is in `modules/vision-ocr` and requires Xcode or Android SDK (or EAS
Build). Public CI compiles Android and the iOS simulator, including the Auto IV
extension; it has not run on a physical device here. See “What was verified”.

### Accounts and dashboard

Authentication is optional. The free core loop, local box, scans, parties and
exports work signed out; an account adds identity, one-tap Google/Apple/GitHub
sign-in, manual cloud backup and a personal dashboard computed from the local
collection.

The Supabase client lives in the lazy `auth/loader.ts` chunk, never in the
startup entry. The web build loads `auth/loader.ts`, which omits the React
Native URL polyfill; native resolves `auth/loader.native.ts`, which installs
the polyfill before it loads the same shared `auth/supabase-client.ts`.
Startup only reads the stored session key (`auth/session.ts`); the client loads
only for a stored session or an account action. Signed-out Chat stays on its
local relay unless a project relay is set up. The service worker does not
precache the loader chunk, so a user who never signs in does not download the
Supabase client; if they do use it once, it is cached on demand for later
offline restores. Without Supabase values no loader is requested at all.

**Provider setup (Supabase):**

1. Create a Supabase project and copy its public URL and publishable (or anon)
   key.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in
   `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. These
   are public client values; never put the service-role key in the app.
3. In Supabase, enable Google, Apple and/or GitHub under
   **Authentication → Providers** and add each provider's own client
   credentials.
4. Under **Authentication → URL Configuration → Redirect URLs**, allow
   `http://localhost:3000/account` for the web harness, the deployed web
   origin's `/account`, and `trainercompanion://auth/callback` for a native
   development build.
5. Restart the app dev server after changing `.env`.

Signing in writes the account's name and handle into a still-default local
trainer profile automatically, so the one-tap provider flow never asks for a
second form. A name or handle the trainer already edited is left alone, and the
box, scans and parties remain on the device unless the trainer explicitly saves
a cloud backup.

Sessions are persisted in the OS keychain on native (chunked below SecureStore's
per-value ceiling, with a best-effort fallback to an in-memory session) and in
origin-scoped localStorage on web. Chunk cleanup sweeps the bounded chunk range,
so a process killed mid-write cannot leave a bearer token behind, and native
token refresh pauses and resumes with app foreground state. Native OAuth carries
the Supabase PKCE flow
id through the browser round trip so its verifier slot is matched explicitly;
the callback also accepts an `sb_flow_id` query if the project uses Supabase's
experimental redirect flag, and handles the implicit-flow token fragment.
Without keys, the account screen opens the local dashboard directly instead of
showing a gate that looks mandatory; a configured build still offers
**Continue without an account**.

The dashboard shows collection counts, PvP top-100 count, shiny/lucky/shadow
counts, type mix, recent scans, saved parties and local storage size. The
dashboard itself is computed on the device. **Signing in does not upload the
box or sync between devices.**

### Cloud backup (optional account)

A signed-in trainer can tap **Back up now** in **Account & sync** to save one manual
snapshot of the box, saved parties and portable trainer settings. Restore
replaces the box, parties and portable settings after a confirmation. Scans, chat, the local raid
circle (other people's trainer codes), meetup plans and RSVPs, the OCR failure
queue and Pro status are not part of the snapshot; they remain in their local
stores. The snapshot is stored in Supabase as an immutable per-user row
protected by row-level security; no anonymous key can read it, and a database
trigger keeps only the five newest rows per user. The account panel offers
**Delete all backups** and **Sign out on every device**. Manual backup is not
plan-gated; automatic background sync is not built and not sold.

Apply `infra/supabase/migrations/0001_trainer_backups.sql` to the same Supabase
project used for sign-in, then follow `infra/supabase/README.md` for the
two-account isolation check. Without Supabase values the card explains that
cloud backup is unavailable and local JSON/CSV export stays free. Automatic
background sync is not built or sold, and self-serve account deletion still needs a
server-side admin key; the account panel routes deletion requests to support
rather than pretending a client can delete the identity.

### Chat, raid teams and trades

Chat is a local-first sixth tab. Messages, rooms, reactions and structured
raid/trade/poll cards are stored in the same local repository as the box, so
they survive reloads and work signed out. The **More** screen splits into
**Profile | Customize | Settings**: Profile owns the trainer card and chat
identity; Customize owns the chat accent, bubble style, density, presence and
typing toggles, quick reactions and new-room/raid defaults.

Live delivery uses a relay, not a cloud archive. With a Supabase project
configured (in the build **or in the app**), the app joins a project-wide
Realtime broadcast channel; without one, browser tabs on the same device sync
through `BroadcastChannel`. The local store remains authoritative. The relay is
public to the configured project and is not end-to-end encrypted, so it is not
a private group chat.

A shipped build can include one shared **community relay**. The app operator
sets `EXPO_PUBLIC_COMMUNITY_RELAY_URL` and `EXPO_PUBLIC_COMMUNITY_RELAY_KEY`
once; every user then gets Chat, Meetups and the Team Up board across devices
without creating a Supabase project or pasting a key. A device can still replace
it with its own project under **More → Settings → Cross-device relay**. The
community path has device-local free limits: 120 messages/hour, 20 new rooms/day
and 12 Team Up listings/day. The app warns that the channel is public and not an
archive. **Use local only** in the relay screen turns every relay off, including
the community one. Use your own relay for no app limits.

#### Cross-device relay setup (no account, no SQL)

To use your own relay instead of the community one, open the installed app:

1. Create a free Supabase project (or reuse the one used for optional backup).
2. In **Project Settings → API** copy the **Project URL** and the
   **publishable key** (`sb_publishable_…`; older projects can use the **anon**
   public JWT instead).
3. Open **More → Settings → Cross-device relay**, paste both values and tap
   **Save and test**. The screen joins a real Realtime channel before it
   confirms, so a wrong key or disabled Realtime fails visibly instead of
   leaving rooms silently local.
4. Repeat those two values on every device that should meet. No sign-in is
   required. Any device that opens the same room code sees the same room and
   meetup poll while a peer is online. The relay carries live frames only; it
   does not store room history. Meetups are shared by invite/room code, not
   listed in a global directory.

Realtime is enabled on new Supabase projects by default. The relay needs **no**
tables, SQL, row-level security, OAuth provider or redirect URL; those steps are
only for optional cloud backup. Never paste a secret or service-role key: the
setup refuses both before saving, because a client key is public. A device
endpoint overrides the community relay and is stored on that device only,
outside JSON export and cloud backup. The relay is a public channel: anyone with
the endpoint and key can read live frames, including the recent-message
  handshake. The UI shows that warning on Chat, Meetups and the Team Up board
  whenever a relay is configured, including while it is connecting or offline.

**Raid flares** are a Campfire-style 15-minute signal in Raid Hub. One flare at
a time can be lit on the selected boss; it shows a 1-second countdown, opens a
flare chat room with a Copy code button, and can be put out early. The flare lives in
local settings, is excluded from cloud backups and clears on a cloud restore or
**Delete everything**. It is local-first: another device joins only through the
optional relay, and there is no map or nearby search.

Room codes are real join keys, not only local lookup shortcuts. A code derives a
deterministic room ID, so another device can open the same room without a server
allocating IDs. A `code-hello` / `code-sync` handshake asks an online peer for
the room name, kind and the latest 30 messages. That handshake travels over the
same public project channel, so recent messages are visible to project relay
listeners; it is not private messaging. With no relay configured, the UI says
**local-only** and the code opens a room in the current browser only.

A raid card is a small lobby, not just a post. The host’s trainer code, start
time and slots travel with it; participants join from the card, mark themselves
ready, and the host moves it from **open** to **raiding** to **complete** from
the same card. Tapping the host’s code copies it, and after the raid it can be
saved into the local **Raid circle** — names and codes kept on this device, with
a shortcut back to the room you shared. Invites can be pasted whole into
**Raid Hub → Join**, or opened as `/join/ABC123` on web: the room opens and the
host’s trainer code is copied in one step when their card is already present.
The circle is never uploaded (cloud backups explicitly exclude it), and the hub
lists recent raid cards as history.

The **Team Up board** in Raid Hub → Join is discovery without a matchmaking
queue. A host who turns on **List on Team Up board** posts the open lobby card
(room code included) to the fixed public `TEAMUP` room; joiners see open,
recent, non-full lobbies and tap **Join** to enter that host's room. Listings
expire six hours after publication and hide thirty minutes after their start
time. The host republishes the listing whenever its room fills, starts or
completes, so remote joiners drop it too; on the host device the latest room card
is authoritative as well. Every listing this device published stays manageable
under **Your board listings**, including after a reload, and withdrawing clears
every copy. Rows are de-duplicated by room code. There is no reservation, host approval, queue
position or history: the room code is the commitment. The board
uses the same relay as Chat, so without a configured project it is local to one
browser and says so in the UI. It is not moderated and not end-to-end encrypted;
do not post a trainer code you are not willing to share with project relay
listeners.

Hosting is one tap: **Host now** in the Raid Hub creates a lobby for the
selected boss with the current slots/start and copies an invite that carries the
room code. A trainer code is optional — without one the invite points joiners at
the room for it — while a partially typed code is refused so a broken code never
travels. Lobby join and ready events carry explicit intent and are re-asserted
when the relay reconnects, so a replayed or delayed event cannot toggle a member
out and a join made while offline still reaches the host.

### PvP planner

The **Battle** tab is a three-part planner over the bundled cup rotation and the
local box.

- **Team (Pro, `cup_team_builder`):** ranks the eligible box against the cup’s
top-20 meta, searches combinations of three under the species clause, and offers
three plans sorted by projected coverage, hard losses, weighted margin and dust.
Loading a plan fills the three slots; each slot shows its IV spread, level, CP,
cup rank, suggested role (lead / safe swap / closer), a threat board of the best
answer to every meta opponent, shared-weakness pressure from the type chart, and
total build dust. Teams save into device-local settings per cup, reload, delete
and copy as text. A dust toggle limits both the plan search and the candidate
list to what the trainer can afford.
- **IV Lab (free):** any released species at Great, Ultra or Master caps. Every
legal spread is listed by rank with level, CP, stat product and dust from a
chosen start level; the trainer’s own spreads are highlighted. A three-field
lookup returns the exact rank, percentile, level, CP and cost for any 0–15 IV
spread, or says the spread cannot reach the cap. This is the full 4,096-spread
ranking, not a top-100 teaser. Each Pokémon's detail page opens the lab on that
species, at the league where it ranks best, with its own IVs already looked up.
Back from that lab pops to the planner root, not to the tab the Pokémon came from.
- **Candidates (free):** the ranked, budget-aware box list with best legal
moveset, build dust and a tap-through to per-opponent projections.

Everything is computed locally from the bundle and the local box; there is no
matchmaking, opponent lookup or uploaded team. Coverage, roles and weaknesses are
heuristics over the projection described under **What was not verified**.

### Raid intel and upgrade budgets

The boss screen answers the questions companion apps are installed for, from
the same bundled catalogue, offline and deterministically:

- **Top counters in the game** — the best twelve attackers for that boss,
  independent of your box: level 40, perfect IVs, best legal moveset and the
  lobby's Party Power/weather bonuses, ranked by cycle DPS with TDO bounded by
  the boss's worst moveset. Megas, primals and shadows are ranked as their own
  entries and labelled; TTW is one raider's time before relobbies and TDO is
  shown beside it. Five show by default; the rest are one tap away. Max Battles
  show neither a counter ranking nor the party builder, because the bundle has
  no Dynamax eligibility data and recommending a Pokémon that cannot be brought
  would be worse than none.
- **Raid catch CP** — the level 20 and weather-boosted level 25 CP ranges with
  the catch floor (10/10/10, or 6/6/6 for Shadow Raids), using the species
  actually caught (a mega raid awards the base form); Max Battles show that
  there is no catch.
- **Team type coverage** — the eighteen attacking types the party's moves hit
  super-effectively, the gaps, and shared weaknesses by count.
- **Power-up budget** — on any box Pokémon, pick level 40, 45 or 50 and see the
  dust, candy and XL from the current level, the CP reached and the number of
  power-ups, with shadow multipliers included.
- **Purification preview** — on a Shadow Pokémon, see the purified IVs (+2 each,
  capped at 15), the level it rises to (trainer level, capped at L25), the new
  CP, Return replacing Frustration and the 10% lower power-up cost. The game
  shows the exact purify cost; the catalogue has no per-species cost table.
- **Dex max CP and evolution** — each Dex entry shows max CP at L40 and L50,
  the L20/L25 raid catch CP ranges, the evolution family tree with L40 CP and
  candy/condition labels, and the species buddy distance and gender ratio. On
  an owned Pokémon, an evolution preview shows the CP each branch would reach
  at the same level and IVs, plus the candy and condition. Quest templates
  cover Buddy hearts, treats, Incense, type catches/defeats, raid and Max
  Battle wins and Excellent Throws; unknown quest types show a generic
  **Special condition** label.

Counter rankings, CP ranges and coverage come from the same damage and CP maths
as the party builder and IV Lab, so a number can only be argued with in one
place.

### Admin console

```sh
npm --workspace @pt/admin run dev
# http://localhost:3001
```

Static export: `npm --workspace @pt/admin run build`.

## Data

The committed bundle combines real upstream data with a curated sample rotation:

- **PvPoke gamemaster** — released forms, legal moves, PvP rankings.
- **PokeMiners game masters** — exact CPMs, PvE move stats, upgrade costs,
  buddy distances and GO evolution branches with candy, items, lures and
  special conditions.
- **PokeAPI** — Japanese species names and species gender ratios.
- **PvPoke rankings** — cup meta top 20.
- **Bosses, events and cups** — curated sample dates in this build. They are not
  a live game feed, and the app labels them as a sample rotation on Today, Raids,
  Battle, event detail and Data.

Current bundle: **1,623 forms, 301 moves, 33 raid bosses, 6 events, 5 cups,
711 KB raw / 90.7 KiB gzipped / 65.4 KiB brotli** (enforced budgets: 100 KiB
gzipped, 70 KiB for the brotli web payload; 6 MB hard ceiling). The evolution
fixture covers 1,066 forms (497 branches across 468 forms) with buddy distance,
gender ratio and GO evolution steps, including quest requirements parsed from
PokeMiners quest templates.

`npm run perf:budget` gates these numbers in CI: 448 KiB total app JS (445.9
KiB now, largest chunk 181.6 KiB; the cap rose from 444 with the v1.1.0 blog
post in the lazy rest chunk; the lazy OCR runtime under `dist/ocr` and the
optional auth chunk are separate from startup), a 384 KiB largest chunk, the 100 KiB catalogue and its
70 KiB brotli payload, 230 KiB of app JS and 300 KiB including the catalogue
before the first screen, a 500 ms p95 budget for a 30-screenshot scan batch and
the two-layout OCR activity path, the 150 ms/1.5 s engine budgets, and the rest
of the measured startup budget in
`scripts/performance-budgets.ts`. The startup half comes from
`scripts/measure-startup.ts`, which runs the production build in headless
Chromium at 1.6 Mbps, 150 ms RTT and 4× CPU: cold first paint, the app JS and
brotli catalogue it transfers, then a repeat visit, which must download
neither. CI installs the browser with `npx playwright install --with-deps
chromium`; a local run without one reports that check as skipped. Raise a
budget only in the same change that needs the extra weight.

Screens load in two lazy chunks (`apps/mobile/src/screens/group-collection.ts`
and `group-rest.ts`), so startup loads no screen chunk for another tab — 181.6 KiB of
the 445.9 KiB total gzip (which includes the service worker and optional auth) —
and fetches the catalogue as a separate payload. The collection chunk (Box,
planner, IV Lab) is fetched the first time one of those routes renders, and
everything else (event detail, raids, chat, settings, account, data, scans,
types, dex entry, Meetups, Trainer Network) the first time one of those does.
Both are kept after the first open. The OCR scanner, its cached screen-profile
set and cloud restore load only when used. Each lazy boundary costs ~2.6 KiB
gzip, so the split is drawn where it buys the most speed for the least weight.
The IV Lab materialises only the rows it draws plus
the rank of the spread being looked up (`rankedSpreadPage`, 25 rows by default):
11 KiB retained instead of the 3.0 MiB a full 4,096-row list held.

The 9 December startup pass moved event detail, the OCR scanner and cloud
restore off the entry, and marked the engine package free of side effects so
unused party/share modules drop out. The cached OCR profiles still load with
the startup snapshot so the first screen keeps its old timing. The entry fell from 219.3
to 188.6 KiB gzip at that point; later work, including the community relay,
brought the final entry to 191.8 KiB at the v1.0.0 tag. Measured in the same
headless Chromium harness at 1.6 Mbps, 150 ms RTT and 4× CPU, cold first paint
measured 452 ms because the static shell already paints before React. At the
v1.0.0 tag, cold app-ready was 2,580 ms and startup JS was 191.8 KiB. A repeat
visit painted in 64 ms and reached app-ready in 384 ms, with no app JS from the
network.

The deployed v1.0.0 site was measured on 13 December from this workspace
against https://trainer-companion-wjxl2c.freebuff.site in the same profile,
median of three: cold first paint 388 ms and app-ready 2,657 ms; repeat 48 ms
and 295 ms, with no app JS from the network. The site then served the same
`index-Dk7wTeS5.js` entry as the local v1.0.0 build, and the measured result
matched it: cold app-ready was 77 ms (3%) slower, and the repeat was 89 ms
faster. The live cold transfer was 196.8 KiB of startup JS and 295.5 KiB total,
against 191.8 / 256.3 KiB locally; that figure included the host's session
request and headers, and the app entry was the same hashed file. The first pass measured
408 / 2,820 with one 3,188 ms / 5,627 ms first-run outlier; the second pass is
reported. The v1.0.2 release build measured 336 ms cold
paint / 2,317 ms app-ready and 40 / 275 ms on a repeat, locally on the same
profile on 16 December, with 181.5 KiB startup JS and 246.8 KiB total.
Three live runs of the v1.0.1 build in the same profile measured
cold app-ready medians of **2,739–3,654 ms** and repeat **323–539 ms**, with no
app JS. The v1.1.0 release build measured 368 ms cold paint / 2,519 ms
app-ready and 44 / 332 ms on a repeat, locally on 17 December, with 183.4 KiB
startup JS and 253.6 KiB total. Three live runs of the v1.1.0 build measured
cold app-ready medians of **2,623–2,668 ms** and repeat **302–367 ms**, with no
app JS; the live catalogue body was 92.4–92.6 KiB on the wire because the host
compresses the JSON instead of serving the 65.4 KiB `.br` twin, so each live
run passed 7 of 8 checks. The v1.1.1 release build measured 348 ms cold paint /
2,731 ms app-ready and 40 / 299 ms on a repeat, locally on 17 December, with
181.8 KiB startup JS and 251.9 KiB total. Three live runs of the v1.1.1 build
measured cold app-ready medians of **2,622–2,681 ms** and repeat **303–316 ms**,
with no app JS; live startup passed 7 of 8 checks (catalogue 92.3–92.5 KiB gzip
on the wire). Details and the live catalogue finding are in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).

The PLAN-100 wave 1 tree was measured in the same profile on 13 December: cold
first paint 316 ms and app-ready 2,338 ms; repeat 40 ms and 286 ms, with no app
JS. Cold startup JS is 192.6 KiB and the total is 255.3 KiB. These are the
tree's numbers; that tree was the live build from 14 December 2026 until the
`v1.0.1` deploy that evening.

The party builder's hot loop was measured and cut in the 9 December pass. On the
same 2,000-Pokémon box, 30 runs after one warm-up went from median 36.1 ms /
p95 49.3 ms to a median of 4–6 ms and a warm p95 of 8–25 ms. The survival modes
(`max_tdo`, `survive_clock`, `keep_one_each`) have a median near 20 ms. p95 is
host-sensitive: one contended run measured 104 ms for the default mode (still
under the 150 ms gate) and 132–164 ms for survival modes, so treat the p95 as a
budget check, not a fixed number. The changes: one value-only multiplier path,
cached legal move lists per form, damage and ranking scores computed once, boss
survival evaluated only for the six picked rows in the DPS modes, and scratch
result objects for the pair and incoming loops. A one-off 120-case output hash
(6 presets × 5 modes × 2 boxes × owned-moves on/off) was identical, and two
committed golden tests now pin a DPS and a survival party (picks, moves, DPS,
TDO and time-to-win). `npm run bench:engine` prints the box timings and every
mode; run it with `bun` to add the heap line. Twenty-five builds held at
3.49 MiB base and 6.9 MiB peak, with 8.6 KiB retained after forced collection:
the peak is transient candidate data, not a leak.

The catalogue is not in the entry either. `apps/mobile/assets/bundle.v1.json`
ships as its own content-hashed asset (a `?url` import in
`src/data/catalogue.web.ts`), next to a `bundle.v1-<hash>.json.br` twin from
`plugins/cataloguePayload.ts`. A host that serves precompressed variants answers
the JSON URL with `Content-Encoding: br`: 60.6 KiB on the wire against 83.3 KiB
gzipped, decoded natively by the browser. (Browsers have no brotli
`DecompressionStream`, so decoding in app code would need a wasm decoder bigger
than the saving.) The service worker precaches the JSON URL, so a repeat visit
fetches nothing; native keeps the JSON inlined in the Metro bundle.

Tabs start their chunk on press-down, and the shell warms both chunks while the
browser is idle (`preloadScreenChunk` / `warmScreenChunks` in
`screens/registry.web.tsx`). The chunk request starts ~84 ms after touch-down,
and an import of an already warmed chunk resolves in 0 ms. The registry does not
use `React.lazy`: that suspends on the first render even when the module is
already in memory, costing a fallback commit and a second render. The wrapper
keeps the evaluated module and renders the screen directly, so a warmed tab
mounts in one commit with no “Loading…” frame.

Measured on the 1.6 Mbps / 4× CPU profile, first open of More: with the service
worker precache populated and the shell idle, warm ~0.19 s median (161–445 ms
over three runs) against ~0.53 s with `React.lazy`; a not-yet-warmed chunk still
costs ~0.5 s (fetch from cache, evaluation and its fallback pass). With no
precache, warm/cold was ~0.26 s vs ~0.97 s, against ~0.55 s vs ~1.06 s before.
Native resolves the eager registry, where both preload hooks are no-ops.

The web build also emits `apps/mobile/dist/sw.js` (from `plugins/serviceWorker.ts`):
it precaches `index.html`, the catalogue JSON and the 14 app scripts (16 files) —
everything except the OCR runtime, the optional auth chunk and the `.br` host
variant — and answers navigations and those assets from cache. The auth chunk is
cached on first use instead, so a stored session can still restore offline. On the
same throttled profile the v1.1.1 release build reaches app-ready in
2.731 s and transfers 181.8 KiB of app JS plus the 65.7 KiB brotli catalogue on
the wire (65.4 KiB file); a repeat visit paints in 40 ms and reaches app-ready
in 299 ms with 0 KiB of app JS from the network. The worker registers only in the production web build, after `load`,
so it costs the first paint nothing and never caches the Vite dev server. A new
build changes the precache version, and the old cache is dropped on activate.

The browser OCR runtime is not in `public/`. It lives in
`apps/mobile/web/ocr` (10.9 MiB / 11.4 MB total): the SIMD LSTM core, the
scalar LSTM fallback for browsers without SIMD, the English and Japanese data
packs, and the Tesseract worker. Vite serves it from its `publicDir` in
development and copies it to `dist/ocr` for production, where the service worker
leaves it out of the precache. Expo copies a project's `public/` folder into a
native export, so keeping these files elsewhere means `expo export` contains no
OCR payload, and the repository-root `.easignore` excludes `apps/mobile/web/`
from EAS native/OTA uploads as well. This OCR serving path is the Vite web
harness; the `app.json` Expo web bundler is not the shipping web target. No EAS
project or archive exists in this workspace, so the EAS/OTA archive itself was
not inspected.

The split is web-only. `npx expo export --platform android` bundles the whole app
into one Hermes `.hbc` (about 3.6 MiB / 3.81 MB; 896 modules): Metro cannot split a release bundle, so
`import()` there defers evaluation rather than download. Native still resolves
`screens/registry.tsx` (eager), while the optional auth client resolves
`auth/loader.native.ts`, which installs the URL polyfill and loads the shared
client only when a stored session or the account screen needs it. Native still
carries Supabase Auth, PostgREST, Realtime and the URL polyfill in its `.hbc`.
Both builds replace the unused Supabase Storage and Functions SDKs with small
shims, and web skips the URL polyfill and the legacy regenerator-runtime shim
for tesseract.js. Replacing `expo-auth-session` with `expo-linking` saved 21
modules / ~52 KiB; the Supabase shims cut native HBC by 137.6 KB on Android.
Web resolves `screens/registry.web.tsx` (lazy), which keeps Expo's dev-server
async bundles — the path with a history of Android breakage — out of the
shipped app.

`npm run perf:native` gates the native bundle in CI. For both Android and iOS
it exports the release twice — once as Hermes bytecode and once as minified JS
with `--no-bytecode` — and fails if any artifact exceeds its 4.26 MB / 3.16 MB
budget. The v1.1.1 release (17 December 2026) measures Android
**4,246,775 B** HBC / **3,143,237 B** JS and iOS **4,234,047 B** /
**3,135,038 B**. The v1.1.0 release measured Android **4,249,681 B** HBC /
**3,148,774 B** JS and iOS **4,236,132 B** / **3,140,575 B**. The gate stays at
**4.26/3.16 MB** (raised from 4.22/3.10) with the measured artifacts plus ~10 KB jitter. The tree with evolution data
and previews before the version bump measured Android **4,249,104 B** HBC /
**3,148,025 B** JS and iOS **4,235,779 B** / **3,139,826 B**. The v1.1 local parity
pass measured Android 4,206,267 B HBC / 3,089,862 B JS and iOS 4,193,524 B /
3,081,663 B against 4.22/3.10. The v1.0.2 candidate exports measured
Android HBC **4,143,933 B** and JS **3,044,859 B**, iOS HBC **4,132,126 B** and
JS **3,036,664 B**; the tree after v1.0.2 measured Android **4,161,523 B** HBC /
**3,058,683 B** JS and iOS **4,148,608 B** / **3,050,488 B** against 4.18/3.07.
Treat a new native dependency as a cap decision, not a routine change. The gate was raised from
3.82/2.76 for the two social screens, then to 4.09/2.97, later to 4.22/3.06 for
the community relay, to 4.24/3.06 for the PLAN-100 wave 1 features (Quick Find
recents, no-result paths and the accessible UI fixes), and to 4.29/3.10 for box
history, alert rules and party share pages. The v1.0.2 candidate lowered it to
4.16/3.06 after shimming the unused Supabase SDKs. The check runs in the main CI
verify job, so a new dependency cannot silently become 13% of native JS.


`packages/data/out/meta.json` carries build time, per-source freshness and the
sample-rotation flag. `packages/data/scripts/ingest.ts` refreshes forms, moves,
names and rankings; the scheduled workflow uploads a bundle artifact and never
deploys on its own. When the bundle is older than six hours the app pauses live
countdowns and “you can beat it” claims; the cached rotation stays visible and
labelled as paused.

## Product boundaries

- **Free and complete:** unlimited scanning, box and dex, IVs and PvP ranks,
  the IV lab (every legal spread, rank, level, CP and build cost for any species,
  plus a rank lookup for any 0–15 IV spread), keep/trash with reasons, the full
  party builder with every lobby config, Today, raid rotation, cups, local
  JSON/CSV export, party share codes.
- **Pro, $3.99/mo or $24.99/yr:** box history and undo, power-up optimiser,
  party share pages, custom alert rules and cup team builder. Exactly five
  working rows and no later-phase promises. Manual backup/restore is free with
  a signed-in account; automatic background sync is not built and not sold.
  Billing is not connected in this build; Pro unlocks locally for evaluation.

Box history and undo is live in this tree as a local Pro feature. It keeps the
last 100 box changes (edits, power-ups, renames and transfers) in local
settings and can undo the newest change, including restoring a transferred
Pokémon. Free trainers see the Pro offer on Box. History is not uploaded in
cloud backups, is cleared by a cloud restore and **Delete everything**, and is
included in local JSON exports.

Custom alert rules and static party share pages are also live as local Pro
features. Alert rules watch bosses or weather-boosted types and show matches on
Today, using the bundled rotation and the manual weather setting; sample, stale
and manual-weather labels stay visible. Rules stay in local settings, are
excluded from manual cloud backups, clear on a cloud restore or **Delete
everything**, and appear in local JSON exports.
Party share pages copy or share a link to the existing read-only
`/party/<code>` web page. The link carries the party code, needs no account and
is not signed or expiring; the party code remains free. The link uses the
production site origin, so update `PUBLIC_PARTY_ORIGIN` if the domain changes.
- **Never:** queue priority, paywalled accuracy, paywalled scanning, a paywalled
  party builder, or ads during a live event.

No account is needed for the core loop. Optional Google sign-in adds a trainer
identity, dashboard and manual cloud backup; a manual cloud backup is the only
path that uploads box data, and only when the trainer taps it. Screenshots,
scans and the raid circle stay on the device unless the user exports them, and
cloud backup excludes them. Chat has its own project-relay disclosure when
Supabase is configured.
There is no game-server access anywhere in the code; the scanner is a local
pixel/text pipeline and never guesses an impossible CP/IV combination.

## What was verified

- **v1.1.1 release (17 December 2026):** tagged `v1.1.1` at `9b2f9c5` and
  deployed to the live site (`index-Co9ZtVNy.js`, service worker
  `3ac4d4015676`); [release](https://github.com/Bindles/trainer-companion/releases/tag/v1.1.1)
  published with `sbom.cdx.json`; CI `verify` (run 50178877927), security,
  CodeQL and release-SBOM (run 50178976149) passed, and `main` requires
  `verify`. Two moderate Dependabot alerts for transitive `minimatch` via
  `@expo/fingerprint` stay open with Dependabot PRs; preview and
  production passed the 24-check smoke on the first run, `/api/health` returned
  ok and `/blog` returned 200. The GitHub release carries `sbom.cdx.json`.
  Post-release main commit `7772257` makes the Today freshness test independent
  of the ingest date; the `data-refresh` dispatch run 50182061010 and CI `verify`
  run 50182055011 passed (uploaded `catalogue-bundle`). The release
  fixes the storage Retry race (`load()` sets loading before reloading), trims
  the Pro screen to five working rows and removes the four later-phase promises
  from the engine, tests, copy and free-tier audit. Post-release main commit
  `e3ce280` aligns the Account and Move sync copy with "not built and not sold",
  derives the About heading from `APP_VERSION` and adds a copy guard; typecheck
  and the copy tests pass. Release gate: typecheck
  exit 0; **734 tests / 103 files**; coverage **74.62% statements / 63.55%
  branches / 69.11% functions / 77.95% lines**; catalogue **90.7 / 100 KiB gzip**
  and **65.4 / 70 KiB brotli**; web budgets **9/9** at **445.9 / 448 KiB** gzip
  (largest chunk 181.6 KiB); native **4/4** at Android **4,246,775 B** HBC /
  **3,143,237 B** JS and iOS **4,234,047 B** / **3,135,038 B**; startup **9/9**
  (cold 348 ms paint / 2,731 ms app-ready, repeat 40 / 299 ms, 181.8 KiB
  startup JS, 251.9 KiB total); fresh E2E **13/13**, routes **37/37**, offline
  **8/8**, two-tab **10/10**, OCR **3/3**, Supabase shims **2/2**, free-tier
  **13/13**, secret scan clean (242 files), accessibility pass in EN/JA at
  320/420 px (2,444 44 px warnings, no WCAG AA failure). Local backup/restore
  and web-cache rollback drills passed on 17 December. Live startup passed 7 of
  8 checks (catalogue 92.3–92.5 KiB gzip on the wire); cold app-ready was
  2,622–2,681 ms and repeat 303–316 ms. Settings → About was checked in the
  live browser in English and Japanese on 17 December 2026 with no console
  errors; screenshots were not refreshed and the wider UI was not visually
  reviewed. Hashes and live numbers are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).
- **v1.1.0 release (17 December 2026):** tagged `v1.1.0` at `d4d83c3` and deployed to the
  live site (`index-BAe6rBN1.js`, service worker `41f1c24c1474`); preview and
  production passed the 24-check smoke (production after a cached old shell
  refreshed) and `/blog` returned 200 with the v1.1.0 post. It ships the Roadmap 1.0 parity pass: local-first raid groups on
  Meetups, DM rooms from Trainer Network, per-catch SVG cards and a local catch
  feed, five-colour favourite marks, a Box Marked facet and a two-Pokémon
  compare view. The catalogue carries buddy distance, gender ratio and GO
  evolution branches from PokeMiners and PokeAPI; Dex entries show the evolution
  family tree with L40 CP and requirement labels, and owned Pokémon show an
  evolution CP preview at the same level and IVs. Quest templates add Buddy
  hearts, treats, Incense, type catches/defeats, raid and Max Battle wins and
  Excellent Throws. Zygarde Cells and all 16 item/lure codes have EN/JA labels;
  unknown item codes fail fixture extraction and bundle validation. Zygarde,
  Minior and Oricorio aliases keep their primary Dex forms connected, and
  alternate forms inherit buddy/gender traits. The release gate passed:
  typecheck exit 0; **734 tests / 103 files**; coverage **74.61% statements /
  63.56% branches / 69.08% functions / 77.96% lines** against the 74/62/67/77
  floor; catalogue **90.7 / 100 KiB gzip** and **65.4 / 70 KiB brotli**; web
  budgets **9/9** at **446.6 / 448 KiB** gzip (largest chunk 183.2 KiB; cap
  raised from 444 to 448 for the 1.1.0 blog post in the lazy rest chunk);
  native **4/4** at Android **4,249,681 B** HBC / **3,148,774 B** JS and iOS
  **4,236,132 B** / **3,140,575 B** against the **4.26/3.16 MB** caps (measured
  artifacts plus ~10 KB jitter); startup **9/9** (cold 368 ms first paint /
  2,519 ms app-ready, repeat 44 / 332 ms, 183.4 KiB startup JS and 253.6 KiB
  total). Browser gates: fresh E2E **13/13**, routes **37/37**, offline **8/8**,
  two-tab **10/10**, browser OCR **3/3**, Supabase shims **2/2**, free-tier
  audit **13/13**, client secret scan clean (242 files), admin static build
  exit 0, and accessibility pass in EN/JA at 320/420 px including the Dex
  evolution tree and v1.1 parity states (2,444 44 px warnings, no WCAG AA
  failure). Live startup passed 7 of 8 checks (host serves compressed catalogue
  JSON at 92.4–92.6 KiB, not the 65.4 KiB `.br` twin); cold app-ready was
  2,623–2,668 ms and repeat 302–367 ms. Screenshots were not refreshed and the
  UI was not visually reviewed. Deploy hashes and live numbers are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).
- **v1.0.2 release (17 December 2026):** tagged `v1.0.2` at `7b1ce74` and
  deployed to the live site (`index-BNIfWOMz.js`, service worker
  `55045806f14e`); preview and production each passed the 24-check smoke and
  `/blog` returned 200. The 16 December release gate passed: typecheck exit 0;
  **669 tests / 91 files**; coverage **75.16%
  statements / 63.74% branches / 69.16% functions / 78.32% lines** against the
  74/62/67/77 floor; web budgets **9/9** at 430.7 / 436 KiB gzip (largest chunk
  181.3 KiB); startup **9/9** (cold 336 ms first paint / 2,317 ms app-ready,
  repeat 40 / 275 ms, 181.5 KiB startup JS and 246.8 KiB total); native **4/4**
  at Android 4,143,933 B HBC / 3,044,859 B JS and iOS 4,132,126 B / 3,036,664 B
  against 4.16/3.06 MB caps; free-tier audit **13/13**; admin validation and Next build, web build,
  offline/error **8/8**, route matrix **37/37**, fresh-install E2E **13/13**,
  two-tab storage **10/10**, browser OCR **3/3**, Supabase shim smoke **2/2**,
  client secret scan clean, and accessibility pass in EN/JA at 320/420 px
  covering the Pro screen, read-only party page, free/Pro party share, Quick
  Find (initial and no results), First run (steps 1–3), Scan modal (auto, pick,
  confirm, saved), party invite modal (valid and invalid code, Escape close,
  URL restore, preset import), Box rename form (all and selected scope, Apply),
  Pro box history (Box/Pokémon, expanded, undo, single, hidden, empty),
  Today alert rules (list, picker, add, remove, empty), boss lobby Advanced,
  raid top counters and Hunt Board row states, event reminder, catch-check
  weather and customize switch labels and 24 px web targets. The raid
  top-counters button now exposes `aria-expanded`. The party invite modal now
  has dialog semantics, focus trap and Escape close; the IV stepper buttons have
  readable labels; the rename close, bulk-rename text actions and Quick Find
  clear buttons meet the 44 px target; and the Scan modal On/Off chips have
  clear labels. The customize and chat-room quick-reaction buttons now have
  localized text labels. A static
  copy test checks every `tr` call plus the Pro rows and release notes.
- **Custom alert rules and party share pages (15 December 2026):** typecheck
  exit 0; **665 tests / 90 files**; coverage **75.2% statements / 63.72%
  branches / 69.18% functions / 78.37% lines** against the 74/62/67/77 floor;
  web budgets **9/9** at 450.5 / 452 KiB gzip (largest chunk 197.5 KiB);
  free-tier audit **13/13**; offline/error gate **8/8**; route matrix **37/37**;
  accessibility pass in EN/JA at 320/420 px. Native budget gate **4/4**:
  Android 4,280,300 B HBC / 3,086,412 B JS and iOS 4,262,183 B / 3,078,217 B
  against the 4.29/3.10 MB caps. The web JS budget rose from 449 to 452 KiB and the
  native caps from 4.24/3.06 to 4.29/3.10 MB. Alert rules are covered by model,
  settings, backup, wipe and card-state tests; the party link is covered by
  helper and Raid Hub screen tests.
- **Box history and undo (15 December 2026):** Pro box history and undo is
  built locally. Typecheck exit 0; **644 tests / 87 files**; coverage **74.7%
  statements / 63.3% branches / 68.5% functions / 77.8% lines** against the
  74/62/67/77 floor; web budgets **9/9** at 447.9 / 449 KiB gzip; free-tier
  audit **13/13**; offline/error gate **8/8**; route matrix **37/37**;
  accessibility pass in EN/JA at 320/420 px. The web JS budget rose from 446 to
  449 KiB for the history store and cards.
- **Finish-line pass (14 December 2026):** typecheck exit 0; **593 tests / 82
  files**; coverage **75.6% statements / 63.9% branches / 68.9% functions /
  78.4% lines** against the 74/62/67/77 floor; web budgets **9/9** at 445.0 /
  446 KiB gzip; route matrix **37/37** initial load and reload; accessibility
  pass in EN/JA at 320/420 px; offline/error gate **8/8** (six core routes
  offline, catalogue failure and retry). The support export, decoder fuzz,
  coverage floor, architecture records and the finish-line section in
  [`ROADMAP.md`](ROADMAP.md#finish-line) are new. `FINISH.md` stays at 8/13:
  the remaining five cards need a licence decision, a Supabase project, real
  devices, the OCR screens or signing access.
- **v1.0.1 deploy (14 December 2026, 19:52 UTC):** typecheck exit 0 and the
  moderation test passed locally for the bump. The bump changes the version
  string and the notes only, so the wave-1 gate results below still cover the
  code. `check-budgets` passed **9/9** at 437.2 KiB on 14 December. The `ci`,
  security, CodeQL and native workflows are green on `18ad8e1`. Live startup was
  measured at 1.6 Mbps; the numbers are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy). The preview deploy
  passed **24/24**, then the live site **24/24**. The live
  head carries the 1200×630 card from the site's own origin (`?v=5fb020e0`),
  the card returns 200 `image/png` to a crawler, `/api/health` answers
  `trainer-companion`, and `/dex/25` returns 200. Settings → About on the live
  site shows **1.0.1 · December 2026** and the new notification note at 390 px,
  with no console error and no horizontal overflow. Artifact hashes, the
  service-worker version and the rollback path are in
  [`docs/OPERATIONS.md`](docs/OPERATIONS.md#last-deploy).
- **v1.0.0 gate run (13 December 2026):** typecheck exit 0; **542 tests in 76
  files**; free-tier audit **13/13**; admin and web builds; native **4/4**; web
  budgets **9/9** at 435.6 KiB; startup **9/9**; web E2E **13/13**; two-tab
  storage **10/10**; production smoke **24/24** after the web deploy. One local
  commit and tag `v1.0.0`; pushed to the public repository after the release.
- **PLAN-100 wave 1 (13 December 2026; live since 14 December):** typecheck exit 0;
  **572 tests in 78 files**; free-tier **13/13**; web **9/9** at 438.2 KiB;
  startup **9/9** (cold 316 ms paint / 2,338 ms app-ready, repeat 40 / 286);
  native **4/4** at 4,228,994 B Android HBC / 4,215,867 B iOS HBC against the
  4.24/3.06 cap; web E2E **13/13**; two-tab **10/10**; accessibility, 36-route
  reload and client-secret gates green. CI is green on `main`; the native
  workflow compiles Android and the iOS simulator, including the Auto IV
  extension.
- 572 offline tests across 78 files, including known CP values, OCR text/bar sampling,
  2,000-box party p95 against a 150 ms gate (timing-sensitive on a loaded
  machine), 1,000 share-code round trips, a real six-Pokémon party
  with the longest live form/move ids under the 400-character SMS limit, PvP rank
  sanity (Azumarill `0/15/15` at L45.5), triage guardrails, OAuth callback parsing,
  profile mapping, UTF-8-safe secure-storage chunking, interrupted-write cleanup,
  unread counting, per-room read markers, archived-room sectioning, card builders,
  room-list card previews, live message/room/card merges, deterministic code-room
  mapping, applying a host code-sync, rejecting unknown-room relay messages,
  invite parsing (bare code, full invite, `/join` link, 12-digit trainer code),
  lobby member/ready/status merges, idempotent lobby join/ready intents (a
  replayed delta cannot toggle a member out), relay validation of the new card
  fields and the optional Team Up room code, account-profile seeding that never
  overwrites an edited name or handle and waits for the saved settings to load,
  raid-circle sanitising and favourites, meetup date parsing/RSVP/sorting/caps
  and invite text, Team Up lobby filters/deduplication, backup stripping and
  restore preservation of the local circle and plans, the recent-message
  handshake window, cup-meta
  resolution, distinct team roles, shared-weakness thresholds, species-clause
  team planning, dust ceilings, and saved cup-team sanitising.
- Scanner coverage: bar quantisation/noise, iOS and Japanese tokens,
  impossible-combination rejection, repair when bars are missing, detail-screen
  refusal, a 30-screenshot resumable batch, and a source scan for network imports.
- Browser OCR battle test: 60 generated screens from 750×1334 to 1440×3200,
  both layouts, JPEG/blur/low contrast. CP, species, IVs and savable were **100%**
  (60/60); p50 **112 ms**, p95 **147 ms**.
- OCR text normalisation (euro/GP → CP), CP range parsing, 240-sample
  colour-aware bar sampling (dim saturated fill recovery and a one-hot-pixel
  guard), the tiny CP-strip digit classifier (98.63% Noto Sans, 98.82%
  Montserrat, 99.80% Open Sans cross-font held-out accuracy), automatic
  language switching, HTTPS profile caching/downgrade rejection, the bounded
  failure queue/export, calibration threshold recommendations with a
  reliability curve, the cloud backup codec/client merge, OAuth cancellation
  handling, the serialized repository write lock, and the portable-only restore path
  that leaves a full local scan/chat window and entitlement intact. Four opt-in
  local Supabase integration tests additionally exercise RLS, two-user isolation,
  backup/restore and global sign-out against real Auth/PostgREST/Postgres.
- Web OCR payload audit: 11,427,007 bytes across two LSTM cores, two language
  packs and the worker (down from 29 MB). Chromium loaded only
  `tesseract-core-simd-lstm.wasm.js`; forcing SIMD validation off loaded only
  `tesseract-core-lstm.wasm.js`. Both runs completed recognition with no page
  errors. An Android `expo export` contained only the Hermes bundle and
  metadata, with no OCR, Tesseract or language-pack files, and the no-env web
  build opens Account directly on the local dashboard.
- **Browser OCR after the shim drop (16 December 2026):** **3/3** in
  `npm run e2e:ocr`. Chromium loaded the built lazy OCR chunk and the local
  Tesseract worker, SIMD LSTM core and English pack; it read a synthetic
  Garchomp appraisal at CP 3937 and returned both layout variants. The real
  Scan screen then imported the same PNG and saved the Pokémon with IVs
  15/14/13 and CP 3937 to the Box. No page or console error occurred, and no
  `/ocr/*` request failed.
- **Supabase shim runtime smoke (16 December 2026):** **2/2** in
  `npm run smoke:supabase-shims`. The real `createClient` bundled with the shim
  files selected by the real Vite and Metro configs: web ESM and native CJS. On
  both sets the auth client read an empty stored session, subscribed to auth
  state and built a PKCE Google OAuth URL; the account-less relay client built
  the expected `wss://` Realtime URL and bound a broadcast channel. The bundle
  check confirmed the real Storage and Functions SDKs were not included, and
  no network call ran.
- Native bundle gate: `npm run perf:native` exported Android **4,249,681-byte**
  HBC / **3,148,774-byte** JS and iOS **4,236,132-byte** HBC /
  **3,140,575-byte** JS on the v1.1.0 release, inside 4.26/3.16 MB with about
  10 KB of jitter room. The v1.0.2 candidate was 4,143,933 / 3,044,859 B
  (Android) and 4,132,126 / 3,036,664 B (iOS) at 4.16/3.06 MB; the code raised
  the gate to 4.18/3.07 MB, the v1.1 local parity pass to 4.22/3.10 MB, and
  evolution data and preview UI to 4.26/3.16 MB. A synthetic increase in either
  artifact failed as expected.
- Quick Find: 21 tests (14 ranking tests over the real bundle — English and
  Japanese names, dex numbers, exact-over-prefix ordering, multi-word forms,
  species de-duplication, raid/event results, limits and no-match — and 7
  destination mappings), plus 14 route-path/deep-link round-trip tests and a
  browser pass:
  ⌘K opened it from a boss page, typing `pikachu` returned the species, its
  tier-1 raid and the Spotlight Hour, ArrowDown moved, Enter opened the raid,
  Esc closed, and the URL stayed on `/boss/...` instead of being rewritten to
  the tab root. A modal opened from a linked route restores that route's URL on
  close; an in-session screen restores its tab root (never `/`).
- First-run checklist: three progress tests plus a browser pass showing the
  derived 1/3 state (the demo box counts as a scan) and a persisted Hide. Quick
  Find is in the Today, Dex, Raids, Battle and More headers; Box keeps its own
  collection search and Chat its room-code search, so those headers stay
  uncrowded at 320 px.
- Shell error boundary: a screen render error now shows a selectable message
  and a Try again reset instead of a blank page. The boundary itself was not
  triggered in the browser pass.
- Trainer Network, Meetups and the Team Up board: 22 model/screen tests (14
  community and 8 screen tests) cover the circle cap/favourites/add, meetup
  parsing/RSVP/invite/edit validation, restore preservation, live board
  status/full/TTL, reload-owned listings and room-code relay validation. The
  browser pass at 390 px and
  320 px in English and Japanese added and pinned a trainer, created, edited and
  RSVP'd to a meetup, opened its poll room, hosted and published a lobby, joined
  it, marked it complete (the board row disappeared), withdrew a listing, and
  checked the Today next-meetup card, 44×44 chat action target, no nested
  controls and More rows, with no horizontal overflow. Web JS measured
  438.2/440 KiB gzip with 9/9 budgets passing. The optional relay setup is
  covered by 9 validation tests, 5 two-client board/room/meetup/status tests, 3
  provider republish tests (full/started/done), 4 quota tests, 4 device
  preference tests and one real two-client WebSocket test against a local
  Realtime protocol server; a hosted project and two physical devices remain the
  manual check. No hosted community endpoint is configured in this workspace.
- Field Kit and event checklists: 8 model tests and 15 Field Kit screen tests
  cover auto-completed catches, Hunt Board hunts, manual checks, the 400-key
  cap, stale/offline status and backup stripping. The deployed preview rendered
  the checklist, kept a manual check across a reload, and matched Today's two
  LIVE PAUSED / two UPCOMING statuses. At that earlier gate, web JS stayed at
  398.5/400 KiB gzip with
  9/9 budgets passing.
- Follow-up delivery: 69 new model and script tests cover local metrics
gating/bounds/clear, the device wipe, quiet-hours and daily-reset rules, the account lifecycle
steps and mailto, moderation sanitising/filtering/report text, move-file
validation, SVG/ICS escaping and folding, and the production smoke checks.
Typecheck and the production web build passed; the smoke script covers 18 SPA
routes plus health, asset, service-worker and session checks against a fake
server. The v1.0.0 web deploy passed all 24 checks, including `/friends`,
`/meetups`, `/relay` and `/move`; the earlier 8 December deploy passed 23 of 24
because it did not have `/move`.
The Settings, Move and Chat safety screens were viewed in the web harness at
800 px. Deleting all local data removed the metrics row and left the usage
switch off after a reload.
- Bundle validation: every form/move/boss/event/cup reference resolves.
- Mobile typecheck and Vite production build; admin typecheck and static export.
- Free-tier audit: five Pro rows, no paywall in scanning or the party builder,
  local export unconditional.

## What was not verified

- **The Supabase Storage/Functions shims and the split auth loader were not
  exercised against a hosted Supabase project.** `npm run smoke:supabase-shims`
  now loads both shim sets with `createClient` and checks auth and relay client
  setup locally without network. Live sign-in, cloud backup and relay with the
  new shims still need a hosted project.
- **A human tap on the deployed event checklist was not observed.** The preview
  automation delivered no pointer or key events, so interaction was driven with
  DOM clicks; the handler, persistence, filters, collapse state and
  accessibility attributes were verified, but a real finger tap and a
  screen-reader pass are still worth doing.
- **Native OCR and Auto IV have not run on a physical device here.** Public CI
  compiles Android and the iOS simulator, including the Auto IV extension.
  Tier 2 profile refresh, failure capture and calibration were unit-tested with
  in-memory storage and fake HTTP responses; no real profile endpoint or
  labelled real-device calibration run exists here.
  Swift/Kotlin source and the Expo module contract are present; the M1 accuracy
  gate still needs 200 real screenshots (100/platform, 50 EN + 50 JA). The iOS
  Broadcast Upload Extension target is generated by the prebuild plugin and was
  structurally validated against a clean generated Xcode project; App Group
  signing still needs Xcode/EAS. The browser path uses the real local Tesseract
  model and a synthetic-trained CP digit classifier; the deterministic sample
  scan is optional. The classifier has no real Pokémon GO CP-strip corpus, so the
  200-screenshot gate still covers it. No real notification banner was
  exercised.
- **Hosted Supabase, provider sign-in and the cross-device relay were not
  exercised live.** A local Supabase-compatible stack did run the real Auth,
  PostgREST and Postgres migration: the opt-in suite proves anon denial,
  two-user RLS isolation, cross-owner insert/delete rejection, the five-row
  trigger, backup upload/download/restore and global refresh-token revocation.
  Google/Apple/GitHub OAuth, the PKCE redirect, a hosted project, the project
  Realtime channel and a real two-device host/join still need live credentials
  and a second device. The community-relay path has no deployed endpoint here;
  setting its two public build values is still required.
- **Store billing was not tested.** RevenueCat keys and sandbox purchases are
  not configured; Pro can be unlocked locally in this build for evaluation.
- **Device performance was measured on Node, not a phone.** The 50.7 ms figure
  is the engine on this workspace, not an M0 device trace.
- **The PvP planner is built on that projection.** Coverage, hard losses,
  threat answers, suggested lead/safe-swap/closer roles and shared-weakness
  pressure all come from the same effective-damage × effective-HP estimate, not
  from turn simulation or shield logic. Roles are labelled suggestions, and the
  permanent type chart is used for weakness pressure. Saved cup teams are
  device-local settings rows, not synced.
- **Weather is manual.** The device-weather setting is present but no provider is
  configured; no live weather is claimed.
- **The boss/event/cup rotation is sample data.** It is labelled in the app and
  is not presented as a live feed. Remote bundle refresh and a live rotation feed
  are not built; adding them needs a licensed source (PLAN-100 H1).
- **Live OAuth was not exercised.** No hosted Supabase project, provider
  credentials or redirect URL configuration exists in this workspace. The
  account gate, the local preview dashboard, callback/profile unit tests and the
  local Supabase authentication/RLS suite were checked, but a real
  Google/Apple/GitHub round trip still needs provider setup. The no-env Account
  fallback and configured gate routing are unit-tested and browser-checked.
- **The EAS archive/OTA update was not produced.** `apps/mobile/eas.json` has
  development, preview and production profiles, but there is no EAS project
  link, build archive or published Update. The repository-root `.easignore`
  excludes `apps/mobile/web/`, and a fresh Android `expo export` contains only
  the Hermes bundle and metadata, but a real EAS Build archive and Update were
  not
  inspected.
- **Social discovery was exercised in one browser profile, not across two
devices.** The Team Up board, meetup room and poll were driven through the same
  local room/relay path; no Supabase project is configured here, so both said
  local-only. Cross-device board discovery, a real two-device meetup room,
  reporting/blocking across two devices and a real scheduled notification were
  not run. Report and block are local-device features; no moderation server
exists.
- **The new delivery controls were not all exercised on a device.** The
  Settings, Move to a new phone and Chat safety screens were viewed in the web
  harness at 800 px. The report/block actions, the share download, the Team Up
  host actions and the usage-count toggle were not clicked. The trainer and
  meetup SVGs were rendered to PNG and inspected; a native share sheet, a real
  calendar import, a native daily-reset notification banner and a two-device
  relay test were not observed. The 6-hour production smoke workflow runs on
  GitHub; its scheduled runs are green since 15 December 2026.
- **Chat live delivery and cross-device codes were exercised in one browser, including
  a synthetic `BroadcastChannel` peer.** That verified host `code-sync` application,
  placeholder precedence, known-room delivery and rejection of unknown-room relay
  messages. Two tabs were also driven as two trainers with separate stores: one
  hosted with **Host now**, the other joined by `/join/<code>`, joined the team and
  marked ready, then reloaded on the same code. The host card listed the joiner as
  joined and ready, and the reloaded tab reopened the room with its lobby state
  intact. Joining opens the room before copying the host’s code, because a tab
  without focus can leave `navigator.clipboard.writeText` pending. No Supabase
  project, keys or second device exist here, so the cloud Realtime transport and a
  real two-device join were not run. The relay is project-wide/public and has no
  moderation or end-to-end encryption.
- **No automatic cloud sync.** Manual account backup and restore are
  implemented in code and covered by codec/client tests plus the opt-in local
  Supabase suite. The hosted Supabase path has not run. Automatic background
  sync and signed, expiring party pages are not built and not sold; adding them
  needs a hosted service. The code does not pretend they are connected. The shipped party share page is a static
  link to the existing read-only `/party/<code>` web route; no device share sheet
  or physical-device link open was observed here.
- The headless startup trace ran against the production build in Chromium. At
  the v1.0.0 tag it was 452 ms first paint, 191.8 KiB startup JS, 256.3 KiB
  including the catalogue and 2,580 ms app-ready. The v1.0.2 release is 336 ms,
  181.5 KiB, 246.8 KiB and 2,317 ms, with a 40 ms / 275 ms repeat and no app JS
  from the network. The v1.1.0 release is 368 ms, 183.4 KiB, 253.6 KiB and
  2,519 ms, with a 44 ms / 332 ms repeat and no app JS from the network. The
  v1.1.1 release is 348 ms, 181.8 KiB, 251.9 KiB and 2,731 ms, with a 40 ms /
  299 ms repeat and no app JS from the network. Native device behavior (Metro
  bundle, deep links, push) is still unverified.
- The preview was rendered and screens were inspected in the cloud browser; not
  every control was clicked. The Quick Find modal, Start here card and new
  header search actions were checked in the web build only, not on a device. The native app bundles through Metro
  (`npx expo export --platform android`, release and dev), but no device or
  simulator run and no native deep-link callback was produced.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Build bundle, run the offline engine/scanner/mobile tests |
| `npm run test:supabase` | Opt-in local Supabase integration suite (see `infra/supabase`) |
| `npm run typecheck` | All packages and apps |
| `npm run build:bundle` | Rebuild `packages/data/out` and copy to mobile/admin |
| `npm run build:auto-pack` | Regenerate the native Auto IV solver pack |
| `npm run ingest` | Fetch upstream fixtures (network) |
| `npm run bench:engine` | Party-build benchmark and Rust-trigger verdict |
| `npm run perf:budget` | Enforce web JS, catalogue, engine and startup budgets (after `npm test` and `web:build`) |
| `npm run perf:native` | Export the Android and iOS HBC and no-bytecode JS and enforce their native size ceilings |
| `npm run perf:startup` | Measure cold and repeat startup in headless Chromium (part of `perf:budget`) |
| `npm run e2e` | Fresh-install browser checks in Chromium: onboarding, Quick Find, tab URLs, an invalid invite, no horizontal scroll at 320 px (after `web:build`) |
| `npm run e2e:tabs` | Two-tab Chromium check of the real web repository: stale writes, per-tab dirty fallbacks and newer-fallback recovery |
| `npm run e2e:ocr` | Production build browser OCR check: built lazy OCR chunk with local Tesseract assets, real Scan screen import and Box save (after `web:build`; needs Chromium) |
| `npm run smoke:supabase-shims` | Runtime check of the web ESM and native CJS Supabase shims with `createClient`: auth session/PKCE OAuth URL and relay channel setup, no network |
| `bun run screenshots` | Capture `docs/screenshots/*.png` from the real web build (after `web:build`; needs Chromium) |
| `npm run e2e:browserless` | The same checks on happy-dom, for hosts without Chromium; the 320 px scroll check reports as skipped because there is no layout engine. Without Chromium, plain `npm run e2e` exits 1 rather than reporting a pass |
| `/ocr-bench.html` in the Vite harness | Local OCR accuracy gate with labels and per-field confusion |
| `npm run audit:free` | Free-tier/Pro-boundary audit |
| `npm run migrations:write` | Regenerate `infra/migrations` from the app schema |
| `npm --workspace @pt/mobile run web` | Vite preview harness |
| `npm --workspace @pt/mobile exec expo export -- --platform android` | Bundle the native app through Metro (release; add `--dev` for a dev bundle) |
| `npm --workspace @pt/admin run dev` | Admin data console |

## Project policies

- [Documentation index](docs/README.md) — performance, threat model, data map, operations, release and store records.
- [Security policy](SECURITY.md) — private reporting, scope and the public relay boundary.
- [Contributing](CONTRIBUTING.md) — setup, gates, tests and review rules.
- [Code of conduct](CODE_OF_CONDUCT.md) — Contributor Covenant 2.1 and a private report path.
- [Status](docs/STATUS.md) — current release, service state, known limits and how to check.
- [Support](SUPPORT.md) — recovery, exports, FAQ and what to include in a bug report.
- [Privacy and data map](PRIVACY.md) — what stays on the device and what can leave it.
- [Threat model](docs/THREAT_MODEL.md) — assets, trust boundaries and residual risks.
- [Architecture](docs/ARCHITECTURE.md) — module map, data flow, trust boundaries and three ADRs.
- [Performance](docs/PERFORMANCE.md) — why the 7× / 4× target is not reachable yet, and the Quick Find cache result.

## Licence and data attribution

Code in this repository is provided for the project. Pokémon and Pokémon
character names are trademarks of their respective owners. PvPoke, PokeMiners
and PokeAPI data remain subject to their own terms; the bundle records source
labels and fetch times so attribution and freshness stay visible.

# Data map — Trainer Companion v1.1.1

Status: **verified against the code through 17 December 2026**. The base
verification was on 13 December 2026 (commit `87f339a` plus the wave-1 Quick
Find recents and recovery-copy wipe). Later checks covered the `v1.0.1` and
`v1.0.2` releases (version bumps, notification settings button, Pro box history
and alert rules, static party share pages, EN/JA copy test, Supabase
Storage/Functions shims and the web-only URL polyfill and regenerator-runtime
shim) and the **v1.1.0** release. For v1.1.0 that covers raid flares (settings
`flare`, local-only, cleared on restore and wipe), raid groups (settings
`groups`, local-only, excluded from cloud backups and kept on a cloud restore),
catch posts (settings `catchPosts`, local-only, excluded from cloud backups and
kept on a cloud restore), favourite marks (settings `favouriteMarks`, portable
with cloud backup and local JSON export), `dm` rooms (ordinary chat rooms),
purification preview, Dex max CP and Catch Check HP/level fields. It also covers
the evolution catalogue data: buddy distance and GO evolution branches and quest
templates from the committed PokeMiners fixture, and gender ratios from the
PokeAPI species CSV. Those fields ship inside the bundled catalogue, store no
trainer data and add no network or storage path; snapshot metadata lists
`pokeapi-species` as a separate source and counts the evolution rows. No new
network path was added, and the v1.1.0 version bump, release notes and blog post
do not change the data flows below. The **v1.1.1** check confirmed the same stores
and egress: it fixes a storage retry race, removes four later-phase Pro labels
from the engine/UI, fixes a release SBOM and changes no stored field or data
flow. This map covers the shipping
app, the web build and the optional Supabase project. It is a factual
engineering map, not a legal document. `PRIVACY.md` turns it into user-facing language;
`docs/STORE_READINESS.md` maps it to store labels.

**"Leaves device"** means an app-initiated network request in this build. It does
not include the operating system's own device backup, a file the user chooses to
share, or a screenshot the user selects (that image is read in memory and not
uploaded). Host and Supabase logs are outside the app's control; they are listed
where they can exist.

## Where data lives

| Data class | What it contains | Native storage | Web storage | Leaves device? | Recipient | Retention / limit | Delete path | Local JSON export | Cloud backup |
|---|---|---|---|---|---|---|---|---|---|
| Box | Species/form, CP, IVs, level, moves, flags (shiny, lucky, shadow, etc.), tags, notes, caught time, `thumbnailUri` | SQLite `user.db` (`pokemon`, `pokemon_tag`, `tag`) | IndexedDB `trainer-companion` (`part:box`) | No | — | Until deleted; no automatic cap found | Delete a Pokémon, or **Delete everything** | Yes | Yes; `thumbnailUri` is stripped |
| Box history (Pro) | Before/after snapshots of the last 100 edits, power-ups, renames and transfers; includes transferred Pokémon, up to **5,000** snapshots in total (older entries share a **2,000**-snapshot budget) | Settings (`app_meta` key `settings`, field `boxHistory`) | IndexedDB `trainer-companion` (`part:settings`, field `boxHistory`) | No | — | Last **100** entries; older entries drop whole when the budget fills | Undo removes an entry; cloud restore clears it; **Delete everything** | Yes (inside `settings`) | No; stripped and cleared on restore |
| Alert rules (Pro) | Boss or weather-boost rule target (`formId` or type) and timestamps, unlimited; checked on Today from the bundle and manual weather | Settings (`app_meta` key `settings`, field `alertRules`) | IndexedDB `trainer-companion` (`part:settings`, field `alertRules`) | No | — | Unlimited valid rules; duplicate targets and ids dropped; no background checks | Remove a rule, cloud restore clears them, or **Delete everything** | Yes (inside `settings`) | No; stripped and cleared on restore |
| Saved parties | Party name, boss, lobby config, six slots, DPS/TDO estimates, dust | SQLite `party` | IndexedDB `part:parties` | No | — | Until deleted; no automatic cap found | Delete a party, or **Delete everything** | Yes | Yes |
| Scan history | OCR result, CP/IV confidence, status, raw OCR text, screen profile id, platform, time | SQLite `scan` | IndexedDB `part:scans` | No | — | Last **500** scans | **Delete everything** (no per-scan delete found) | Yes | No |
| Chat | Rooms, messages, reactions, raid/trade/poll cards, read markers, pins, mutes | SQLite `chat_room`, `chat_message` | IndexedDB `part:chat`, `part:chat-order`, one record per message | Only while a relay is configured; live frames | Supabase Realtime project (community relay or bring-your-own) | Last **1,200** messages; rooms until deleted | **Delete everything**; the welcome room is recreated | Yes | No |
| Trainer circle | Names, 12-digit trainer codes, team, notes, favourites, last room | Settings (`social.friends`) | IndexedDB `settings` | No (a trainer card or Copy code leaves only when the user taps; a group invite can include member names when copied) | — | **100** entries | Remove a friend, or **Delete everything** | Yes (inside `settings`) | No |
| Meetups | Title, place, local date/time, capacity, notes, RSVP, reminder, room/poll link | Settings (`meetups`) | IndexedDB `settings` | Room title/topic and RSVP poll travel over the relay when a room is opened | Supabase Realtime project | **30** plans; until deleted | Delete a plan, or **Delete everything** | Yes (inside `settings`) | No |
| Raid flare | Boss id/name/form, room code, lit time and fixed 15-minute expiry | Settings (`flare`) | IndexedDB `settings` | The flare chat room title, code and messages travel over the relay when a relay is set up | Supabase Realtime project | Until replaced or cleared; expiry capped at 15 minutes | Put out, replace with a new flare, cloud restore clears it, or **Delete everything** | Yes (inside `settings`) | No; stripped and cleared on restore |
| Raid groups | Group name, home base, optional note, up to 20 circle member codes, linked room id/code, timestamps | Settings (`groups`) | IndexedDB `settings` | Room title, topic and messages travel over the relay when a group room is opened; Copy invite puts the group name, home base, host, note, member names and room code on the clipboard | Supabase Realtime project; OS clipboard on Copy invite | **12** groups; until deleted | Delete a group, cloud restore keeps local groups, or **Delete everything** | Yes (inside `settings`) | No; stripped and kept local on restore |
| Catch posts | Snapshot of a Box Pokémon (species/form, CP, IVs, level, flags, moves, trainer name, time) for the local feed | Settings (`catchPosts`) | IndexedDB `settings` | No; only a share card the trainer explicitly sends leaves the device | — | **30** posts; until removed | Remove from feed, cloud restore keeps local posts, or **Delete everything** | Yes (inside `settings`) | No; stripped and kept local on restore |
| Favourite marks | Five-colour mark (red, blue, green, yellow, purple) per Box Pokémon id | Settings (`favouriteMarks`) | IndexedDB `settings` | Only in a manual cloud backup | Supabase `trainer_backups` | Up to **5,000** valid entries; no network | Clear the mark, cloud restore replaces with backup marks, or **Delete everything** | Yes (inside `settings`) | Yes, travels with the collection |
| Hunts and event checklists | Hunt targets, found flags, manual checklist keys | Settings (`hunts`, `eventChecklistDone`) | IndexedDB `settings` | No | — | Bounded sanitised lists (hunts; checklist max **400** keys) | Change the list, or **Delete everything** | Yes (inside `settings`) | No |
| Settings and own trainer profile | Language, units, weather, preset, notifications/quiet hours, dust budget, metrics opt-in, onboarding/disclaimer, Pro trial timestamp, Pro alert rules, active raid flare, raid groups, catch posts, favourite marks, own name/handle/trainer code/team/level/bio/favourite type/avatar accent, chat prefs, saved cup teams, auto-scan, OCR prefs, naming | SQLite `app_meta` (`settings`) | IndexedDB `settings` | Only the portable part when the user taps **Back up now** | Supabase `trainer_backups` | Until changed or deleted | Settings reset by **Delete everything** (language kept) | Yes | Yes, except friends, hunts, checklist keys, meetups, `groups`, `catchPosts`, `boxHistory` (forced empty), `alertRules` (forced empty), `flare` (forced null), `localId` (blanked) and `metricsOptIn` (forced false) |
| Entitlement | Pro plan, expiry, source | SQLite `entitlement` | IndexedDB `part:entitlement` | No | — | Until changed; store billing is not implemented | **Delete everything** | Yes | No |
| Quick Find recents | Last **5** successful search queries, 80 characters each | `kv` (native file store) | `localStorage` key `quick-find-recents-v1` | No | — | 5 entries | **Delete everything**; Clear in the modal | No | No |
| OCR failure queue | Header crop, OCR tokens, confidence, error, profile id, species/CP (opt-in only) | `kv` key `ocr-failures.v1` | `localStorage` `ocr-failures.v1` | No | — | **20** records; crop capped at 160,000 chars | **Delete everything**; Data and storage → delete/export | No (separate export from Data and storage) | No |
| Usage counts | Random install id, first/last seen, four counters (app open, scan saved, party saved, JSON export) | `kv` key `usage-metrics-v1` | `localStorage` `usage-metrics-v1` | No; no analytics endpoint exists | — | Until cleared; **1,000,000** per counter | **Delete everything**; Settings → clear | No (Settings can export the counts separately) | No |
| Moderation | Blocked trainer codes/handles, report receipts (room name/code, author, excerpt, detail) | `kv` key `moderation-v1` | `localStorage` `moderation-v1` | No; a report is copied by the user, not sent | — | **100** blocked codes, **100** handles, **20** reports | **Delete everything** (or unblock/clear in the UI) | No | No |
| Relay configuration and free limits | Project URL, publishable/anon key, local-only flag, hourly/daily counters | `kv` keys `social-relay`, `social-relay-local-only`, `social-relay-quota` | Same `localStorage` keys | Only when the relay is used | Supabase Realtime project | Until removed or **Delete everything** | Relay screen → Remove / Use local only; **Delete everything** | No | No |
| Cached OCR screen profiles | Validated device/layout thresholds, publish time | `kv` key `ocr-profiles.v1` | `localStorage` `ocr-profiles.v1` | Optional HTTPS **GET** to `EXPO_PUBLIC_OCR_PROFILES_URL` (no user data in the request body) | Configured profile host | Until overwritten or app data is cleared | **Not** cleared by **Delete everything** | No | No |
| Share files | Trainer card SVG, meetup SVG, meetup `.ics` | App **cache** file (`Paths.cache`) on native; browser download on web | Browser download | Only when the user opens the OS share sheet | The app the user chooses | OS cache; app does not delete it | OS cache eviction or uninstall; not **Delete everything** | No | No |
| Screenshot images | Selected screenshot pixels | Read in memory; native reads the picked file URI on demand; web uses a downscaled data URL in memory | Same | No | — | Not stored by the app; no thumbnail writer exists in v1.0.0 | Leaving the flow releases memory | No | No |
| Auth session (Supabase) | Access token, refresh token, user object (id, email, name, avatar URL, provider) | OS keychain via Expo SecureStore, chunked key `sb-<project>-auth-token` | `localStorage` `sb-<project>-auth-token` | Yes, to Supabase Auth | Supabase | Until sign-out, revocation or token expiry; native refresh pauses in background | **Sign out** / **Sign out on every device**; **Delete everything** keeps the account | No | No |
| Host web session (Freebuff) | Host account subject, email, name, picture; HttpOnly cookie | HttpOnly cookie at the web host; profile held in app memory | Same | Yes, to the host auth routes (`/auth/freebuff/session`) | The web host / Freebuff | Host session lifetime; sign-out POST clears the cookie | Account screen → sign out | No | No |

## Network data

| Path | Data | Trigger | Recipient | Stored there? | App retention | Notes |
|---|---|---|---|---|---|---|
| Supabase Auth | Email, name, avatar URL, provider, user id, access/refresh tokens | User signs in with Google, Apple or GitHub | Supabase project chosen by the build or the user | Yes, Supabase Auth | Session on device until sign-out; identity until deletion | Optional. Core loop works signed out. |
| Cloud backup | Box, parties, portable settings (own profile, own trainer code, chat/pvp/notification prefs, favourite marks) in `base64(gzip(JSON))` | User taps **Back up now** | Supabase `public.trainer_backups` | Yes; immutable rows | Last **5** rows per user (trigger); until deleted | Payload excludes scans, chat, trainer circle, meetups, raid groups, catch posts, hunts, checklist keys, box history, alert rules, flare, OCR failures, metrics, entitlement and thumbnails. RLS limits rows to `auth.uid()`. |
| Relay frames | Room metadata, chat text, raid/trade/poll cards, Team Up listings, lobby join/ready, poll votes, meetup title/topic, recent-message handshake (latest **30**) | A relay is configured and the user opens/sends in a room or board | Supabase Realtime broadcast channel `trainer-companion-chat-v1` | The app keeps no server archive; Supabase may keep service logs under its policy | Local chat cap 1,200; no server history promised | Public channel, **not end-to-end encrypted**. Anyone with the URL and public key can read live frames. The operator can choose the project. |
| Host logs | Standard request data: IP address, user agent, path, query, timestamp, status | Any page/asset/API request | Static host, CDN and Worker | Provider-dependent | Provider policy, not the app | Paths can contain room/share codes (`/party/…`, `/join/…`) and OAuth callback parameters. The repo does not control or audit these logs. |
| OCR profile refresh | Plain HTTPS GET; IP/user agent at the host | Configured `EXPO_PUBLIC_OCR_PROFILES_URL` refresh | Profile host | Maybe standard logs | Until cache overwrite | No screenshot or collection data is sent. |
| `/api/health`, `/api/me`, `/auth/freebuff/*` | Health has no user data; `/api/me` and auth routes use the host session cookie | Web page load / auth action | Web host Worker | Host session; health no | Host policy | The app checks a same-origin session; a foreign origin is rejected. |

## Deletion matrix

**Delete everything** (More → Settings → Data and storage → Delete everything)
clears the active repository, relay endpoint and quota, OCR failures, usage
counts, moderation records and Quick Find recents. It resets settings to their
defaults (including Pro box history, alert rules, any active flare, raid groups,
catch posts and favourite marks), keeps the chosen language, keeps the
catalogue, recreates the welcome room and keeps the signed-in account.

It does **not**:
- sign out of Supabase or the host web session;
- delete cloud backup rows (use **Delete all backups**);
- delete the account identity (the app opens a support request);
- clear the cached OCR screen profiles;
- delete files already written to the OS share cache;
- leave browser `localStorage` failed-write fallback copies; the wipe now
  removes `trainer-companion:idb-fallback:*`, the dirty marker and the legacy
  snapshot after the primary store accepts the empty state.

| Goal | Path |
|---|---|
| Delete one Pokémon or party | Box / Saved parties → Delete |
| Delete all local content | Settings → Data and storage → Delete everything |
| Delete cloud backups | Account & sync → Delete all backups (RLS; user filter) |
| End sessions | Account & sync → Sign out / Sign out on every device |
| Delete the account identity | Account & sync → Request account deletion (opens `mailto:support@trainercompanion.app`) |
| Remove the relay | Settings → Cross-device relay → Remove, or **Use local only** |
| Delete OCR failure crops | Settings → Data and storage → OCR failures → Delete |
| Clear usage counts | Settings → Privacy and usage counts → Clear |
| Clear search history | Quick Find → Clear recent searches |
| Unblock / clear reports | Chat / Team Up → Block list and reports |

## Code-level limits

- Box history: 100 entries, newest first; at most 5,000 Pokémon snapshots in
  total, with the newest batch kept whole and older entries sharing a
  2,000-snapshot budget; a single batch above 5,000 is not logged; rapid edits
  to the same Pokémon coalesce for 2 minutes; a cloud restore clears it.
- Alert rules: unlimited valid rules; ids and boss target ids are capped at 100
  characters on import; duplicate ids and duplicate targets are dropped; a cloud
  restore clears them. A
  boss share page link carries only the party code in the URL path; the page
  stores nothing on the server.
- Scans: 500 (native query and web trim).
- Chat messages: 1,200 (native delete and web trim).
- Trainer circle: 100.
- Meetups: 30.
- Raid groups: 12, with at most 20 circle member codes each.
- Catch posts: 30, one per Box Pokémon.
- Favourite marks: five colours, at most 5,000 valid entries.
- Event-checklist keys: 400.
- Reports: 20; blocked codes: 100; blocked handles: 100.
- OCR failures: 20; crop 160,000 chars.
- Quick Find recents: 5; 80 chars.
- Cloud backups: 5 per user, enforced by a database trigger.
- Metrics counters: capped at 1,000,000 each.

## Known gaps found while verifying

1. **Browser fallback copies (fixed in wave 1).** A failed IndexedDB write
   leaves a full snapshot in `localStorage`
   (`trainer-companion:idb-fallback:<writer>`). Delete everything now removes
   those keys, the dirty marker and the legacy snapshot after the primary store
   accepts the empty state. A browser that denies storage access can still leave
   a copy until storage is cleared.
2. **Auth is not part of Delete everything.** The account and its session stay
   by design; the UI says so. Deleting the identity needs support.
3. **OCR profile cache and share files** are not cleared by Delete everything.
   The profile cache is device calibration, not personal data; share files are
   in the OS cache. The retention section names both; Delete everything does not
   clear them.
4. **Host logs** can include room/share codes and OAuth callback query values.
   This is outside the app; the host policy must be reviewed before publishing a
   privacy policy.
5. **Relay is public.** There is no end-to-end encryption and no server
   moderation. The app warns; the privacy policy and store labels must not call
   it private.
6. **No remote crash/analytics.** The local metrics panel is real; there is no
   analytics endpoint, crash reporter or symbol map yet.

## Sources checked

`apps/mobile/src/db/` (`storage.ts`, `sqlite.native.ts`, `idb.ts`,
`memory.ts`, `schema.ts`, `types.ts`), `src/settings.ts`, `src/cloud/`
(`backup.ts`, `client.ts`, `restore.ts`), `src/auth/` (`session.ts`,
`storage.native.ts`, `storage.ts`, `freebuff-session.ts`,
`AuthProvider.tsx`), `src/chat/` (`relay-store.ts`, `relay-quota.ts`,
`relay-config.ts`), `src/ocr/failures.ts`, `src/ocr/profiles.ts`,
`src/metrics.ts`, `src/moderation.ts`, `src/local-wipe.ts`,
`src/groups.ts`, `src/catch-posts.ts`, `src/favourite-marks.ts`,
`src/share-card.ts`, `src/search/quickFindRecents.ts`, `src/platform/share-file.native.ts`,
`infra/supabase/migrations/0001_trainer_backups.sql`,
`infra/supabase/README.md`, `scripts/smoke-production.ts` and the v1.0.1
`README.md`.

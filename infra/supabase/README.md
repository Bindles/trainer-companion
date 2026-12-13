# Supabase: cloud backup and optional relay

This is the only server-side service the app can use. It backs two independent
optional features:

- **Cloud backup and restore** — manual snapshots for a signed-in account.
  Everything else remains local-first and works signed out.
- **Cross-device relay** — rooms, the Team Up board and meetup rooms/polls
  live between devices through one project-wide Realtime broadcast channel. It
  needs no tables, SQL, RLS or sign-in.

You can use either feature without the other. The relay is the quicker setup.

## Shared community relay

The app can ship one relay for every user. The operator sets two public build
values, `EXPO_PUBLIC_COMMUNITY_RELAY_URL` and
`EXPO_PUBLIC_COMMUNITY_RELAY_KEY`, once. Users then get Chat, Meetups and the
Team Up board across devices without creating a project. A device can still
replace this endpoint with its own project in the app; the device value wins.

To write and check the two values, run:

```sh
bun run relay:setup --url https://abcdefgh.supabase.co --key sb_publishable_…
bun run relay:setup --check
```

The setup joins a real Realtime channel with two clients and sends one message
between them before it writes `apps/mobile/.env`. A wrong key or a disabled
Realtime service fails there, not in a room. The file is gitignored. Paste only
the public publishable (or legacy anon) key; the setup refuses a secret key.

Rebuild the web site or the native app after setup so the values are baked into
the client bundle. An installed build can also be pointed at the project under
**More → Settings → Cross-device relay**, without a rebuild.

The free community path is limited on the device to 120 messages/hour, 20 new
rooms/day and 12 Team Up listings/day. These counters are local, so a user who
clears app data starts a new window; they are not a substitute for project-level
abuse controls. The relay is a public broadcast channel: anyone with the URL
and public key can read live frames. The app shows that warning on Chat,
Meetups and the Team Up board. Do not put private data in a room, listing or
poll.

## Cross-device relay (no database)

The relay is a Supabase Realtime broadcast channel named
`trainer-companion-chat-v1`. The durable copy of every message stays on each
device; the project only carries live frames.

1. Create a Supabase project.
2. Leave **Realtime** enabled (on by default for new projects).
3. Copy two public values from **Project Settings → API**:
   - **Project URL**, for example `https://abcdefgh.supabase.co`
   - **Publishable key** (`sb_publishable_…`), or the legacy **anon** public JWT
4. On each device, open **More → Settings → Cross-device relay**, paste both
   values and tap **Save and test**.

Alternatively, bake the same values into a build as
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; see
[`apps/mobile/.env.example`](../../apps/mobile/.env.example). The in-app path
exists so an already-deployed build can be configured without a rebuild.

The relay setup **does not** need the SQL migration, an auth provider, a
redirect URL, or a signed-in account. Do not paste a secret (`sb_secret_…`) or
service-role key: the setup refuses both. The channel is public to anyone who
has the project URL and public key, and it is not end-to-end encrypted; use a
dedicated project for this app rather than one that holds unrelated data.

What travels: room metadata, recent-message handshake, chat text, raid/trade/
poll cards, Team Up listings, lobby join/ready/status, poll votes, and a
meetup's shared room title/topic with its RSVP poll. What does not: box, scans,
screenshots, trainer circle, the local meetup list (private notes, reminders
and local RSVP records), OCR failures, local settings, or the signed-in
session. The relay key is stored on the device and is excluded from JSON export
and cloud backup.

> The protocol and two-client flow are covered by the offline suite against a
> local Realtime protocol server (`apps/mobile/test/relay-realtime.test.ts` and
> `relay-two-device.test.ts`). A hosted project and two physical devices still
> need your credentials; that end-to-end check is in the manual list below.

## Apply the migration

1. Create a Supabase project.
2. Open **SQL Editor** and run
   [`migrations/0001_trainer_backups.sql`](migrations/0001_trainer_backups.sql).
   If you use the Supabase CLI, put the file under
   `supabase/migrations/` in your Supabase project and run `supabase db push`.
3. Copy the project URL and the **publishable** (or legacy anon) key into the
   app's public environment:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or
     `EXPO_PUBLIC_SUPABASE_ANON_KEY`)
   These are public client values. Never put the service-role key in this app.
4. Enable Google under **Authentication → Providers**, and add the redirect
   URLs from [`apps/mobile/.env.example`](../../apps/mobile/.env.example) under
   **Authentication → URL Configuration**.

The migration is idempotent and can be re-run.

## What the table stores

`public.trainer_backups` holds immutable snapshots:

- the visible box, saved parties and portable trainer settings (the local
  raid circle of other people's trainer codes is deliberately excluded);
- `base64(gzip(JSON))` in `payload`, capped at 900 KiB encoded by the client
  and 2 MiB by the database;
- `box_count`, `party_count`, `catalog_version`, `platform`, and a schema
  version;
- the owner (`user_id`) defaulted from `auth.uid()`.

It deliberately does **not** store scans, chat messages, screenshots, the raid
circle, the OCR failure queue, or the local entitlement. A restore replaces the
box, parties and portable settings and leaves scans, chat, the raid circle and
Pro status on the device untouched.

## Access rules

Row level security is enabled and there is no update grant:

- `select`, `insert` and `delete` are granted only to `authenticated`;
- `anon` has no table privileges;
- each policy compares `auth.uid()` with `user_id`;
- `user_id` defaults from the JWT, so a client cannot write another user's row;
- a trigger keeps at most five snapshots per user.

The client never sends a user id when inserting and never uses the service-role
key. Signing out or having no Supabase values leaves the feature unavailable,
clearly labelled in the Account screen; local JSON/CSV export stays free and
works offline.

## Manual verification checklist

These require a real project and two test accounts:

1. Signed out: the account screen shows Google disabled or "setup required",
   and the local app still works.
2. Sign in with Google: the dashboard shows the linked profile and the cloud
   card becomes available.
3. With an account signed in, **Back up now** inserts one row; `select *`
   shows only that user's row.
4. Sign in as a second account: the first account's backups are invisible, and
   the second account can create its own.
5. Restore on the same account from a second device: box counts, party names
   and trainer settings match the backup; scans and chat on the local device are
   unchanged.
6. Delete a backup and **Delete all backups** remove only the signed-in user's
   rows.
7. Add a raid-circle friend, back up, then restore on another device: the
   friend's trainer code is not in the payload, and the restoring device keeps
   its own circle.
8. **Sign out on every device** ends the other test session as well as the
   current one.
9. Signed out again: Supabase rejections are not shown as a broken local app
   and no further requests run.

## Cross-device relay checklist

These need a real project and two devices (or two browser profiles):

1. Open **More → Settings → Cross-device relay** on device A, paste the project
   URL and publishable key, and tap **Save and test**. It reports a live
   connection; a wrong key or disabled Realtime fails visibly.
2. Repeat on device B with the same two values, signed out on both.
3. Device A creates a room and shares its six-character code; device B opens
   that code and sees the room name and recent messages.
4. Device A publishes a raid lobby to the Team Up board; device B sees the
   listing, joins the room, and marks ready. Device A sees the member and ready
   state, and the listing drops once full or started.
5. Device A creates a meetup poll, shares its room code, and device B opens
   that code and votes; device A sees the vote. Meetups are shared by room
   invite, not through a global meetup directory.
6. Put device B in airplane mode: the local room still opens and says the relay
   is offline. Re-enable the network and confirm the room handshake and lobby
   state are re-asserted.
7. Remove the relay on one device: it returns to the build default (the
   community relay when configured, otherwise local-only) without losing its
   local rooms or messages. **Use local only** disables every relay explicitly.
8. Paste a service-role or `sb_secret_` key: the setup refuses it before
   saving.

## Opt-in local integration test

The offline test suite does not need Docker or a database. To prove the real
server behavior against a local Supabase stack (Docker required):

```sh
# 1. Start the local stack and apply the same migration used in production.
npx supabase start
npx supabase db query -f infra/supabase/migrations/0001_trainer_backups.sql

# 2. Copy API URL, anon key and service_role key from the status output.
npx supabase status

# 3. Run the opt-in suite with those values. The service-role key is used only
#    by the test to create and clean up temporary users; never ship it.
SUPABASE_INTEGRATION=1 \
SUPABASE_TEST_URL=http://127.0.0.1:54321 \
SUPABASE_TEST_ANON_KEY='...' \
SUPABASE_TEST_SERVICE_ROLE_KEY='...' \
  npm run test:supabase
```

The suite uses the public anon key and real email/password sessions for every
row operation. It covers:

1. anon denial, and owner-only select / insert / delete between two users;
2. a rejected cross-owner insert and an immutable snapshot (no update grant);
3. the five-row per-account trigger without leaking into a second account;
4. a real encoded backup round trip through the repository restore path, with
   a 500-scan local window, chat and entitlement remaining intact; and
5. global sign-out revoking a second session while local sign-out leaves it
   valid.

The command fails closed if the opt-in flag or credentials are missing, and it
refuses any non-loopback `SUPABASE_TEST_URL` so the service-role cleanup cannot
point at a hosted project by accident. These tests prove Supabase
Auth/PostgREST/Postgres behavior, not the Google provider UI or a hosted
project. A real Google round trip still needs your provider credentials and
redirect configuration. Because the suite is opt-in, `npm test` stays offline
and deterministic.

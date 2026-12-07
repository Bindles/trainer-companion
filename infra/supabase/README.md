# Supabase cloud backup

This is the only server-side data store in the app. It backs the optional
account **Cloud backup and restore** feature. Everything else remains
local-first and works signed out. Manual backup is available to any signed-in
trainer; automatic sync remains a separate Pro phase-2 item.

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

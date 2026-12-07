-- Cloud backups for Trainer Companion.
--
-- Apply this once in the Supabase SQL editor (or with the Supabase CLI) before
-- enabling the cloud backup card in the app. It is deliberately a separate
-- directory from infra/migrations, which is the generated local SQLite DDL.
--
-- Security model:
--   * only authenticated users may read or write;
--   * every row belongs to auth.uid(); there is no client-supplied owner;
--   * row level security checks the owner on select, insert and delete;
--   * there is no update grant, so a backup snapshot is immutable;
--   * anon has no table privileges at all.
--
-- The app uses the public publishable/anon key. The service-role key must never
-- be shipped in the client.

create table if not exists public.trainer_backups (
  id uuid primary key default gen_random_uuid(),
  -- Defaulting the owner from the JWT means a client cannot create a row for
  -- another account even if it sends a different user_id: RLS rejects it.
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  schema_version integer not null check (schema_version between 1 and 100),
  catalog_version text not null default '' check (char_length(catalog_version) <= 100),
  platform text not null default 'unknown' check (platform in ('ios', 'android', 'web', 'unknown')),
  box_count integer not null check (box_count >= 0),
  party_count integer not null check (party_count >= 0),
  -- Base64(gzip(JSON)) of the portable snapshot. Scans, chat and entitlement
  -- are intentionally not part of the payload.
  payload text not null check (char_length(payload) between 1 and 2097152),
  payload_bytes integer not null check (payload_bytes between 1 and 2097152)
);

comment on table public.trainer_backups is
  'Per-user Trainer Companion snapshots. Box, saved parties and settings only.';
comment on column public.trainer_backups.payload is
  'Base64 gzip snapshot; decompressed by the user who owns the row.';

-- Keep the tenancy check in the database, not just in the client.
alter table public.trainer_backups enable row level security;

revoke all on table public.trainer_backups from anon;
revoke all on table public.trainer_backups from authenticated;

-- Hosted Supabase grants public-schema usage by default, but the migration
-- should not depend on that implicit grant. Critically, do not grant it to anon.
grant usage on schema public to authenticated;
grant select, insert, delete on table public.trainer_backups to authenticated;

drop policy if exists "trainer_backups_select_own" on public.trainer_backups;
create policy "trainer_backups_select_own"
  on public.trainer_backups
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "trainer_backups_insert_own" on public.trainer_backups;
create policy "trainer_backups_insert_own"
  on public.trainer_backups
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "trainer_backups_delete_own" on public.trainer_backups;
create policy "trainer_backups_delete_own"
  on public.trainer_backups
  for delete
  to authenticated
  using (auth.uid() = user_id);

create index if not exists trainer_backups_user_created_idx
  on public.trainer_backups (user_id, created_at desc);

-- Five snapshots per user is enough for a device migration, and it keeps the
-- free-tier database small. The client also prunes after upload; this trigger
-- makes the limit true even for a modified client.
create or replace function public.prune_trainer_backups()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.trainer_backups
  where user_id = new.user_id
    and id not in (
      select id
      from public.trainer_backups
      where user_id = new.user_id
      order by created_at desc, id desc
      limit 5
    );
  return new;
end;
$$;

revoke all on function public.prune_trainer_backups() from public;
revoke all on function public.prune_trainer_backups() from anon;
revoke all on function public.prune_trainer_backups() from authenticated;

drop trigger if exists trainer_backups_prune on public.trainer_backups;
create trigger trainer_backups_prune
  after insert on public.trainer_backups
  for each row execute function public.prune_trainer_backups();

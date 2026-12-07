# Migrations

The shipping app owns two SQLite databases:

- `catalog.db` is disposable. It is replaced wholesale from a versioned bundle.
- `user.db` is the collection and is never rebuilt from the network.

The SQL in this directory is generated from `apps/mobile/src/db/schema.ts` by
`npm run migrations:write`. The app applies the same DDL idempotently at
startup, so the copies exist for review and for a future migration runner.

The optional cloud backup lives in Supabase Postgres, not in these SQLite
migrations. Its migration, RLS policies and verification steps are under
`infra/supabase/`; keep the two directories separate so local schema changes
never depend on a hosted project.

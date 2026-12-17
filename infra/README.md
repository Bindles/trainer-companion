# Infrastructure

The app is deliberately small and local-first:

- **No runtime backend** is needed for scanning, the box, the party builder,
  Today, raids, cups, or export.
- **Supabase is optional** for Google/Apple/GitHub sign-in and manual cloud
  backup. The free core loop never waits for it; without public Supabase values
  the account surfaces explain the fallback. Automatic sync is not built, not
  sold and not promised.
- **Bundle delivery** is a versioned JSON file plus `meta.json`, designed for a
  CDN/R2 bucket. A stale bundle pauses live countdown and beatable claims; the
  curated sample rotation is labelled as sample rather than presented as a live
  feed.
- **Billing** is RevenueCat when store keys exist. The build has local
  entitlements for evaluation; no purchase is pretended.
- **OCR** runs on-device through the native module in `modules/vision-ocr`.

## Files

```
migrations/001_catalog.sql   catalog.db DDL (generated)
migrations/002_user.sql      user.db DDL (generated)
supabase/migrations/0001_trainer_backups.sql  optional cloud backup table, RLS and prune trigger
supabase/README.md           apply steps, security model and two-account check
.github/workflows/ci.yml     typecheck, tests, bundle, admin and web builds
.github/workflows/data-refresh.yml  scheduled ingest, artifact only (no deploy)
```

## Bundle publishing

1. `npm run ingest`
2. `npm test`
3. `npm run audit:free`
4. Publish `packages/data/out/bundle.v1.json` and `meta.json` to a new
   versioned path.
5. Keep the previous path for rollback.

The app never fetches a mutable “latest” URL without checking `schemaVersion`
and `oldestSourceAt`.

## Optional Supabase

Sign-in and cloud backup use the same project. Set
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, add the
web `/account` redirect URL in Supabase Auth, and apply
`supabase/migrations/0001_trainer_backups.sql`. The publishable key is safe to
ship; row-level security is the access boundary. Never put a service-role key in
the app or in `EXPO_PUBLIC_*` variables.

## Native builds

Native OCR requires Xcode/Android SDK or EAS Build. This repository is set up
for Expo development builds; it does not claim that the Swift/Kotlin module was
compiled in the cloud workspace used to write it.

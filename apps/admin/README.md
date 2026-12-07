# Admin data console

A small internal Next.js dashboard for bundle QA and reviewable data overrides.
It is a static export: no API routes, no credentials, no write path to the app.

```sh
npm --workspace @pt/admin run dev     # http://localhost:3001
npm --workspace @pt/admin run build   # static export in out/
```

The page reads the exact `bundle.v1.json` the app imports and runs
`validateBundle` on the server at build time. Overrides are stored in the
browser's `localStorage` and exported as a JSON proposal; publishing is a code
change against `packages/data/fixtures`, reviewed like any other change.

The queue view is intentionally empty. The raid queue is phase two and needs the
Hono service plus Postgres; this console does not fabricate live moderation.

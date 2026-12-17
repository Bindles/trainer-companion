# Contributing

Thanks for helping. The app is offline-first, local-first and fan-made. Keep the
core loop free, keep data on the device by default, and do not add a game-server
connection or automation.

## Set up

Requirements:

- Node.js **20 or newer** (CI uses Node 24).
- npm with the committed `package-lock.json`.
- Chromium for the browser checks (`npx playwright install chromium`, or
  `npx playwright install --with-deps chromium` on Linux).
- Optional: Bun for `site:build`, the screenshot and social-card scripts and
  relay setup. CI runs the main gates with the npm scripts and `tsx`. If a
  local `tsx` install is broken, run TypeScript scripts with
  `bun scripts/<name>.ts` or the matching npm script.
- Optional: Xcode or the Android SDK only for a native build. The bundle gates
  do not need either; the native export gate runs on Linux, and native iOS
  compilation needs macOS.

```sh
npm ci
npm run typecheck
npm test
```

`npm test` builds the data bundle first, then runs the offline suite. Do not
commit `packages/data/out`, `apps/mobile/dist`, `apps/mobile/deploy/worker.js`,
`apps/mobile/.env` or the Wrangler cache.

For the optional account or relay work, copy `apps/mobile/.env.example` to
`apps/mobile/.env` and use a Supabase project you own. Never commit that file.
Use only the public publishable (or legacy anon) key. A service-role or
`sb_secret_` key must never appear in the client.

## Move to another machine

The source and release history are in git on `main` and the tags. On a fresh
Linux PC, install git, Node.js 24, npm and Bun, clone
`https://github.com/Bindles/trainer-companion.git`, set `user.name` and
`user.email`, run `npm ci`, then
`npx playwright install --with-deps chromium`. Run `bun run site:build` once to
check the deploy artifact; CI does not run that Bun step. Do not copy
`node_modules`, build output, `coverage`, `packages/data/out`,
`apps/mobile/deploy/worker.js` or `.env` from the old PC. Recreate `.env` from
`apps/mobile/.env.example` if you need Supabase. Deploys follow the host's
Sites flow in [`docs/OPERATIONS.md`](docs/OPERATIONS.md#deploy-web); there is no
deploy script in the repository.

## Gates

Run the smallest set that covers your change, then the full gate before a PR:

```sh
npm run typecheck
npm test
npm run audit:free
npm --workspace @pt/mobile run web:build
npm run perf:budget          # budgets + startup; needs Chromium
npm run e2e                  # fresh-install browser checks
npm run e2e:tabs             # two-tab repository checks
npm run e2e:a11y             # WCAG 2.2 AA gate + 44 px warnings
npm run e2e:routes           # every route loads and survives reload
npm run e2e:ocr              # production OCR chunk + Scan screen import
npm run smoke:supabase-shims # web ESM + native CJS Supabase shims with createClient
npm run check:secrets        # no server key in the client bundle
npm run perf:native          # only when native code or imports change; slow
```

`npm run test:supabase` is opt-in and needs a local Supabase stack and Docker.
It must fail closed when the flag or credentials are missing.

The accessibility gate enforces the WCAG 2.2 AA 24×24 minimum. It reports the
roadmap's 44×44 preference as a warning, so do not shrink a control below 44
without a reason.

## Tests and docs

- Add a test for new logic. Pure functions get a unit test; rendered screens use
  a `.tsx` test under `apps/mobile/test`.
- Keep tests offline and deterministic. No real account, no hosted project and no
  network in the default suite.
- Cover the unhappy path: empty, loading, error, offline, permission denied and a
  way back.
- Update `README.md`, `CHANGELOG.md`, `FINISH.md` or `ROADMAP.md` when a budget,
  gate, version or claim changes.
- Update `docs/DATA_MAP.md` when a new field leaves the device.
- Do not mark a card DONE without evidence. Code that was not run on a device is
  not device-verified.

## Code rules

- TypeScript strict. No new dependency without a clear reason and a budget
  check.
- Keep the startup entry light. Lazy-load a screen or a service instead of
  growing the entry chunk.
- No `dangerouslySetInnerHTML`, `eval`, `new Function` or HTML injection sink.
- No silent upload, analytics endpoint or third-party script without an explicit
  opt-in, a privacy review and a documentation update.
- No game-server access, spoofing, auto-transfer, queue priority or impossible
  CP/IV saves.
- The free loop (scanning, box, dex, PvP, party builder, Today, raids, local
  export) is never paywalled.
- Keep EN and JA copy in the same change. Both must fit at 320 px.
- Keep every control at or above the WCAG 2.2 AA 24×24 target, prefer 44×44,
  and keep an accessible name on every control.

## Pull requests

1. Keep the change to one topic. Do not mix a refactor with a fix.
2. Write the why in the description, not only the what.
3. List the checks you ran and their result. Say what you did not run.
4. Include a screenshot or a short recording for a UI change.
5. Do not push, deploy, tag or publish unless the maintainer asks.
6. Do not commit generated build output, secrets, personal data or a test
   account.
7. CI must pass. A release card stays open until its evidence exists.

Commits are short and imperative, for example `Fix the reminder settings path`.
No AI attribution is required. The maintainer reviews every change.

## Reporting a problem

Security issues go to [`SECURITY.md`](SECURITY.md), never a public issue.
Support and recovery steps are in [`SUPPORT.md`](SUPPORT.md). Conduct reports go
to the private channel in [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

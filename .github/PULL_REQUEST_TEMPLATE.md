## What changed

Describe the change in one or two sentences. Link the issue or card.

## Evidence

Paste the command output, screenshot, measurement or checklist that proves the
change. "Works on my machine" is not evidence.

## Gates run

- [ ] `npm run typecheck`
- [ ] `npm test` (or the focused test plus why)
- [ ] `npm --workspace @pt/mobile run web:build` when web UI changed
- [ ] `npm run perf:budget` when startup, chunks or data changed
- [ ] `npm run e2e` and `npm run e2e:tabs` when a screen or route changed
- [ ] `npm run e2e:a11y` when an interactive control changed
- [ ] `npm run e2e:routes` when a path or navigation changed
- [ ] `npm run check:secrets` when the client bundle changed

## Privacy and security

- [ ] No key, token, service-role credential or private key is in the diff.
- [ ] No new network call runs without user action and a clear disclosure.
- [ ] No personal data (box, scans, trainer codes, screenshots) is uploaded.
- [ ] A new dependency has a licence and a reason; `package-lock.json` is updated
      only by the package manager.
- [ ] A security-sensitive change has a threat note or a test.

## Release notes

- [ ] The user-visible change is in `CHANGELOG.md` (or the change is internal).
- [ ] A measured number in the docs is updated if this change moves it.
- [ ] Rollback is possible with the documented web, native and data steps.

## Checklist

- [ ] The diff is limited to this change.
- [ ] I did not commit generated files, local `.env` values or editor state.
- [ ] I did not push, publish or deploy unless the maintainer asked.

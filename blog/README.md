# The Trainer Companion blog

This is the build log for Trainer Companion: what changed, why it changed, what
was measured, and what was rejected. It is part of the public repository, not a
separate content site.

- **Portfolio site:** [trainer-companion-wjxl2c.freebuff.site](https://trainer-companion-wjxl2c.freebuff.site)
- **Live demo:** [trainer-companion-wjxl2c.freebuff.site/demo](https://trainer-companion-wjxl2c.freebuff.site/demo)
- **Blog page (web app):** `/blog`, no account needed
- **Source:** [github.com/Bindles/trainer-companion](https://github.com/Bindles/trainer-companion)
- **Release record:** [`../CHANGELOG.md`](../CHANGELOG.md)
- **Finish line:** [`../FINISH.md`](../FINISH.md)

## Posts

| Date | Post | What it covers |
|---|---|---|
| 17 December 2026 | [v1.1.0: evolution trees, raid flares, and local groups](v1.1.0.md) | The Roadmap 1.0 parity pass, the evolution catalogue, and the gates that still need a device or a hosted project. |
| 13 December 2026 | [v1.0.0: faster saves, a finish board, and a live web build](v1.0.0.md) | The first release candidate, the split-record save path, and the cards that were still open at release. |

## Why a blog in the repository

The project makes claims about performance, privacy and offline behaviour. A
claim in a README is easy to forget. A dated post that links to the code, the
test and the measurement is easier to check later.

The blog is also a record of rejected work. The 7× / 4× performance target was
not reached. A one-pass counter rewrite measured slower and was reverted. OCR
profile deferral gave no reliable win and weakened scan readiness, so it was
reverted too. Those are part of the story, not footnotes.

Rules for every post:

1. **Say what was measured.** Give the command, the profile and the result. If
   the number is noisy, say so.
2. **Separate shipped code from a plan.** A design sketch is not a feature.
3. **Name what is still missing.** A gate that needs a real device, a hosted
   project or a signature is still open.
4. **Do not use a projected number as a result.** Keep projections in a section
   that says they are projections.
5. **Link the evidence.** Prefer a test, a script, a commit or a public URL over
   an adjective.

## How the blog is published

There is no CMS and no database. A post is a Markdown file in this folder. The
index above is edited in the same commit as the post. GitHub renders the files
directly. This keeps the writing reviewable in the same pull request as the code
it describes.

The blog page is part of the web build of the product, not a separate blog
site. The web app renders this folder at `/blog`; it reads the same Markdown
files at build time, so there is no second source of truth. A post still starts
here.

### Add a post

1. Copy the shape of [`v1.0.0.md`](v1.0.0.md): title, date, what changed, what
   was measured, what is still open, and read-next links.
2. Name the file for the release or the change, for example
   `v1.1.0.md` or `2027-01-scan-latency.md`.
3. Add the row to the table above, newest first.
4. Run the normal checks. A docs-only change still needs a clean
   `git diff --check`.
5. Use the same commit as the release notes update in
   [`../CHANGELOG.md`](../CHANGELOG.md).

### Style

- Short sentences. One idea per sentence.
- Active voice. Name the actor.
- Explain a term the first time: "PvP rank", "HBC bundle", "p95".
- Use a table for numbers with more than two values.
- Do not hide a failed target in a list of wins.
- No fake screenshots, no invented users and no made-up quotes.

## What the blog is not

- It is not an official Pokémon GO news feed.
- It is not a promise of a live rotation feed. The bundled rotation is labelled
  sample data.
- It is not a support inbox. Use [`../SUPPORT.md`](../SUPPORT.md) for recovery
  steps and bug reports.
- It is not a second privacy policy. [`../PRIVACY.md`](../PRIVACY.md) is the data
  map.

## Writing about data and privacy

When a post mentions scanning, state which path it used: web Tesseract, iOS
Vision, Android ML Kit, or a synthetic sample. When it mentions cloud backup or
relay, state whether the test used a local fake, a local Supabase stack, or a
hosted project. "Tested" without that context is not useful.

Never include a real trainer code, a real account email, an auth token, a
service-role key or an unredacted screenshot. The repository's secret scan runs
in CI for this reason.

## Related reading

- [`../docs/PERFORMANCE.md`](../docs/PERFORMANCE.md) — the 7× / 4× target, the
  transfer floor and the Quick Find benchmark.
- [`../docs/THREAT_MODEL.md`](../docs/THREAT_MODEL.md) — assets and trust
  boundaries.
- [`../PRIVACY.md`](../PRIVACY.md) — what stays on the device.
- [`../ROADMAP.md`](../ROADMAP.md) — what comes next.
- [`../apps/mobile/BETA.md`](../apps/mobile/BETA.md) — the device beta runbook.

# Screenshots

These are real captures from `apps/mobile/dist`, not mockups. They use a fresh
browser profile at **390 × 844** (2× pixel density, light theme, reduced
motion), dismiss the first-run sheet, and keep the demo box the app seeds.

| File | Screen | Note |
|---|---|---|
| [`today.png`](today.png) | Today | Shows the real stale-catalogue warning and the sample-rotation label. |
| [`box.png`](box.png) | Box | Demo collection, PvP rank and appraisal bars. |
| [`raids.png`](raids.png) | Raids | Raid Hub, filters and the sample boss list. |
| [`field-kit.png`](field-kit.png) | Field Kit | Catch Check, Hunt Board, Event Checklists and the other tools. |

The warning is not hidden. The repository ships curated sample rotation data
with an old source timestamp; the app correctly says so. A production data
refresh would remove that banner.

## Social preview

[`social-preview.png`](social-preview.png) is the **1200 × 630** card for link
shares. The two phone images in it are the real `box.png` and `raids.png`
captures. The background, the type and the chips are drawn by the script.
`apps/mobile/index.html` uses the card as `og:image` and as the
`summary_large_image` Twitter card.

```sh
bun scripts/make-social-preview.ts
```

The script lays the two captures out in headless Chromium and stops with an
error if the card is not exactly 1200 × 630, if the text or the phones leave the
safe area, if an input looks blank, or if both inputs are the same file. It then
copies the PNG to `apps/mobile/web/social-preview.png` (served at
`/social-preview.png`) and writes the content hash into both image URLs
(`?v=…`), so a new card is not served from a crawler's cache.

The web build copies the PNG to `/social-preview.png` on the site origin, and
the page head points there with the content hash, so the live page and the card
are deployed together and a later commit cannot change the live preview. The
service worker does not precache the card: only crawlers fetch it.
`docs/screenshots/social-preview.png` is the canonical file; do not edit
`apps/mobile/web/social-preview.png`, which the script writes.

## Regenerate

```sh
npm --workspace @pt/mobile run web:build
npx playwright install chromium   # once per machine (add --with-deps on Linux)
bun scripts/capture-screenshots.ts
bun scripts/make-social-preview.ts   # the share card uses two of these captures
```

The script starts a local static server, waits for `data-app-ready="1"` and the
boot skeleton to leave the page, and writes the four PNGs here. It does not upload anything and does not use a real
trainer account.

## Adding a screen

1. Add the route and file name to `shots` in `scripts/capture-screenshots.ts`.
2. Use a route that a signed-out trainer can open.
3. Run the capture command.
4. Look at the image before you commit it. Do not commit a blank shell or a
   screen with an error dialog.
5. Update the table above and any README image that uses it.

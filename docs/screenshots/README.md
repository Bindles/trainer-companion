# Screenshots

These are real captures from `apps/mobile/dist`, not mockups. They use a fresh
browser profile at **390 × 844** (2× pixel density, light theme, reduced
motion) opened at the `/demo` entry, which seeds the sample collection and skips
the first-run tour.

The browser clock is pinned to **2 Dec 2026, 04:00 UTC** with the browser
timezone set to **America/New_York** (local capture time 1 Dec 2026, 23:00),
inside the bundled sample-rotation window. Pinning the timezone makes the
captured date the same on any machine. That keeps
sample events, raid timers and the freshness chip in a realistic active state
while the **Sample rotation** and **Sample data** labels stay visible. The app
is not modified and no warning is hidden; outside that window it shows the
honest stale-data notice.

| File | Screen | Note |
|---|---|---|
| [`today.png`](today.png) | Today | Auto IV card, sample-rotation notice, Start here 2/3 and the next-three-hours plan. |
| [`box.png`](box.png) | Box | 24 sample Pokémon, PvP ranks, appraisal bars, search and facets. |
| [`raids.png`](raids.png) | Raids | Raid Hub and a filterable list of sample bosses. |
| [`boss.png`](boss.png) | Boss detail | Gengar raid page with lobby presets, a comfortable verdict and top counters. |
| [`parties.png`](parties.png) | Saved parties | A live box party and a frozen shared snapshot from the demo seed. |
| [`chat.png`](chat.png) | Chat | Local-first rooms for raid teams, trades, battles and shiny hunts. |
| [`field-kit.png`](field-kit.png) | Field Kit | Catch Check, Hunt Board, Event Checklists, Trade Shelf and Search Builder. |

The site uses copies of these images at `/site/assets/…` from
`apps/mobile/web/site/assets/`. `scripts/capture-screenshots.ts` writes each
PNG to both folders, so the copies stay in sync when recapturing.

## Social preview

[`social-preview.png`](social-preview.png) is the **1200 × 630** card for link
shares. The two phone images in it are the real `box.png` and `raids.png`
captures. The background, the type and the chips are drawn by the script.
`apps/mobile/index.html` uses the card as `og:image` and as the
`summary_large_image` Twitter card. The landing page also points its share tags
at `/social-preview.png` with the same content hash.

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
service worker does not precache the card, and it also excludes `site/`: only
crawlers fetch the card, and the landing page is outside the offline app shell.
`docs/screenshots/social-preview.png` is the canonical file; do not edit
`apps/mobile/web/social-preview.png`, which the script writes.

## Regenerate

```sh
npm --workspace @pt/mobile run web:build
npx playwright install chromium   # once per machine (add --with-deps on Linux)
bun scripts/capture-screenshots.ts
bun scripts/make-social-preview.ts   # the share card uses two of these captures
```

The script starts a local static server, opens `/demo`, waits for
`data-app-ready="1"` and the boot skeleton to leave the page, and writes the
seven PNGs here and to `apps/mobile/web/site/assets/`. It does not upload
anything and does not use a real trainer account.

## Adding a screen

1. Add the route and file name to `shots` in `scripts/capture-screenshots.ts`.
2. Use a route that a signed-out trainer can open.
3. Run the capture command, then copy the image into `apps/mobile/web/site/assets/`.
4. Look at the image before you commit it. Do not commit a blank shell or a
   screen with an error dialog.
5. Update the table above and any README or landing-page image that uses it.

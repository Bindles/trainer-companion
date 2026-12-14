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

## Regenerate

```sh
npm --workspace @pt/mobile run web:build
npx playwright install chromium   # once per machine
bun scripts/capture-screenshots.ts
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

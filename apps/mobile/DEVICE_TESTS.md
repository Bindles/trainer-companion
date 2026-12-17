# Device test script — C10 and C11

This script turns the two blocked device cards into steps you can run on one
Android phone and one iPhone. It gives the exact screens, thresholds and record
rows. No card is done until the rows pass and the evidence is in `FINISH.md`.

- **C10** — native OCR, 100 screens per phone.
- **C11** — reminder and share checks, six checks and seven rows per phone.

Record files:

- [`device-tests/ocr-200.csv`](device-tests/ocr-200.csv) — 200 rows, one per screen.
- [`device-tests/c11.csv`](device-tests/c11.csv) — 14 rows, seven rows per phone (check 4 has two files).

Open them in a spreadsheet. Keep the IDs. Put `Y`, `N` or a number in every
cell you use.

## 1. Before you start

1. Build from the shipped tag. It must include the C11-2 fix (`87f339a`).
   Record the build:
   - the EAS build ID, or the SHA-256 of the APK/IPA;
   - **More → Settings → About** must show the version that matches the shipped
     tag. For the `v1.1.1` build, that is **1.1.1 · December 2026**; the earlier
     `v1.1.0` tag reports **1.1.0 · December 2026** and `v1.0.2` reports
     **1.0.2 · December 2026**.
2. Record each phone: model, OS version and app language.
3. Use a test phone. Start from a clean install, or use **Delete everything**
   on the test phone before the run. C10 adds up to 100 entries to the Box.
   - If you must use a main phone, export first: **More → Data and storage →
     Export JSON**.
   - Do not use **Delete everything** on a main phone. It also clears the relay
     endpoint, block list, usage counts and OCR failure queue, and the JSON
     export does not restore them.
   - On a test phone, **Delete everything** after the run is safe.
4. Have these ready: a stopwatch, a screen recorder, a spreadsheet and an image
   editor that shows pixel heights.
5. App setup:
   - **More → Settings → Auto IV · AI scan** → **Detect Japanese/English
     automatically** ON.
   - In **Import screenshots**, **Auto-save confident reads** ON.
   - Use English for the EN half and 日本語 for the JA half.

## 2. C10 — native OCR, 200 screens

### 2.1 The exact screen

In Pokémon GO, open a Pokémon and tap **Appraise**. The appraisal screen must
show:

- CP at the top;
- the Pokémon name;
- exactly three IV bars.

Take a full-screen screenshot. Do not crop. No popup, menu, notification or
recording indicator. One Pokémon per screen. 200 unique screens in total.

Name each file to match its `screen_id`, for example
`AND-A-cp4-EN-01.png`. Use the same ID in the CSV.

### 2.2 The matrix

Each phone gets 100 screens: five groups × 20 screens. Each group has 10 EN and
10 JA screens, so each phone has 50 EN + 50 JA.

| Group | What the screen must show | EN | JA | Per phone |
|---|---|---:|---:|---:|
| A `A-cp4` | CP 1000–9999 | 10 | 10 | 20 |
| B `B-cp3` | CP 100–999 | 10 | 10 | 20 |
| C `C-cp2` | CP 10–99 | 10 | 10 | 20 |
| D `D-bars` | At least one bar at 0 or 15. Include one all-0 and one all-15 screen. | 10 | 10 | 20 |
| E `E-real` | Shadow, purified, event, long and short names. | 10 | 10 | 20 |
| **Total** | | **50** | **50** | **100** |

Write the split in the evidence. Do not mark C10 done on 40 screens.

Assign each screenshot to one group by its main purpose. Do not reuse a screen.

### 2.3 Truth labels

- **CP and species:** read them from the screenshot.
- **IVs:** measure each bar in an image editor at 3× zoom.
  - `IV = round(15 × fill height ÷ full track height)`.
  - Empty bar = 0. Full bar = 15.
  - If the edge is within 1 pixel of a boundary, replace the screen.
- Do not guess. Every screen needs all three IVs before it can count.

Put the truth in `truth_cp`, `truth_species`, `truth_atk`, `truth_def` and
`truth_sta`.

### 2.4 Run the import

1. **More → Settings → Auto IV · AI scan → Open Auto IV**. If it says **Set up
   Auto IV**, tap that first.
2. Scroll to the bottom of the Auto IV card and tap **Import screenshots**.
3. Check **Auto-save confident reads** is ON.
4. Tap **Choose screenshots**. Select one group's 10 screens for one language
   (10 per batch). The limit is 30. Keep the file order.
5. Wait for the toast **X saved automatically. Y need a quick review.**, or the
   done screen **X saved · Y reviewed · Z unreadable.** when no review opens.
   The full summary appears after you finish the reviews.
6. If a review opens, record the fields **before** you change anything. Then
   tap **Save to box**, or note that you did not.
7. Open **More → Scan history**. New reads are newest first. Fill `app_cp`,
   `app_species`, `app_atk`, `app_def` and `app_sta` for each screen.
   - Scan history shows name, CP, IVs, level, status and confidence.
   - Match by species, CP and order. Write `dup` in `notes` when two screens
     look the same.
   - The summary counts unreadable screens, but Scan history does not list
     them. Compare the 10 screenshots to the new rows; mark a missing screen
     `full_read=N`, `auto_saved=N` and `unreadable` in `notes`.
8. Run groups A–E in English (50 screens). Then switch the app to Japanese and
   run A–E again (50 screens).

Important:

- `auto_saved=Y` only when the app saved without review. A reviewed read that
  you save is `auto_saved=N`.
- Record the raw read, before corrections. If you correct a field,
  `full_read=N`.
- Scan history shows the newest 100 reads. One phone has exactly 100. Export
  before you start a second run on the same phone.

### 2.5 Timing and p95

- Time each 10-screen batch with the stopwatch: from **Choose screenshots** to
  the summary. Write `batch=NNs` in `notes`.
- p95 comes from one batch where **all 10 screens auto-save** and no review
  opens. Run that batch on its own and note the start time.
- After that batch, open **More → Data and storage → Export JSON**. The app
  copies the JSON and opens the share sheet. Save it as `android-export.json`
  or `ios-export.json`.
- In the JSON, take `scans`, keep only that batch (`createdAt` after the start),
  sort by `createdAt`, and compute each gap:
  `next.createdAt − previous.createdAt`.
- **p95** is the gap under which 95 of 100 reads finish. In a spreadsheet:
  `=PERCENTILE.INC(range, 0.95)`. A 10-screen batch gives 9 gaps, so this is a
  small sample. Label it `p95 (10-read batch)`.
- A review adds your review time to the gap. Do not use a batch with reviews
  for p95. If you cannot get a clean batch, film one and time the reads, or
  leave p95 blank and mark C10 incomplete.
- Record the mean, p95 and max in the summary. The gap includes OCR and save.
  Call it "read gap".
- Record the OCR profile from the top right of the confirm card, or from
  `scans[].profileId` in the export. Example: `ios-appraisal-v3` or
  `android-appraisal-v3`.

### 2.6 Thresholds

| Measure | Rule | Gate |
|---|---|---|
| Full read | Raw CP, species, ATK, DEF and STA all match truth. | ≥ 98 / 100 per phone |
| CP exact | Raw CP matches truth. | ≥ 99.5% |
| IV exact | Raw ATK/DEF/STA match truth. | Record only |
| Auto-save precision | Correct auto-saved ÷ all auto-saved. | ≥ 99.5% |
| Impossible saves | Saved reads with a CP/IV/level that cannot exist. | 0 |
| False-save rate | Wrong auto-saves in the first 1,000 beta reads. | < 0.5% (≤ 4) |
| p95 read gap | From the JSON timestamps. | Record per phone |

Use fractions, not rounded percentages:

- Full read: 98/100 passes; 97/100 fails.
- CP exact: 99/100 = 99.0%, below 99.5%. One CP error fails that phone.
  Only 100/100 passes on a 100-screen sample.
- Auto-save precision: with fewer than 200 auto-saves, one wrong save fails.
  Zero errors is the only pass.
- Do not pool the two phones unless both have 100 rows. Pooled 199/200 = 99.5%.

### 2.7 Summary to fill

| Measure | Android | iPhone | Gate |
|---|---:|---:|---|
| Screens | /100 | /100 | 100 |
| Full read | /100 | /100 | ≥ 98 |
| CP exact | /100 | /100 | 100/100 |
| IV exact | /100 | /100 | record |
| OCR profile | | | record |
| Auto-saved | /100 | /100 | — |
| Auto-save correct | / | / | ≥ 99.5% |
| Impossible saves | | | 0 |
| Read gap mean | ms | ms | record |
| Read gap p95 | ms | ms | record |
| Read gap max | ms | ms | record |

Put the same numbers in the C10 evidence when you attach them.

### 2.8 Beta false-save log

The 200-screen run cannot prove the first 1,000 beta reads. Keep this log from
the beta builds:

| Item | Value |
|---|---|
| Date range | |
| Reads | 1,000 |
| Wrong auto-saves | |
| Rate | % |
| Gate | < 0.5% (≤ 4 wrong) |

If this table is blank, C10 stays blocked even when the 200 rows pass.

## 3. C11 — reminder and share checks

Run all seven rows on each phone. The card has six checks; check 4 has two
files, so it has two rows (4a and 4b). Fill `device-tests/c11.csv`. Use English
for the app during the run unless a row says otherwise. Use a calendar with an
empty test day.

Before C11-1, C11-2 and C11-3, clear the default quiet window. In **More →
Settings → Notifications**, set **Quiet hours** **From** and **To** both to
**01**. The default 23 → 07 window covers 00:00, so the switch stays off and
the permission prompt never appears. Restore **From 23**, **To 07** after
C11-3.

### C11-1 · Daily reset reminder at local midnight

The build schedules only at 00:00. It has no 2-minute test trigger. To test in
2 minutes, set the clock to 23:58 before you schedule. The wait is 2 minutes;
the trigger is still local midnight.

1. **Settings → Date & Time** → turn off automatic time → set **23:58**.
2. **More → Settings → Notifications** → turn **Daily reset reminder** ON.
   The quiet-hours callout must be absent. If it shows, clear the window first.
3. Allow notifications when asked.
4. Expect **“Daily reset reminder scheduled for local midnight.”** and the
   switch ON. Work quickly. If the clock passes 23:59 before the switch is on,
   turn it off, set 23:58 again, and repeat.
5. Press Home. Keep the phone awake.
6. At **00:00**, expect a banner: **“Daily reset”** /
   **“Daily tasks and streaks reset at local midnight.”**
7. Record the arrival time. Do not tap the banner.
8. Open the app and turn the switch OFF to cancel.
9. Restore automatic time.

Pass: the banner arrives between 00:00 and 00:01, with the exact title and body,
while the app is in the background.

If no banner arrives, record the OS and whether you changed the clock before or
after scheduling. Record FAIL.

### C11-2 · Denied permission shows the path to Settings

1. Revoke notifications:
   - iOS: **Settings → Trainer Companion → Notifications → Allow
     Notifications OFF**.
   - Android: **Settings → Apps → Trainer Companion → Notifications → OFF**.
2. **More → Settings → Notifications** → turn **Daily reset reminder** ON. If
   Android asks for permission again, deny it.
3. Expect all three:
   - the switch stays OFF;
   - the warning **“Notification permission was denied, so the reminder stays
     off.”**;
   - a visible **Open notification settings** button.
4. Tap **Open notification settings**. Expect:
   - Android: this app's notification settings page (older builds may open the
     app details page instead);
   - iOS: the app's settings page, with **Notifications** in the list.
5. Allow notifications. Return to the app. Turn **Daily reset reminder** ON.
   Expect **“Daily reset reminder scheduled for local midnight.”**

Pass: warning + button + switch off until permission is granted, and the
button opens the app's settings path on that OS.

### C11-3 · Quiet hours cover midnight

1. Set the clock to **23:55**.
2. Turn **Daily reset reminder** ON. Confirm the switch is ON.
3. Set **Quiet hours** From = **23**, To = **01**.
4. Expect the switch to turn OFF, with the warning **“Quiet hours now cover
   00:00, so the daily reset reminder was turned off.”**
5. Press Home. Wait past 00:00.
6. Expect no banner.
7. Record. Restore quiet hours and automatic time.

Pass: switch off, warning shown, no banner after midnight.

The callout **“Quiet hours cover 00:00, so the daily reset reminder cannot be
scheduled until you change this window.”** also shows while the window covers
00:00. The switch turns off as soon as the window covers 00:00, which can
happen before From reaches 23. If the switch was already off, you see the
callout but no turn-off warning.

### C11-4a · Trainer card SVG in Files

1. **More → Profile → Share trainer card**.
2. The share sheet opens with `trainer-card.svg`. On iOS the sheet may show
   `trainer-card`; Files adds `.svg`.
3. Find **Save to Files** (iOS) or **Files** (Android). Save to
   **On My iPhone** or **Downloads**.
4. Open Files and confirm `trainer-card.svg`. Open it. Check the trainer name
   and code.

Pass: Files is offered and the SVG opens.

### C11-4b · Meetup card SVG in Files

1. **More → Meetups** → create a plan at least 1 hour ahead. Give it a title,
   place, date and time.
2. On the plan card, tap **Share card**.
3. The share sheet opens with `meetup-YYYY-MM-DD.svg`. Save to Files and open
   it.

Pass: Files is offered and the SVG shows the title, date, place, host and room
code (if one is open).

### C11-5 · Calendar file imports

1. On the same plan, tap **Add to calendar**.
2. The share sheet opens with `meetup-YYYY-MM-DD.ics`. Choose **Calendar**
   (iOS) or **Google Calendar / Calendar** (Android).
3. Check the event:
   - title;
   - date;
   - start time;
   - end time = start + the plan duration;
   - place;
   - description with the room code, if the plan has opened a room.
4. Save it. Open the calendar on that date. Confirm one event.

Pass: the event imports with the correct local start and end. The app writes
UTC; a wrong time offset is a FAIL.

### C11-6 · Auto IV recovers after capture revoke

1. **More → Settings → Auto IV · AI scan → Open Auto IV**. Turn Auto IV on if
   needed.
2. Tap **Start auto IV** (Android) or **Start screen broadcast** (iOS).
3. Android: allow notifications and screen capture. iOS: choose **Trainer
   Companion Auto IV** in the broadcast picker.
4. Switch to Pokémon GO. Open an appraisal. Wait for a banner (up to 5 s).
5. Open Trainer Companion → **More → Scan history** → record the **IN BOX**
   number.
6. Switch back to Pokémon GO. Open the appraisal again if the screen changed.
7. Revoke capture while the game is in front:
   - Android: open the notification shade, find the screen-capture
     notification, tap **Stop**.
   - iOS: stop the broadcast from the red indicator or Control Center.
8. Return to Trainer Companion. Expect **LIVE → READY**, no crash, and the
   start button back.
9. **Scan history** again: the **IN BOX** number is unchanged. No new entry with
   a wrong or low-confidence read.
10. Tap Start again. On Android, grant screen capture again if asked. Confirm
    **LIVE**. Read one appraisal. Confirm a correct save.

Pass: no crash, READY after revoke, Box count unchanged, restart works.

If a wrong read saved before you revoked capture, record it as a false save.
That is a separate failure, not a recovery pass.

## 4. Pass and evidence

C10 passes when:

- all thresholds pass on both phones;
- the beta false-save log is complete.

C11 passes when all seven rows pass on both phones.

Attach to `FINISH.md`:

- the filled `ocr-200.csv` and `c11.csv`;
- the JSON exports used for p95;
- one sample screenshot per group, per language, per phone (20 in total);
- every failure, with its row and screenshot;
- recordings for C11-1, C11-3 and C11-6, plus one clean 10-screen import for timing;
- build ID or hash, OCR profile, OS versions and device models.

No card moves off **BLOCKED** until this evidence is in the C10 and C11 sections.

## 5. Known build gaps

Check these before you start. They are test constraints, not passes.

- **C11-1 to C11-3:** the default quiet hours cover 00:00. Clear them first, as
  §3 says. There is no 2-minute trigger; use the clock method.
- **C10 p95:** there is no on-screen timer. Use the JSON timestamps.

# Trainer Companion — roadmap to a finished product

Status: living plan, started 4 December 2026. This is the plan the work is
measured against. Every horizon has a goal, a small set of deliverables and exit
criteria that can be checked. Anything that does not move an exit criterion is
out of scope.

## The destination

A trainer opens Trainer Companion **before a raid, in a lift, on bad Wi-Fi** and
gets a useful answer in under ten seconds without an account:

1. What is worth doing in the next three hours.
2. Which six Pokémon to bring, for the lobby they are actually in.
3. What their collection is worth keeping, and what to do next.

An account is optional. A subscription is optional. The app never touches the
game server, never uploads a screenshot, and never presents sample data as live.
When it is finished, every screen answers: *what is this, what can I do, what
happens if I tap, and what is it based on?*

## Product principles

1. **Offline is the default.** The core loop works with the network off.
2. **The free loop is complete forever.** Scanning, box, dex, IVs, PvP ranks,
   keep/trash, the full party builder, Today, raids and local export are never
   paywalled. Pro is convenience, never accuracy.
3. **No game-server access and no game automation.** No spoofing, no
   auto-transfer, no queue priority, no impossible CP/IV saves.
4. **Honest data beats fresh-looking data.** Sources, age and sample status are
   visible; stale data pauses live claims.
5. **One hand, three taps.** A core job is reachable from a tab root in three
   taps or one Quick Find result.
6. **Local-first privacy.** Leaving the device is explicit, documented and
   optional.
7. **Performance is a feature.** Bundle and startup budgets are gates.
8. **Every feature ships with its unhappy paths:** loading, empty, error,
   offline, permission denied, and a way back.

## Where v1.0 stands

| Area | State |
|---|---|
| App | Expo / React Native 0.88, 6 tabs, 30 routes + 4 modals, Vite web harness |
| Data | 1,623 forms, 301 moves, 33 bosses, 6 events, 5 cups; 659 KB raw / 83 KB gzip |
| Core loop | Auto IV (web verified), box, dex, IV Lab (4,096 spreads), PvP ranks, triage, party builder, Today, raids |
| Social | Local-first chat, room codes, raid lobbies, trades, polls, Trainer Network, Meetups, Team Up board, local relay / optional Supabase broadcast |
| Accounts | Optional Google/Apple/GitHub, local dashboard, manual cloud backup (RLS migration + local integration suite) |
| Quality | 416 tests / 58 files, typecheck, web 408.3 KiB gzip (420 cap), native 4.06/2.94 MB gate |
| Release | CI verify job, native export gate, scheduled data refresh, admin data console |

### Shipped in the 1.0 social build (8 December 2026)

- **Trainer Network** (`/friends`) — trainer card, 12-digit code, local circle of
  up to 100 trainers, search/team/favourite filters, inline edit, recent
  raid-host suggestions, and share/copy. Codes and notes never enter a cloud
  backup.
- **Meetups** (`/meetups`) — local plan board with strict date/time validation,
  RSVP, 30-minute reminders, plain-text invites, and a chat room with an RSVP
  poll. Upcoming/past boards, a 30-plan cap, Today's next-meetup card and More
  entry points.
- **Team Up board** — opt-in publishing of an open lobby to a fixed relay room,
  with open/recent/joinable filtering, room-code joins and full/complete/stale
  cleanup. It is discovery, not a queue: no reservation, host approval or
  position, and the room code is the commitment.
- **Parity boundary** — IV scanning, PvP ranks, name generation, raid counters
  and party maths were already here. A live map, flares, global matchmaking and
  a server-mediated remote-raid queue still need location/game feeds or a hosted
  service; the app does not fake them.

### Shipped in H0 (4 December 2026)

- **Quick Find** — one field over species (EN/JA/dex number), bosses, events,
  pages and scan; ⌘K / Ctrl+K; grouped, de-duplicated, keyboard navigable,
  offline. Page results open tab roots; route results switch tabs atomically.
- **Start here** — three first-run steps derived from real local state (scan,
  party, trainer card) with a persisted Hide.
- **Shell error boundary** — a render error shows a selectable message and a
  reset instead of a blank page.
- **Navigation truth** — modal close and back restore the route's URL (or the
  tab root for a screen that only exists in-session, never `/`); Dex, Dex entry,
  Data and Pro have real paths and one parser builds them on load.
- **Docs and gates** — README updated; native caps raised deliberately to
  3.82/2.76 MB for the measured Quick Find + checklist weight.

### Started in H1 (4 December 2026)

- **Onboarding v2** — the first-run modal is three real destinations (Auto IV,
  the raid party builder, the trainer card), resolved by the same module as the
  Today checklist. Auto IV now owns `/scan`, a reloadable link; the wizard ends
  with “Explore on my own”, not a Skip. Android back steps within it and the web
  dialog traps focus.
- **Empty-state CTAs** — an empty Box opens Auto IV; an empty Saved parties
  screen opens tonight’s party builder, or the boss list when the rotation is
  empty.
- **320 px headers** — tab-root subtitles now use the full header width and stay
  on one line in EN and JA; the More segmented control no longer wraps.
- 319 tests / 46 files; web 372.5 KiB gzip (205.2 largest); native 3.82/2.76 MB
  gate green.

### Still unproven

Native OCR/Auto IV on a device; the 200-screenshot accuracy gate; hosted
Supabase OAuth and the cross-device relay, including cross-device Team Up and
meetup discovery; store billing; a live rotation feed; a weather provider;
automatic sync and hosted party pages; EAS release artefacts;
activation/retention instrumentation.

## How success is measured

Nothing is collected by default. H1 adds an **opt-in, count-only** telemetry
layer (random install id; no box contents, screenshots or identities) with a
panel showing exactly what is stored. Until then baselines are unknown and these
are goals, not claims.

| Metric | Target |
|---|---|
| Time to first saved scan | median < 90 s |
| 24 h activation | 60% of installs |
| Scan → party within 7 days | 35% |
| D1 / D7 / D30 retention | 35% / 15% / 8% |
| Quick Find use | 25% of sessions; zero-result < 8% |
| Data freshness | p95 < 6 h |
| OCR device gate | full read ≥ 98%, CP exact ≥ 99.5%, auto-save precision ≥ 99.5% |
| Crash-free sessions | ≥ 99.5% |
| Cold first paint | p75 < 2.5 s mid-tier Android |
| Native cold start | < 2 s to Today |
| Store rating | ≥ 4.6 |
| Silent uploads | 0 |

## Horizons

| Horizon | Theme | Window | Exit in one sentence |
|---|---|---|---|
| H0 | Find anything, start anywhere | shipped | A stranger can search the app and knows the first three things to do. |
| H1 | Daily-driver polish | next 14 days | No dead ends, no unlabeled controls, no ambiguous first run. |
| H2 | Truthful data | days 15–45 | A real, signed, versioned feed with a ≤ 6 h freshness SLO and rollback. |
| H3 | Confidence on device | days 45–90 | Native OCR passes a 200-screen device gate and ships through EAS. |
| H4 | Social that ships | days 90–150 | Private-enough rooms, trade matching, hosted pages and opt-in sync. |
| H5 | Platform and business | days 150–240 | Billing, widgets/Live Activity, localization and a store launch. |
| v2.0 | Finished | month 9–12 | Every Pro row real or removed; every claim proven; supportable. |

### H1 — Daily-driver polish (next 14 days)

1. **Onboarding v2** (shipped 4 Dec): each Start here step deep-links to its
   destination; empty Box/Parties have the same call to action; the modal ends
   with “Explore on my own”, not a dead Skip.
2. **Accessibility**: labels on every icon control, selected state on the tab
   bar, 44 px targets, large text, reduced motion, contrast re-check.
3. **Unhappy paths**: empty, loading, error and offline states for Box, Dex,
   Scans, Parties, Raid Hub and Chat; a reload escape hatch on the boundary.
4. **Quick Find**: recent searches (local, five, clearable), no-result paths to
   Dex and the boss list, hardware keyboard on native.
5. **Deep links**: every screen has a stable path and survives reload; party
   links open the invite modal.
6. **Settings IA**: Trainer / Scanning / Data & privacy / About, version, build
   and a What’s new screen.
7. **Instrumentation v0**: opt-in counts only, local buffer, transparency panel.
8. **Release checklist**: the gate below lives in the repo and is used per build.

Exit: fresh install → saved scan → party in ≤ 3 minutes signed out; every
interactive element named; every route has documented states; 250+ tests and
budgets green; version and What’s new reachable in two taps.

### H2 — Truthful data (days 15–45)

- Licensed rotation ingestion for bosses, events and cups with fixtures and diff
  review; sample data only as a labelled fallback.
- Bundle contract v2: semver, hash, signature, minimum app version, atomic swap
  and rollback.
- Remote refresh with ETag/brotli, native background task, web
  stale-while-revalidate; a failed refresh keeps the last good bundle.
- Freshness SLO p95 < 6 h; source health as a first-class screen.
- Admin publish workflow with diff, approve, publish, rollback and audit log.
- Weather: ship one provider with manual override, or remove the device option.
- Catalogue stays ≤ 110 KiB gzip / ≤ 75 KiB brotli.

Exit: a real bundle with `sampleRotation: false`; offline, corrupt, bad-signature,
downgrade and rollback tests all pass; 7-day freshness run; admin rollback
exercised; the weather setting is truthful.

### H3 — Confidence on device (days 45–90)

- Device matrix: four Android tiers incl. an OEM skin; three iPhone sizes; two
  current OS versions.
- 200-screenshot gate: 100 per platform, 20 each EN/JA; CP, species, IVs,
  full-read, auto-save precision/recall, p50/p95 latency.
- Per-device calibration and signed profile updates with offline fallback.
- Auto IV lifecycle: foreground service, permission denial, battery
  optimisation, ReplayKit start/stop, app backgrounding; no low-confidence save.
- EAS project, signing, internal tracks, versioning, JS-only OTA policy,
  rollback, CI builds.
- Opt-in crash reporting (counts + stacks only), symbol maps per build.
- Device performance: cold start, scan latency, memory on the low tier.
- Store asset drafts and privacy labels.

Exit: gate thresholds met on devices; 1,000 beta reads with false-save < 0.5%
and zero impossible saves; internal builds install/update/roll back; crash-free
beta ≥ 99%; cold start < 2 s p75.

### H4 — Social that ships (days 90–150)

- Decide and document room privacy: recommended private, invite-only rooms with
  E2E message bodies and a relay that only routes ciphertext. If E2E cannot ship
  in the window, keep the public-relay disclosure, rename the feature honestly
  and add blocking/reporting before calling it social.
- Report, block, leave, room deletion, rate limits and a documented abuse path.
- Trade matching (Pro): opt-in wishlist/spare matching, per-field visibility,
  never an automatic box upload.
- Hosted party pages (Pro): signed, expiring, read-only, no account to view.
- Automatic sync (Pro): opt-in, per-record conflict resolution, tombstones,
  device list and revoke. Manual backup stays free.
- Self-serve account deletion via a server-side function; export offered first.
- Security review: RLS, token storage, replay, deep-link hijacking, rate limits,
  dependency audit.

Exit: two real devices on different networks with no message loss; documented
threat model; opt-in trade matching with a report path; sync conflict suite and
verified deletion; 100 concurrent rooms / 1,000 messages load test.

### H5 — Platform and business (days 150–240)

- RevenueCat products mapped to the nine rows, restore, grace, refunds,
  localized prices, server-side receipt validation, plain-language paywall.
- Widgets and Live Activity for the next raid and current party, deep-linking to
  the right screen.
- Five additional locales, pseudo-locale screenshots, Japanese QA, translation
  memory.
- Tablet/foldable layouts; landscape only where it earns its place.
- Accessibility certification: VoiceOver/TalkBack scripts, large text, contrast,
  reduced motion, switch control.
- Support runbook, FAQ, opt-in crash/funnel dashboards.
- Store listing, screenshots, video, privacy policy, terms, support URL, age
  rating, legal review, fan-tool disclaimer.

Exit: sandbox purchase/restore/cancel/refund on both stores with offline
entitlement; widget updates within 15 minutes and opens the right screen; five
locales with no truncation; store review passed; support runbook live.

## v2.0 — finished

- All nine Pro rows real or removed; no row is a promise; the free loop intact.
- Every “still unproven” item closed or re-labelled; data real, signed and
  within SLO.
- Zero known P0/P1 bugs; crash-free ≥ 99.5%; cold-start targets met;
  accessibility and localization QA passed; 200-screen gate published.
- Billing compliant; store listings live; support, privacy, terms and data
  ledger public.
- A new trainer installs, scans, builds a party and joins a raid without help in
  under five minutes.
- Activation and retention targets met for eight consecutive weeks, or the
  roadmap revised with the evidence that replaced them.
- The “never” list untouched: no paywalled accuracy, scanning or party builder;
  no ads in a live event; no game-server access.

## Release gates (every build)

**Build**: typecheck; full test suite; `perf:native`; `perf:budget`; web and
admin production builds when touched.

**Experience**: EN and JA copy; loading/empty/error/offline/permission states;
accessible names and 44 px targets; reduced motion; primary job in three taps or
one Quick Find result.

**Truth and privacy**: provenance and stale/sample labels correct; data map
updated; no secrets in the client; no new network call without disclosure.

**Release**: version and What’s new; rollback path exercised (web cache, native
build, data bundle); device smoke test recorded or explicitly marked unrun.

## Risks

| Risk | Mitigation |
|---|---|
| IP/ToS action | No game-server access, no official art, disclaimer, legal review before monetization |
| Upstream data licence change | Source ledger, fixtures, validation, sample fallback, replaceable adapters |
| OCR regression on a device | 200-screen gate, per-device profiles, confidence floor, manual fallback, beta cohort |
| Public relay privacy incident | Private/E2E rooms or honest rename + moderation; no plaintext archive |
| Billing rejection/refund abuse | Server-side receipt validation, compliant copy, grace periods |
| Bundle growth | Existing gates, lazy chunks, measured caps, weight noted in review |
| Single-maintainer bus factor | CI, docs, admin tooling, reproducible fixtures, this plan |
| Scope creep / fake Pro rows | Nine-row contract, “never” list, horizon exit criteria |
| Native build environment | EAS cloud builds, documented prebuild, CI export gate without SDK |
| Live data outage | Last-good bundle, stale banner, paused live claims, source health |

## The next ten working days

1. Onboarding v2 and empty-state CTAs (2 d).
2. Accessibility audit and fixes (2 d).
3. Quick Find recents, no-result paths, native hardware keyboard (1 d).
4. Deep-link coverage and reload checks (1 d).
5. Settings IA, version and What’s new (1 d).
6. Instrumentation v0, opt-in and local (2 d).
7. Release checklist and changelog template (0.5 d).
8. Error/offline audit with an escape hatch (1 d).
9. EN/JA copy pass (1 d).
10. Fresh-install Playwright E2E in CI (1 d).

## What we will not build

Game automation, spoofing, auto-transfer or game-login features; paywalled
accuracy, scanning, party building or local export; ads during a live event;
queue priority or paid speed; unlicensed leak/scrape feeds; a second settings
screen for every feature; a chat that calls itself private while the relay can
read it.

## Cadence

Weekly: one horizon, one deliverable at a time; Friday demo against its exit
criteria; update this file with evidence. Every release: the gates. Monthly:
re-score metrics, prune the backlog, re-check risks. Quarterly: decide whether
the v2.0 date holds and what evidence changed the plan.

# Store readiness — Trainer Companion

Status: **not submitted; draft aligned to v1.1.1, 17 December 2026.** No Apple,
Google, EAS or store account exists in this workspace. This is the checklist
that turns the v1.1.1 web and native build into a reviewable listing. Every
**NEEDS YOU** item needs the owner, an account or counsel; code alone cannot
close it.

Related: [`DATA_MAP.md`](DATA_MAP.md), [`../PRIVACY.md`](../PRIVACY.md),
[`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md),
[`../apps/mobile/BETA.md`](../apps/mobile/BETA.md),
[`../FINISH.md`](../FINISH.md) C13.

## Decisions before a listing

| Decision | Why it blocks the store | Status |
|---|---|---|
| Privacy policy and terms URLs | Apple/Google require a public privacy policy; terms are expected | **NEEDS YOU** (counsel) |
| Licence for the app/repo | The repo has no `LICENSE`; distribution rights need a decision | **NEEDS YOU** |
| Community relay in the shipped binary | Determines whether messages are "collected" and how the relay is disclosed | **NEEDS YOU** |
| Pro / billing | The Pro page lists five working local rows and says billing is not connected; store billing will fail review until H2 is done | **NEEDS YOU** |
| Age rating and target audience | Public chat/UGC may raise the rating; children's policy applies | **NEEDS YOU** (counsel) |
| Legal review of the fan disclaimer, trademarks and content rights | Unofficial fan tools have IP risk | **NEEDS YOU** |
| Support inbox and URL | Public URL is [SUPPORT.md](https://github.com/Bindles/trainer-companion/blob/main/SUPPORT.md) and GitHub Issues; the email shown in the app must exist and be monitored, or be replaced | **NEEDS YOU** (email); public URL ready |

## App identity and version

- Bundle/package: `com.trainercompanion.app` (already in `app.json`).
- Display name: **Trainer Companion**; scheme `trainercompanion`.
- Orientation: portrait; iOS tablet support is **off**; Android phone form
  factor. Do not claim tablet support.
- Version `1.1.1`, build number / version code `1` today (no store upload yet).
  Raise both for every upload; never reuse them. On a native upload, raise the
  build number/version code; the web release does not use them.
- The About screen must match the tag (`apps/mobile/src/version.ts`).
- A store build must come from a shipped tag. The latest shipped tag is `v1.1.1`;
  build the next store candidate from that tag and do not build from `v1.1.0`
  or earlier.

## Apple App Store

| Item | Requirement | Status |
|---|---|---|
| Apple Developer account | Team, bundle id, certificates/profiles | **NEEDS YOU** |
| App Privacy answers | Match [`DATA_MAP.md`](DATA_MAP.md); see the mapping below | **NEEDS YOU** (counsel) |
| Privacy policy URL | Public, reachable, covers account/backup/relay | **NEEDS YOU** |
| Age rating | UGC/chat, optional account; answer the questionnaire honestly | **NEEDS YOU** |
| Content rights | No official artwork; fan disclaimer; trademark review | **NEEDS YOU** (counsel) |
| Encryption / export compliance | HTTPS/standard crypto; confirm `ITSAppUsesNonExemptEncryption` and the exemption | **NEEDS YOU** |
| Review notes | Core works signed out; optional account/relay; sample data labelled; no IAP | **DO** (draft below) |
| Demo account | Only if reviewers need cloud backup; core needs none | **NEEDS YOU** (optional) |
| Screenshots | 6.9-inch and 6.5-inch iPhone, portrait; no official art | **NEEDS YOU** (assets) |
| App icon | 1024×1024, no transparency, no official art | **NEEDS YOU** |
| Description / keywords / What's New | Honest, no "official", no unsupported claims | **DO** (draft below) |
| Support URL | A public page or monitored email; GitHub Issues / SUPPORT.md is ready | **NEEDS YOU** (email inbox) |
| Phased release | 7-day automatic; halt criteria below | **NEEDS YOU** |
| Privacy manifest / SDK disclosures | Expo/Supabase/notifications/image picker; confirm required-reason APIs | **DO** (verify in the archive) |
| Account deletion | In-app local erase + support identity request; URL in the listing | **DO** (support flow exists) |

## Google Play

| Item | Requirement | Status |
|---|---|---|
| Play Console account | App, package, signing (Play App Signing) | **NEEDS YOU** |
| Data safety form | Match the mapping below; encryption in transit; deletion | **NEEDS YOU** (counsel) |
| Privacy policy URL | Public and reachable | **NEEDS YOU** |
| Content rating | UGC/chat questionnaire; likely Teen, confirm | **NEEDS YOU** |
| Target audience | Not directed to children; confirm | **NEEDS YOU** |
| Ads | No ads in this build | **DO** (declare none) |
| News / health / financial / COVID | Not applicable | **DO** (declare no) |
| Permissions declaration | `READ_MEDIA_IMAGES`, `POST_NOTIFICATIONS`; photo picker; no location | **DO** (verify) |
| Account deletion URL | Local erase + support identity deletion; public URL | **NEEDS YOU** |
| UGC policy | Report/block are local; no server moderation; public relay disclosure | **NEEDS YOU** (policy review) |
| App access | Core works signed out; give review steps for optional account/relay | **DO** (draft below) |
| Screenshots | Phone, portrait; no official art | **NEEDS YOU** |
| Feature graphic / icon | 1024×500 / 512×512, no official art | **NEEDS YOU** |
| Staged rollout | 10% → 50% → 100%; halt on crash/ANR or support spike | **NEEDS YOU** |

## Privacy label mapping (draft for counsel)

Apple categories and Google Data safety answers must match the **shipped**
build. If the community relay is not in the binary, messages are not sent to the
publisher; if it is, they are. Do not label data as "not collected" if the app
transmits it to a project the publisher operates.

| Data | Collected? | Linked to identity? | Purpose | Shared? | Tracking? | Notes |
|---|---|---|---|---|---|---|
| Account email, name, avatar, provider id | Only if the user signs in | Yes | App functionality (account, backup) | Supabase/host as processor | No | Optional; core signed out |
| Box history and alert rules (Pro) | No | — | Local Pro features only | — | — | In local JSON exports; excluded from cloud backups; cleared by cloud restore / Delete everything |
| Favourite colour marks, raid flares, raid groups, catch feed | No | — | Local features | — | — | Marks travel with a manual cloud backup; flares, groups and catch feed are excluded; catch feed shares only on an explicit tap |
| Box, parties, portable settings in a cloud backup | Only if the user taps **Back up now** | Yes | App functionality (backup/restore) | Supabase | No | Up to 5 snapshots; user can delete |
| Chat text, room/trainer codes, raid/trade/poll cards | Only if a relay is configured and the user sends | Yes (handle/code) | App functionality (cross-device rooms) | Supabase Realtime; public channel | No | Live frames; no app archive; not E2E |
| Photos/screenshots | No | — | On-device OCR only | — | — | Photo picker permission; no upload |
| Usage counts | No | — | Local only | — | — | No analytics endpoint |
| Diagnostics/crash logs | No | — | — | — | — | No crash SDK |
| Search history | No | — | Local Quick Find recents | — | — | Not collected |
| Identifiers | User id if signed in; no advertising id | Yes | Account | Supabase | No | Install id for local metrics is random and local |
| Purchases | No | — | Billing not implemented | — | — | Do not claim Pro is purchasable |
| Location, contacts, health, browsing history | No | — | — | — | — | Not requested |

Also declare:

- **Encryption in transit:** yes (HTTPS/TLS). At rest: Supabase and the device's
  OS storage; no custom client encryption.
- **Data deletion:** local **Delete everything**, **Delete all backups**, and a
  support request for the account identity. Provide the public deletion URL.
- **Data sharing/sale:** no sale, no ads, no tracking. Supabase and the host are
  service providers; their terms and regions must be in the privacy policy.
- **Children:** not directed to children; UGC/chat means the target-audience and
  age-rating answers need counsel.

## Review notes (draft)

Use this in App Store Connect / Play Console:

> Trainer Companion is an offline-first, unofficial fan tool. No account is
> needed: tap **Not now** on the first-run sheet and use Today, Box, Dex, Raids
> and Battle. A demo box is seeded in the browser harness only; the native app
> starts empty. Optional sign-in enables manual cloud backup; no automatic sync.
> The optional cross-device relay is a public Supabase Realtime channel and is
> **not** end-to-end encrypted; the app shows that warning. The rotation, bosses
> and events in this build are labelled sample data, not a live feed. There are
> no ads, no in-app purchases and no official artwork. The Pro screen lists five
> working local features; automatic sync is not built and not sold. Report/block
> are local; support is https://github.com/Bindles/trainer-companion/issues and
> `SUPPORT.md` (the in-app `support@trainercompanion.app` address needs owner
> confirmation).

If the reviewer needs an account, provide a test account and a test relay
project in the review notes; never put a service-role key there.

## Listing copy (draft, review before use)

**Short (≤ 80 characters):** Offline Pokédex, IV scanner, PvP ranks and raid
parties — no account needed.

**Full (first paragraph):** Trainer Companion is an unofficial, offline-first
companion for Pokémon GO. Scan an appraisal on the device, keep a real
collection, rank it for PvP, build a six-Pokémon raid party for your lobby and
see what is worth doing next. The free core loop works without an account; an
optional account adds manual cloud backup, and an optional relay connects rooms
across devices. It is a fan-made tool and is not affiliated with Nintendo, The
Pokémon Company or Niantic.

Do not use "official", game logos, sprites or screenshots of official artwork.
Use the app's own type-coloured monograms and real app screens.

## Assets

- [ ] iOS 1024×1024 icon; Android 512×512 icon and 1024×500 feature graphic.
- [ ] iPhone 6.9-inch and 6.5-inch screenshots, portrait, English and Japanese.
- [ ] Android phone screenshots, portrait, English and Japanese.
- [ ] Optional 15–30 s preview video showing local scan/party/Today.
- [ ] No official art, logos, sprites or copyrighted screenshots.
- [ ] Store text follows the fan disclaimer and privacy policy.

## Rollout and halt

- **iOS:** 7-day phased release. Halt for a crash/launch failure, auth or backup
  data loss, or a privacy issue.
- **Android:** 10% → 50% → 100%, at least 24 h per step. Halt for the same.
- **Signals:** store vitals (crash-free, ANR), support inbox, production smoke,
  and the backup/restore spot check. This build has no remote crash reporter, so
  store vitals and support are the only launch signals.
- **Rollback:** previous signed build/update; web previous artifact; data
  previous bundle. See [`OPERATIONS.md`](OPERATIONS.md).

## What only you can provide

- Apple/Google/EAS accounts, signing and a macOS build host.
- Counsel-reviewed privacy policy, terms, age rating, content rights and fan
  disclaimer.
- The decision on the community relay and on Pro/billing.
- Store assets, screenshots and a monitored support URL/inbox.
- Test devices for C10/C11/C13 and a two-device relay check.
- A final privacy-label review against the exact shipped binary.

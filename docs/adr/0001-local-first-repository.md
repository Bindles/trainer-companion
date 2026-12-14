# ADR 0001 — A local-first repository behind one interface

- **Status:** Accepted
- **Date:** 14 December 2026
- **Deciders:** Project owner

## Context

The core loop — scan, box, PvP ranks, party, Today, raids — must work with the
network off. The collection is personal data, so silent uploads are not
acceptable. The same product runs on iOS, Android and the web, with different
storage engines: SQLite on native, IndexedDB (with a localStorage fallback) on
web. The screens must not know which one is underneath. A saved collection is
hard to replace, so a failed write or a second tab must not destroy data.

## Decision

Use one `Repository` interface (`apps/mobile/src/db/types.ts`) for every read and
write of box, parties, scans, settings, entitlement and chat. Screens read a
snapshot from `AppProvider` and act through typed save methods; they never open
SQLite, IndexedDB or `localStorage` for user data.

- Native uses `user.db` for the collection and a separate, disposable
  `catalog.db` for the catalogue replica. All app writes pass through one write
  lock.
- Web uses a memory repository over an IndexedDB store with one record per
  top-level part, one record per chat message, a revision and an order list. A
  save writes changed records in one transaction and compares the revision, so
  a stale tab cannot overwrite a newer one. A failed write leaves a per-tab
  localStorage fallback that the next load migrates.
- Without IndexedDB, the same repository uses a localStorage store. If native
  SQLite cannot open, the app falls back to an in-memory repository for that
  session and warns.
- Full import uses `replaceSnapshot`; cloud restore uses `replacePortable` so
  scans, chat, entitlement and other local tables are not deleted.
- Deletes are soft (`deletedAt`) until the data is purged or replaced.

## Consequences

- Screens stay portable and testable; the memory repository runs the same rules
  in Node tests.
- Offline is the default. Cloud sync is an explicit, separate feature, not a
  hidden dependency.
- The app needs two storage implementations, schema migrations and recovery UI.
  A storage failure is a visible state with retry and export, not a silent
  fresh start.
- A stale tab loses the race by design. The conflicting edit is retained and
  reported rather than applied over newer data.
- Web users can leave a full fallback copy in localStorage after a failed
  write. The data map lists it, and Delete everything removes it when the
  primary store accepts the empty state.

## Alternatives considered

- **Cloud-first database.** Rejected: breaks the offline promise, adds a
  backend and turns a private collection into an account requirement.
- **A single AsyncStorage/localStorage blob.** Rejected: a chat send would clone
  the whole box, and one failed write would risk the collection. The split
  records and revision check exist to avoid that.
- **SQLite on the web through WASM.** Not adopted: it adds a large runtime and a
  second persistence stack for no user-visible gain; IndexedDB already gives
  transactional records.
- **Per-screen storage calls.** Rejected: parity, tests and recovery would
  fragment across screens.

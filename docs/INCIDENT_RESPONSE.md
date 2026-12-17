# Incident response — Trainer Companion

Status: **working plan ready for owner/counsel review, 17 December 2026.** This
is a small, solo-maintainer plan for an offline-first app with one optional
Supabase backend. It is not legal advice. Counsel must review the notification
section before launch. The public status channel is [`STATUS.md`](STATUS.md).
Related: [`OPERATIONS.md`](OPERATIONS.md), [`STATUS.md`](STATUS.md),
[`../SUPPORT.md`](../SUPPORT.md), [`../PRIVACY.md`](../PRIVACY.md),
[`../SECURITY.md`](../SECURITY.md), [`DATA_MAP.md`](DATA_MAP.md).

## Principles

1. Protect people and their data first; protect the service second.
2. Stop the harm, preserve evidence, then explain.
3. Do not speculate in public. Say what is known, what is not, and when the next
   update will come.
4. No silent fixes for a data exposure, a lost backup or an auth bypass.
5. A public relay message is public. Do not promise deletion from other people's
   devices or from provider logs.

## Severity

| Level | Examples | Acknowledge | First update |
|---|---|---|---|
| **P0** | Confirmed data loss/corruption; cross-account backup exposure; auth/RLS bypass; shipped secret or signing key; malicious build | 24 h | As soon as containment starts |
| **P1** | Web or API down for most users; cloud backup uploads lost; widespread relay failure; store removal; privacy bug with a limited audience | 1 business day | 48 h |
| **P2** | One feature broken; startup over budget; a single-account backup issue; a broken route | 3 business days | Next release note |
| **P3** | Cosmetic, docs, a workaround exists | Next release | Release note |

If unsure, start at P1 and upgrade after triage. A possible privacy or security
issue is never P3.

## Roles

| Role | Owner | Notes |
|---|---|---|
| Incident lead | Maintainer | Declares severity, owns the timeline and decisions |
| Scribe | Maintainer or backup | Timestamped notes; no personal data in the public record |
| Comms | Maintainer | One channel; no side debates |
| Backup | **TBD — name one** | Takes over if the lead is unavailable |
| Counsel | **TBD** | Notification and wording |
| Host / Supabase | Their support | Logs, isolation, project recovery |

A solo maintainer cannot be on call 24/7. The plan is best effort; the backup
and counsel names are required before a public launch.

## First 30 minutes

1. **Confirm.** Reproduce or corroborate. Record time, build hash, route,
   account/project, and what a user sees. Do not test on a real user's data.
2. **Contain.**
   - Web: roll back to the previous artifact or disable the affected route/feature.
   - Auth/RLS: disable the provider or rotate the public key; never ship a
     service-role key. If a secret leaked, revoke it and rotate signing keys.
   - Relay: remove the community relay values, tell users **Use local only**, or
     restrict the Supabase project.
   - Backup: stop uploads/deletes if data integrity is in doubt; preserve the
     rows; do not run a destructive SQL "fix" without a backup.
3. **Preserve.** Keep logs, request IDs, hashes, screenshots and the affected
   artifact. Do not paste personal data into a public issue. Restrict access.
4. **Assess.** Who is affected, what data, for how long, and is it still
   happening? Check the data map for what the component can see.
5. **Notify internally.** Lead, backup, counsel, host/Supabase support. Decide
   whether user notice is needed now.

## Playbooks

### Lost or corrupted local data

- Stop writes; do not tell the user to clear the app.
- The app has a recovery export for an unreadable IndexedDB/local snapshot and
  a per-tab dirty fallback. Guide the user to **Export recovery file** before
  any retry.
- Preserve the database/fallback; ask for the export only with consent.
- If a build caused it, halt/rollback the web deploy or store rollout.

### Cross-account backup exposure / RLS failure

- Treat as P0. Disable cloud backup in the build or revoke the table grants.
- Preserve the Supabase audit/API logs; identify the query and the policy.
- Do not delete rows until the scope is known; take a database backup.
- Rotate keys only if a secret (not the public key) leaked.
- Counsel decides notification; GDPR may require a regulator notification
  within 72 hours where it applies, and other laws have other clocks.

### Secret or signing-key leak

- Revoke the secret/key at the provider first, then remove it from the build and
  history. A public client key (`sb_publishable_…`/anon) is not a secret; a
  `sb_secret_…`, service-role key or signing key is.
- Rebuild, re-sign, and invalidate the old artifacts. Check CI logs and caches.
- If users' data could be accessed, treat it as a privacy incident.

### Auth outage or redirect hijack

- Check Supabase Auth status, allowed redirect URLs and the Worker's
  `/auth/freebuff/*` routes.
- Disable the affected provider rather than leaving a broken loop.
- Do not loosen redirect validation to "make it work". A wildcard redirect is a
  vulnerability.

### Public relay abuse

- The app has local block/report only; there is no server moderation.
- Preserve evidence with consent; do not amplify the content.
- Remove the community relay from the build, tell users **Use local only**, or
  restrict the Supabase project. A public key cannot be revoked per user.
- If private data was posted, follow the privacy path.

### Host or CDN outage

- Confirm with the host status and a direct request. The native app and local
  data are unaffected.
- Do not redeploy during an outage unless the artifact is the cause; a redeploy
  can deepen the incident.
- After recovery, run the 24-check smoke and check the service worker cache.

### Supply-chain or dependency incident

- Use the security workflow/CodeQL/dependency review results.
- Pin or remove the dependency; rebuild; run the full gate; rotate any exposed
  token.
- If a malicious artifact shipped, halt the rollout and publish a clean build.

## Notification

- **Users:** a short status note in [`STATUS.md`](STATUS.md), the app's release
  notes and the project's support channel. Say what happened, what data, what
  you did, what users should do, and when the next update comes. Do not include
  another user's data.
- **Stores:** follow Apple/Google incident and data-safety rules; update the
  privacy labels if the data practice changed.
- **Regulators:** counsel decides. GDPR may require a 72-hour notification where
  it applies; other jurisdictions differ. This document does not set the legal
  deadline.
- **Providers:** open a Supabase/host support ticket; preserve the ticket id.
- **Security researchers:** use the private advisory; agree on a disclosure
  date; credit only with consent.

## Recovery and closure

1. Fix the cause, add a regression test (unit, E2E, RLS or backup round trip),
   and deploy through the release checklist.
2. Verify with the real path that failed: a second account, a restored backup, a
   reloaded route, a real relay room. "The build is green" is not enough.
3. Restore service, then restore normal monitoring. Watch the next 24 h and 7 d.
4. Write a postmortem within 7 days for P0/P1; within 30 days for P2 if useful.

## Postmortem template

```
Incident:            <short name>
Severity:            P0 / P1 / P2 / P3
Date / duration:     <start> to <end>, <timezone>
Build / commit:      <version, hashes>
Detected by:         <smoke, user, review, provider>
Impact:              <users, data, duration, regions>
Root cause:          <one paragraph, no blame>
What worked:         <containment, recovery, comms>
What failed:         <gaps>
Timeline:            <timestamped facts>
Evidence:            <links, ticket ids, hashes; no personal data>
Fixes:               <code, test, process>       Owner / date
Notification:        <who, when, channel, counsel decision>
Follow-ups:          <tasks with owners>
```

## Drill schedule

- Quarterly: roll back the web artifact, run smoke, restore a local export, and
  run one RLS two-account check when a project exists.
- Before a store launch: test account deletion, backup deletion and sign-out on
  every device.
- Record each drill date and result in `FINISH.md` C13 or this file.

**Drills run on 17 December 2026:**

- Local JSON backup/restore (`scripts/drill-backup-restore.ts`): profile A
  exported an edited 24-item Box and 4 seeded chat rooms; fresh profile B
  imported and matched them.
- Web-cache rollback (`scripts/drill-rollback.ts --previous /tmp/tc-v110-dist`):
  v1.1.0 → v1.1.1 → v1.1.0 changed the entry and cache each way; the catalogue
  hash was unchanged. Production was not rolled back.
- The cloud backup drill, RLS two-account check and native rollback stay open
  with C8, C13 and the owner device passes.

## Contacts

- Security report: private advisory per [`../SECURITY.md`](../SECURITY.md).
- Public support and status: [GitHub Issues](https://github.com/Bindles/trainer-companion/issues),
  [`../SUPPORT.md`](../SUPPORT.md), [`STATUS.md`](STATUS.md).
- Privacy/account: `support@trainercompanion.app` (not confirmed monitored yet).
- Host: Freebuff Sites support.
- Backend: Supabase support.
- Legal: **TBD counsel**.
- Backup maintainer: **TBD**.

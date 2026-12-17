# Documentation

Start with the [README](../README.md) for the product and the
[blog](../blog/README.md) for the build log. This folder holds the records that
need a stable path: the risk model, the data map, the release rules and the
operating notes.

| Document | What it answers |
|---|---|
| [Architecture](ARCHITECTURE.md) | The module map, data flow, repository boundary, platform split and where a new feature belongs. |
| [Performance](PERFORMANCE.md) | Why the 7× / 4× startup target is not reachable in this shell, and what the Quick Find cache actually saved. |
| [Threat model](THREAT_MODEL.md) | What the app protects, where trust boundaries sit, and what is still residual risk. |
| [Data map](DATA_MAP.md) | What stays on the device, what can leave it, and which cloud paths are optional. |
| [Status](STATUS.md) | The project status note: current release, service state, known limits and how to check. |
| [Operations](OPERATIONS.md) | Local health checks, deploy checks, drill records, rollback notes and the free-tier limits. |
| [Incident response](INCIDENT_RESPONSE.md) | Who does what when a release, relay or data source is wrong. |
| [Release checklist](RELEASE_CHECKLIST.md) | The exact gate order, artifact record and deploy approval rule. |
| [Store readiness](STORE_READINESS.md) | What is ready for a store listing and what still needs an owner decision. |
| [Screenshots](screenshots/README.md) | How the public screenshots are captured, and how the 1200×630 share card is generated from them. |

## Reading order

1. [Why the app exists](../README.md#why-this-exists) and [how it works](../README.md#how-it-works).
2. [What is live, and what is not](../README.md#what-is-live-and-what-is-not).
3. The [architecture](ARCHITECTURE.md) and the [ADRs](adr/) behind it.
4. The [finish board](../FINISH.md) for the 13 release cards.
5. The [roadmap](../ROADMAP.md) and [complete-product plan](../PLAN-100.md).
6. This folder for the risk, privacy and release records.

## A note on evidence

A document is not a gate. A card moves only when the check in
[`FINISH.md`](../FINISH.md) passes and the evidence is written down. Numbers in
these files name the profile and the command that produced them. If a result is
noisy, the text says so. If a target was missed, the text says that too.

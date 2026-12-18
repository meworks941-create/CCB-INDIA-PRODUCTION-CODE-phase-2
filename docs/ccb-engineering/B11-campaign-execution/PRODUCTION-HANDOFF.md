# B11 production integration handoff

## Source of truth

The demo stores campaigns, applications and professional collaborations in the shared CCB browser state. The C13 restore path rehydrates deliverables and event history, and the B10 restore path validates commercial snapshots. Portfolio publication and disclosure use the existing C14 store. Execution has no separate local data store. B01, B05 and B11 compute current views from source rows.

Keep existing domain contracts stable during integration. In particular, preserve B07 campaign and requirements revisions, C12 relationship identity, B10 frozen terms and exact minor units, C13 deliverable IDs and transition events, C14 disclosure policies, and C15's distinction between internal content IDs and provider media IDs.

## Logical entities and keys

| Grain | Identity and relationship | Scope, lifetime and reads |
| --- | --- | --- |
| Campaign with revision | Campaign ID linked to immutable Brand tenant ID. Business terms refer to a campaign and requirements revision. | Brand controls stage. Creator discovers the eligible listing projection. Index Brand and lifecycle. Preserve historical campaign references after closeout. |
| Application or invitation | Existing application ID belongs to a Creator and campaign. Enforce distinct eligible relationship per campaign and Creator. | Both participants read the business relationship. Internal selection notes remain Brand-only. Index campaign and Creator stages. |
| Accepted offer and agreement | Offer ID and version are unique within a negotiation. The one confirmed agreement references exact offer and both participant acceptances. | Both participants read frozen scope and compensation. Store business records under the applicable business retention policy. |
| C13 collaboration | Collaboration ID linked uniquely to the qualifying application and agreement. | Participants have their own scoped views. Access remains available after portfolio unpublication. Index by Brand, Creator, application and campaign. |
| Agreed line and assignment | Agreement line and stable ordinal identify one unit. Existing unit-one IDs survive the B10 transition. | Required scope and deadline come from the agreement. A unit inherits collaboration access. Index collaboration and current state. |
| Submission version | One version per deliverable and sequence. Store the prior version and the operation key. | Restrict to participants. Retain metadata, captions and approved public references according to business policy. |
| Review decision and revision round | Review binds to one exact submission and unit and records actor and decision time. One revision round per distinct reviewed unit/version. | Restrict to participants. Index current pending review, submission version and time. Derive allowance consumption from the authorized review history. |
| Publication association | Unit and submission version link to a separately verified provider media ID and creator account. | Preserve legitimate business reference. Provider confirmation requires trusted ownership and proof. Qualify duplicate, changed and overlapping associations before analysis. |
| Analytics fact and grant | Provider media ID, connected account, observation definition, scope, provider version and exact period define comparability. Grant binds owner, Brand, collaboration, account, metrics and release revision. | Authorize at read time. Respect the existing 60-day analytical observation window. Revoke outputs on current consent or account changes. Do not retain creator media bytes. |
| Workflow event and summary | Durable event identity is scoped to the workflow and operation. Read models derive from current eligible joins. | Audit actor, target, revision, operation and timestamp. Build scoped, invalidatable summaries. Avoid persisting duplicate progress snapshots. |

## Transaction requirements

1. Authenticate the request as an immutable Brand or Creator identity. Check tenant membership and the exact participant relationship for every access. Business history and analytics require separate authorization decisions.
2. On start, validate the current accepted agreement and apply unique assignment keys in one transaction. A repeat returns the same assignment set.
3. On submission or review, compare expected revision and current submission ID while holding the relevant rows or using serializable isolation with safe retries. Atomically append the event, update unit state and enforce revision allowance. Bind the idempotency key to the actor, command and payload.
4. On completion, recheck current units and dependency graph in the same commit as collaboration and application updates. To complete a campaign, recheck the B07 rules and all related obligations transactionally. Account for concurrent submissions, open applications and unfulfilled assignments.
5. Supply a trusted provider adapter that verifies receipt ownership and explicit unit-to-content association. Keep analytical facts in C04/C15 and return only authorized projections. Revalidate current grants, release revision, observation retention, association changes, and revocation. The browser sample has no authenticated grant or live provider observation service.
6. Train operational owners on the distinction between human review, Creator-reported publication, provider confirmation, agreement and payment. Establish business retention, deletion and audit policies before deploying authenticated storage.

Duplicate risks include rebuilding assignments from mutable campaigns, counting each submission version as a delivered unit, adding cumulative snapshots, treating a media reference repeated on several units as distinct evidence, and writing reviews through the legacy application or Studio status APIs. Use stable identities and transactionally validated joins. Preserve compatibility for older C13 histories without claiming that previously unrecorded evidence exists.

The handoff defines boundaries, invariants and candidate indexes for a later integration phase. Browser storage does not enforce multi-user isolation or multi-tab transactional writes. There is no authorized durable sharing channel for private unpublished media in the current demo.

## E11 notification integration

Committed source evidence can feed E11 using typed resource and ownership references. Co-commit the permanent source transition, idempotent receipt and publication intent, then recheck current source access independently at the notification boundary. [E11 transactional outbox and notification handoff](../E11-notifications/PRODUCTION-HANDOFF.md)


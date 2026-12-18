# E02 handoff for DA01–DA10

## Identity, ownership and integrity

The local aggregate key is the ordered tuple of Creator ID and Brand organization ID. One Creator can have many Brand pairs and vice versa. Each pair must reference one canonical Creator and one organization, with a unique constraint on the tuple. Retain E01's user and organization membership identities. Every Brand command records the authorized employee and organization. Identity strings derived from profile names, emails or handles cannot establish authority.

Each applied command has a required actor, side, pair, operation ID, action, occurrence time and prior revision. Scope idempotency to actor plus operation and compare the full canonical payload on retry. Allocate the next monotonic aggregate revision on commit. Attempt ID is initially null and becomes the initiating operation on request. The current sender and attempt describe the last attempt until a block clears them. Store accepted-at only for current connections. Use server time. Preserve durable historical decision and actor references across later status changes and account retirement.

There are at most two current directional blocks per pair. Enforce uniqueness on pair plus blocker side. Clear only the issuing direction. Cancel active social state atomically with the block. Historical entries remain append-only. A fresh attempt cannot reuse a prior operation. Production may maintain a current-state row alongside history. The local implementation derives it on replay. C14 publication IDs, consent revisions and evidence stay in their existing ownership boundary. B10 agreements and B11 deliverables reference their canonical business participants independently.

## Authorization by operation

- **Select.** Resolve server session, active account and effective E01 organization membership. Permit the party-relative, field-limited relationship view. Expose own blocks only. Return a generic unavailable ordinary profile for blocked, revoked or otherwise inaccessible participants. Apply both block directions before ranking, counts, filter options or detailed profile queries. Require C14 consent for every analytical dependency, including derived metrics. Explicit anonymous publication and narrowly authorized historical/fulfillment reads have their own projections.
- **Insert.** Accept validated commands through a trusted server service. Creator must own the participating account. Brand actor must have current workspace access for this organization. Bind the actor from the server session. Re-evaluate target eligibility before allocating a pair or attempt. Only the service inserts history and events.
- **Update.** Within the same transaction validate current state, revision, attempt identity and direction. Pending recipients accept/decline and senders withdraw. Accepted participants may remove. Either eligible participant can place its own block. Update the materialized pair and directional records under the same lock.
- **Delete.** Unblocking logically clears only the actor's current directional restriction. Disconnection closes the connection. Both operations append history. Ordinary clients have no direct delete authority on pair history, evidence, internal events, agreements or financial records. Data retention and statutory erasure require a separate authorized design.
- **Event and subscription access.** E11 receives only notification-eligible participant events. Hide internal block/invalidation payloads, delivery metadata and private block lists from counterpart subscriptions. Permission changes must cause server-side topic revocation, cache eviction and reauthorization on reconnect. Audit service access separately.

## Concurrency and commit order

Serialize operations by the canonical tuple even if the pair row has not yet been created. Establish a consistent lock order for membership/grant, pair, then affected campaign, agreement or message resources. Use the same transaction or equivalent serializable validation for all writers that depend on this pair. Read current E01 grants and both block directions inside that boundary. Validate operation uniqueness, apply revision-checked transition and commit the history and transactional outbox together. Retry serialization conflicts using the original operation identity.

- Simultaneous requests yield one pending attempt. Surface a reciprocal incoming request for explicit review.
- Acceptance racing withdrawal is governed by the committed revision and exact attempt. The losing operation cannot mutate the new state. Repeat success returns its recorded outcome.
- Removal and block terminate connection-dependent permissions immediately. A block racing acceptance either clears the newly accepted relationship or invalidates the acceptance first.
- A future message writer, invitation, application or proposed agreement acceptance must share the pair serialization boundary. A read of yesterday's permission followed by an independent write is insufficient. Already committed obligations survive. If a message was committed first, apply the future messaging product's retention rules.
- Unblock reads the other directional restriction inside the same transaction. It never opens a new attempt, restores consent or grants messaging by itself.
- Persist one outbox key per aggregate revision and event kind. Consumers deduplicate deliveries and revalidate their audience before sending.

## Retrieval, scale and invalidation

Provide unique indexed pair lookups, per-side participant lookups, reverse-direction and blocker-owned lookups, and filtered pending/incoming indexes keyed by recipient side, participant, state and stable cursor. Maintain attempt and event history indexes by pair and revision. Use a deterministic cursor over normalized display sort key and immutable participant ID. Apply membership predicates and discovery anti-joins before counts, sorting and paging. Batch candidate IDs into one scoped query, avoiding a request per card.

Cache authorized projections under actor, tenant, pair revision, E01 grant revision, C14 release/consent revision, evidence date and surface. A block must evict old ranking, export and profile material and revoke realtime subscriptions. Recheck permission at delivery or export time. History grows with commands rather than pair count. Local JSON replay and whole-journal writes are bounded by browser quota and are unsuitable for unbounded production history.

## Integration sequencing

E03 checks connection and directional blocks at send and delivery; E04 verifies its separate commercial participation and review eligibility; E05 handles disputes through the isolated demo Admin and preserves private block records; E06 reuses field-limited profile projections; E07 code-defined plan entitlements cannot override E01, C14 or E02 or void existing obligations. E09 payments and settlement obligations follow agreed business records. E11 routes participant events through the transactional outbox. Configure authenticated rate limits, repeated-request abuse controls, observability and retention after product review. Final database design and production integration follow E01–E11. No SQL migrations are part of this increment.



## E12 integration

Local E12 extends the shared participant contracts to Agent organizations. See [E12 implementation](../E12-participants/README.md) and [the generalized production handoff](../E12-participants/PRODUCTION-HANDOFF.md) for ownership, recipient eligibility, legacy relationships and verification.

## E11 notification integration

Committed source evidence can feed E11 using typed resource and ownership references. Co-commit the permanent source transition, idempotent receipt and publication intent, then recheck current source access independently at the notification boundary. [E11 transactional outbox and notification handoff](../E11-notifications/PRODUCTION-HANDOFF.md)


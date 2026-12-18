# E03 handoff for DA01–DA10

## Data ownership and integrity

Use the single Supabase PostgreSQL database. Reference the existing Creator, Brand organization and canonical E02 pair. Read eligibility from current E01 and E02 records. Historical actor references must remain valid even after eligibility changes.

- **Conversation.** Local identity is the ordered Creator and organization pair, both required. Enforce unique pair identity and immutable participants. Conversation persistence begins atomically with the first message. Latest sequence and timestamp are derivable from messages. A narrow summary is appropriate when inbox ordering requires indexed retrieval.
- **Message.** Required fields are immutable ID, conversation ID, positive sequence, actor user ID, sender side, sender participant ID, operation ID, plain text type, text and created-at. Resolve the actor from the server session. Bind sender participant to the canonical pair and record actual individual authorship. Use a server-assigned UTC timestamp and server-owned monotonic sequence. Scope operation uniqueness to conversation, actor and sender side/participant. Validate exact text on retry. A separate idempotency table is optional if retained equivalent uniqueness and canonical payload validation are feasible on messages.
- **Read position.** Key by conversation, side, participant and user. Store the highest acknowledged sequence with a default of zero for absent records. Reject invalid, cross-conversation or future positions. Updates use a monotonic maximum. Brand members acknowledge independently. Same-party messages are excluded from incoming counts. Maintain a narrow inbound sequence index or a derived count projection only if measured inbox load warrants it.
- **Events.** The shared envelope carries event ID, event type, actor, aggregate target, organization, sequence or relationship revision, timestamp and nullable recipient. The persisted-message event includes a message ID. Local creation and persistence events are derived from canonical messages. Production needs a transactionally committed outbox. Internal eligibility invalidation follows E01/E02 changes. Keep bodies out of generic event streams.

## Read and write authorization

- Conversation list and detail require a current E01 account or appropriate authorized Brand membership, matching participant identity and neither directional block. Return only authorized names, ordinary availability, timestamp, preview and unread counts. Ensure the underlying row-level rule also matches the requested actor and tenant.
- Conversation creation and message inserts require the same conditions plus current accepted E02 state. Resolve the pair and actor on the server and ignore supplied ownership fields. Future E07 entitlements add eligibility checks without overriding blocks, membership or existing commercial obligations.
- History and personal read-state retrieval/update use the same predicate as conversation detail, including the provisional approved-for-local read-only former-connection policy. Return only the viewer's read state. Block and revoked access deny both.
- Internal events require service-level scope. Only authorized E11 recipients are eligible for notification, and the service rechecks current access at processing and delivery. A block never reveals the blocker or direction to the counterpart.
- Future E05 reports may identify one participant, conversation or exact message. An audited authority must validate the report's reporter and target, determine that the submitted evidence applies, and return the minimum authorized message excerpt with report-specific authorization and expiring access. Full transcripts and ordinary Admin inbox access require independent explicit policy. Preserve author provenance in internal evidence rather than disclosing membership records to users.

## Transactions and indexing

Serialize creation, message sequencing, retries, relationship removal and blocking on the canonical E02 pair. Follow the shared lock order of current membership/grant, E02 pair and conversation. Use conditional revision checks with sufficient transaction isolation and an idempotency constraint. Revocation must invalidate in-flight reads and subscriptions at the authorization boundary. Commit first-message conversation creation, message, latest activity and outbox atomically. Advance read position atomically using a maximum operation. Return an existing committed receipt on an eligible identical retry without creating another outbox record.

Index the unique pair. For participant inboxes, index Creator ID or organization ID with descending latest timestamp and stable conversation identity. Apply membership, directional pair checks and history policy before result count, ordering or pagination. Use bounded sequence range queries on conversation and sequence for history and latest preview. An identical timestamp never determines history order by itself. A conversation/sender-side/sequence index supports efficient received counts past a member's checkpoint. Keep existing authorization indexes on active E01 membership and both E02 blocker directions. Measure before storing duplicate message text or adding materialized views.

## Realtime, retention and abuse policy

Use authorized private topics when production Realtime arrives. Bootstrap with a bounded page and sequence checkpoint. Reconcile metadata by sequence and event ID, ignore duplicates, and refetch when a gap or an out-of-order update appears. Resolve authorizations again after network reconnect, membership or pair changes and immediately revoke subscriptions on block, demotion, logout or account switch. Topic joins and event reads need current server-side authorization. Production must suspend obsolete cursor and event delivery when authorization changes.

Define policy for retention, account closure, deletion, exports, backup lifecycle, legally required preservation and narrowly scoped report evidence. Choose storage and transport encryption requirements during DA design. Add authenticated sender and tenant rate limits, operational logging without message bodies, spam prevention and abuse review before rollout. Browser fixtures exercise controlled local access, with no guarantee of durable storage, cross-device delivery or production transaction isolation.


## E12 integration

Local E12 extends the shared participant contracts to Agent organizations. See [E12 implementation](../E12-participants/README.md) and [the generalized production handoff](../E12-participants/PRODUCTION-HANDOFF.md) for ownership, recipient eligibility, legacy relationships and verification.

## E11 notification integration

Committed source evidence can feed E11 using typed resource and ownership references. Co-commit the permanent source transition, idempotent receipt and publication intent, then recheck current source access independently at the notification boundary. [E11 transactional outbox and notification handoff](../E11-notifications/PRODUCTION-HANDOFF.md)


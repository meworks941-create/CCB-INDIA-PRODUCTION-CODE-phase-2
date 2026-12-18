# E04 handoff for DA01–DA10

## Data and integrity

Use the existing Supabase PostgreSQL database. Reuse canonical B10 agreements, B11 collaboration and completion history, E01 accounts and Brand membership, and E02 pairs. The local completion proof contains the collaboration ID, accepted Creator ID, Brand organization ID, completion event ID and completion timestamp in UTC milliseconds. In production bind the review to the authoritative completion record within the write transaction. Keep campaign and negotiation details out of ordinary review projections.

The review record requires ID, collaboration and completion reference, reviewer side, actual actor ID, idempotency operation, integer rating, feedback and submission time. Derive reviewer and subject IDs from side and pair. Retain both immutable participation references and historical human attribution. The nullable publication timestamp distinguishes pending and published. An eligibility mismatch or future authorized restriction excludes the record without changing its historical text or attribution. The local revision is 1 on submission and 2 on publication. Production can add a versioned moderation decision record and publication policy version rather than rewrite the review.

Enforce unique collaboration and reviewing party, and unique operation receipt. Compare canonical actor, target, rating and feedback on replay. Validate the 1–5 bound, text policy, valid completion and correct actor/tenant. Enforce legitimate publication transitions and monotonic timestamps with the server clock. Avoid persisting copies of the same message or review in role-specific stores.

## Access rules

- **Submit.** Verify current E01 actor and Brand membership, actual collaboration party, eligible participant-level completion and uniqueness. An E02 block does not remove this business-scoped permission.
- **Read own submission.** Require current authority for the reviewing party and current B11 eligibility. The reviewer sees their submitted text, rating, and status. The opposite party sees no pending rating, body, or aggregate entry.
- **Read published review.** Apply E01 and E02 ordinary profile access before retrieving details. Hide reviewer identity and feedback related to a blocked pair under the provisional local policy. A business-scoped own submission view does not grant ordinary profile access. Anonymous portfolios have no default written-review disclosure. C14 governs analytics independently.
- **Read aggregate.** Apply subject-profile authorization and aggregate eligible published reviews only. Include exact counts and sums. Review detail visibility after blocking and overall aggregate eligibility are separate policy predicates.
- **Publication and events.** Use a trusted immediate or scheduled processor. Generic events contain IDs, timestamps, revision and routing only. Internal attribution and pending events stay restricted. Revalidate delivery audiences against current access.
- **E05 moderation.** Use narrowly scoped evidence access from an authorized report, including exact review ID and minimal completion proof. Store separate actor-attributed restriction, reason and appeal history. Moderation can change visibility and trigger recalculation. It cannot edit the author's stars or text. Admin functions belong in the existing demo Admin workspace during local development.

## Transaction and query requirements

Lock shared membership/grant and collaboration evidence in a consistent order before a review writer or publication worker checks current state. Serialize both review directions by collaboration so simultaneous second submissions and workers produce one publication transition and outbox event per review. Unique constraints provide the final defense against concurrent retries or duplicate reviewers. Recheck completion invalidation and account revocation inside the transaction. Publish, change the narrow reputation projection if materialized, and persist outbox events together. Future restriction and reversal use the same consistency boundary.

Index unique collaboration plus reviewer side and unique idempotency identity. Use subject and publication timestamp plus stable review ID for scoped review pages, and author party plus submitted timestamp and ID for authored history. A partial pending-time index over the policy-derived next eligible release helps scheduled workers. For read-heavy profiles, compare indexed integer aggregation against materializing count, sum and five bins. Indexed aggregation avoids projection repair but visits rows. A narrow transactional projection makes multiple candidate summaries cheap and needs backfill, freshness and replay checks. Do not create extra stores based on synthetic timings alone.

E11 can consume eligible-completion metadata, provisional review-reminder policy, immutable submission and publication event IDs, and reputation/visibility invalidation. Schedule workers against the owner-approved hold and deduplicate by review ID and transition revision. Deliver notifications only to current authorized recipients, respecting blocks and privacy. The browser release path provides deterministic behavior but no independent scheduled notification delivery.

## Product decisions remaining

Approve or revise double-blind publication, hold length and timing, submission deadline, edits and withdrawal, blocked detail visibility, anonymization, retention and account closure. Define the appeals and restricted-review reinstatement process. Include tenant-aware concurrency, authorization, outbox, permission invalidation and data retention in DA01–DA10. This handoff defines logical requirements without migration or finalized physical SQL.


## E12 integration

Local E12 extends the shared participant contracts to Agent organizations. See [E12 implementation](../E12-participants/README.md) and [the generalized production handoff](../E12-participants/PRODUCTION-HANDOFF.md) for ownership, recipient eligibility, legacy relationships and verification.

## E11 notification integration

Committed source evidence can feed E11 using typed resource and ownership references. Co-commit the permanent source transition, idempotent receipt and publication intent, then recheck current source access independently at the notification boundary. [E11 transactional outbox and notification handoff](../E11-notifications/PRODUCTION-HANDOFF.md)


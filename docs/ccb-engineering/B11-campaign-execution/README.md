# B11 Campaign Execution & Content Approval Intelligence

## Scope and access

B11 implements the retained campaign execution portion of FUN-029 and content review under FUN-038. It reuses FUN-025 campaign management, FUN-026 application identity and C13/FUN-049 collaboration records. It consumes B10 agreements and feeds B01 Overview and B05 evaluation. No new FUN or BR identifier was assigned.

- **Brand > Manage > Content Approvals** opens the owning Brand's review queue. **Brand > Campaigns > Collaborations** also includes execution and the negotiated terms.
- **Creator > Business > Collaborations** shows work from accepted B10 agreements, current versions, Brand feedback and completion actions. The existing C13 availability and external collaboration tools retain their own workflow.
- **Brand > Campaigns** is the final campaign closeout entry point. Completing a collaboration updates its application in the same local state update.

The application records public HTTPS references and participant-authored text. The external reference opens only on user action and carries no referrer. The workflow has no upload, embedding, background retrieval or media archive. A publication reference is Creator-reported and is clearly labelled. C15 requires its own qualified provider receipt before a reference can contribute to analytics.

## Canonical flow

**B07 published campaign → C12 application → B09 selection → B10 accepted offer → C13 assigned units → versioned submission → Brand review → delivery and applicable publication evidence → collaboration completion → B07 campaign closeout.**

The adapter checks the linked campaign, application, invitation where present, owner identities, collaboration source, agreement ID, offer ID and version, revisions recorded in the snapshot, and both participant acceptances for that offer. The current campaign is used for ownership and lifecycle. The agreement snapshot supplies the quantity, scope, deadline, timezone, revision allowance, and exact compensation and currency.

For each accepted requirement line, unit one retains the B10 assignment ID and any legitimate C13 history. New units use the B10 ID plus a stable ordinal. Starting execution writes these units onto the same collaboration. The initialization marker prevents recreating missing units on restore. Two Reels and three Stories resolve to five individually trackable units. One submission fills at most one unit in its collaboration.

## Capabilities A01–A18

1. **A01 Agreement and participant validation.** Only the matching participant can read or mutate an unambiguous joined record. Draft offers and selected applications alone are insufficient.
2. **A02 Canonical deliverable generation.** The B10 scope expands once using deterministic identities. Existing IDs and historical versions are preserved.
3. **A03 Lifecycle.** The execution adapter calls C13 transitions. An owning Creator starts work, submits and completes eligible work. An owning Brand reviews exact versions. Completed and cancelled workflows reject further execution mutations.
4. **A04 Deadlines.** Date-only commitments are inclusive in the agreement timezone. For absolute instants the remaining time is deadline minus current time and observed lateness is the positive excess. Exact equality is timely. Date-only deltas use calendar days. Timestamp deltas use milliseconds.
5. **A05 Submission eligibility.** Submission must target an assigned unit, use its declared format, and contain a nonempty caption or description plus an eligible public HTTPS reference. Query and fragment based credentials, embedded credentials, local hosts, IP literals, and non-HTTPS schemes are refused by the execution reference contract. An eligible URL does not verify the linked media or its contents.
6. **A06 Submission versioning.** C13 appends materially changed versions with stable identifiers and prior-submission references. Review keeps its original version reference. A resubmission following requested changes progresses the version by one.
7. **A07 Review.** A Brand decision records the reviewer, exact submission ID, version, timestamp and optional approval feedback or required revision feedback. C13 approval and publication are separate.
8. **A08 Revision allowance.** The B10 allowance applies across the collaboration. Each distinct unit and reviewed version with a revision request consumes one round. A retry consumes none. Unknown allowances disable additional revision requests. Exhaustion leaves approval available for an eligible current version.
9. **A09 Progress.** Fulfillment, submission and approval each divide the corresponding count of distinct required units by all required units and multiply by 100. Empty scope returns unavailable. Cancellation cannot silently reduce an immutable agreement denominator.
10. **A10 Deadline status.** Three local calendar days is the provisional approaching threshold. First submission, review, revision and overall delivery are distinguished. The UI does not assign a review or revision deadline where none was agreed. Finished and cancelled work is closed.
11. **A11 Bottlenecks.** The projection identifies the responsible next participant, publication, missing work, or unresolved dependency. Pending duration is the elapsed time since a recorded state-entry event. Missing entries yield unavailable. An open review can coincide with a passed overall delivery deadline without assigning Creator fault.
12. **A12 Observed reliability.** Eligible due units are counted separately from future commitments. B05 receives authorized C13 data and keeps completed-by-deadline and first-submission punctuality measures distinct. Review turnaround uses the timestamp pair for the reviewed version, with median and quartiles from the existing statistics helpers. Unknown responsibility remains unknown.
13. **A13 Qualified performance.** The restricted Brand adapter uses C15 for explicit publication associations, qualified receipts, compatible C04 observations and deduplication. It exposes gross views, evidence coverage and the C15 compatible weighted interaction rate. Overlapping campaign content is excluded. No live feed supplies this adapter in the demo.
14. **A14 Cost efficiency.** B08 and B11 use the same gross-view ratio helper. The collaboration amount divided by qualified gross views gives compensation per view. Multiply by 1,000 for compensation per thousand gross views. Full one-to-one coverage and a positive denominator are required for a cost ratio. The source amount is agreed compensation.
15. **A15 Completion.** Each unit must have required reference, review, publication evidence and satisfied dependencies. Collaboration completion is explicit. A Brand campaign closeout requires all the campaign's agreed collaborations to be fulfilled and completed and then applies B07's lifecycle, end-date and dependency guards. Missing analytics do not block operational completion.
16. **A16 Idempotency and dependencies.** Same-operation retries return existing state. Revision and exact submission checks protect stale writes. Duplicate reference use across different units in the same collaboration fails. C13's dependency validator blocks unresolved work and invalid completion.
17. **A17 Synchronization.** Both roles derive UI from one collaboration and application store. The review queue, B01 actions and B05 delivery evidence reflect the same history. Valid records restore after reload.
18. **A18 Privacy and invalidation.** Participant history persists independently of publication and analytical grants. Performance is projected against current release revision, participant/account scope, disclosure selections, retention and grant expiry. B11 has no input for C08, C09, C17 or C18 private intelligence.

## Transition matrix

| Starting point | Authorized action | Result and guards |
| --- | --- | --- |
| Awaiting agreement or confirmed C13 state with mutually agreed terms | Creator starts execution | Validate expected workflow revision and snapshot, materialize stable units and move C13 and application to in progress. |
| Pending assignment or work in progress | Creator submits a reference | Verify ownership, scope, required metadata, dependencies and expected workflow revision. Append v1. |
| Submitted or resubmitted version with review required | Brand approves current version | Require the current submission ID and workflow revision. Append review. Approval fulfills an approval-only unit. Publication-required units remain open. |
| Submitted or resubmitted version with review required | Brand requests revision | Require a current version, feedback and one remaining agreed round. Append revision request for that version. |
| Revision requested | Creator resubmits changed reference or description | Append next version pointing to the prior version. Earlier approval or feedback applies to its original version only. |
| Current submission with no review or publication requirement | Creator confirms delivery | Mark the assignment completed after the exact-version guard. |
| Approved publication-required unit, or submitted unit where approval is optional | Creator records applicable public reference | Append a Creator-reported publication record for the current version. |
| All required assignments fulfilled in an active collaboration | Creator explicitly completes collaboration | Validate dependencies and evidence, append C13 completion, and update matching application status. |
| Active campaign at or past its end date | Owning Brand marks completed | Validate all agreed collaborations and B07 application and collaboration dependencies. |

Retries of the same operation are idempotent. Invalid actions return without a state change. Existing cancelled records remain historical and cancellation does not fulfill required work. B11 provides no agreement amendment action.

## Numerical evidence and engineering

- Five required units with three fulfilled, four submitted and three approved produce 60%, 80% and 60% respectively. Eight timely first submissions out of ten eligible units produce observed 80% punctuality.
- One revision consumes one of two agreed rounds. Two requests exhaust the allowance. A later Brand approval does not move the initial Creator submission timestamp.
- Both the ratio helper and the C15-qualified evidence fixture produce ₹0.20 per view and ₹200 per thousand for ₹20,000 over 100,000 gross views. Zero or missing views yield unavailable. The fixture ignores duplicate association rows, overlapping measurement types and an incompatible interval.
- Operations start with campaign, application and collaboration Maps in linear time and memory. Warm identity reads are expected constant time. Unit expansion, status classification and the revision scan are linear in units plus relevant journal entries. Dependency validation uses C13's graph pass. Display shows 12 assignments per page and up to 10 recent events per unit. Full durable history stays on the canonical record.
- Mutation cost includes a scoped scan of units and history for duplicate protection and immutable array copies. Review turnaround sorting and canonical C04 observation ordering add sorting costs. Exact timing depends on group shape and qualified observations. Indexed media grouping appends observations without copying the prior per-media array.
- A bounded timezone formatter cache removes repeated Intl formatter initialization. Deadline evaluations also reuse identical timestamp and date pairs within a collaboration projection.

See the [fixture ledger](verification/VERIFICATION.md), [benchmark results](verification/BENCHMARKS.md), and [production handoff](PRODUCTION-HANDOFF.md).

## File inventory

- New execution code lives in `lib/collaborations/execution.ts`, `execution-view.ts`, `execution-performance.ts`, and the Brand and Creator `components/ccb/execution-workspace.tsx` and CSS module.
- Shared integration changes are in `lib/collaborations/contracts.ts`, `workflow.ts` and `scheduling.ts`, `components/ccb/ccb-app.tsx`, `workspace-pages.tsx`, `collaboration-workspace.tsx` and `negotiation-workspace.tsx`.
- B01, B05, C15 and B08 reuse is recorded in `lib/brand-dashboard.ts`, `lib/creator-evaluation/delivery.ts` and `model.ts`, `lib/campaign-reporting/evidence.ts` and `lib/planning/efficiency.ts` and `analysis.ts`. The B07-to-B09 matching adapter fix lives in `lib/brand-matching/brief.ts`. The C04 observation grouping adjustment lives in `lib/content-intelligence/normalization.ts`.
- Verification includes `tests/execution.test.mjs` and its controlled fixture, `scripts/verify-execution-browser.mjs`, and `scripts/benchmark-execution.mjs` with its package script. The legacy C15 harness received Windows launch flags and the B10 browser check now waits for the post-reload summary to mount before asserting it.
- The Brand roadmap, master progress, B10 handoff and applicable functionality, algorithm, integration and verification inventories record this local increment. The list is based on the saved source and run evidence because Git metadata is unavailable.

## Engineering references

Optimistic revision checks follow the same lost-update principle as HTTP conditional writes. Production constraints cover stable foreign keys and uniqueness, while cross-record review and completion checks require a transactional boundary. The projections use participant relationship checks on reads and writes. Forms retain explicit labels, focus indication, and confirmation before consequential decisions. References include [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html), [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [PostgreSQL isolation](https://www.postgresql.org/docs/current/transaction-iso.html), [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [W3C accessible tables](https://www.w3.org/WAI/tutorials/tables/).

Local business data persists in the existing browser store. Production identity, concurrency, provider evidence, live grant delivery, independent acceptance and statistical calibration remain deferred. No production database migration or exhaustive audit was performed.

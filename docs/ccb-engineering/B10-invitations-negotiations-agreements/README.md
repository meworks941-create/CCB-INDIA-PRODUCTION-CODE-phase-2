# B10 — Invitations, Negotiations & Agreements

## Scope and identity mapping

B10 connects Brand invitations and B09 selections to negotiated terms on the existing C13 collaboration record. It is a local integration increment, not a new `FUN-*` or `BR*` identifier. The verified touchpoints are `FUN-026` (application and selection lifecycle, including the B09 handoff), `FUN-049` (the canonical C13 collaboration record), and the B01 operational summary. These identifiers describe the existing source and consumer contracts; they do not claim that B10 replaces those capabilities. `FUN-031` remains the older partial conflict panel and is not the source of B10 terms.

The workflow preserves the distinctions between shortlist membership, application, selection, invitation, negotiation, offer, mutual agreement, confirmed demo collaboration, deliverable assignment, and payment. B09 selection or B08 planning does not create a commercial agreement. A B10 agreement is a locally recorded mutual acceptance, not a signed legal instrument, booking execution, or payment.

## Canonical architecture

The business record remains the existing `CollaborationRecord` in Creator professional state. B10 stores `CollaborationNegotiation` in its C13 workflow and creates an immutable `AgreementSnapshot` on that record. An `Application` is the stable relationship identifier for either an accepted B09 selection or an explicit invitation. B10 does not create a parallel negotiation or collaboration collection.

The pure domain service is `lib/collaborations/negotiation.ts`; contracts are in `lib/collaborations/contracts.ts`. `components/ccb/ccb-app.tsx` resolves indexed applications and records, validates the current Brand and Creator, and commits each successful domain transition back to the one shared demo state. `components/ccb/negotiation-workspace.tsx` and `components/ccb/negotiation-workspace.module.css` render the same canonical record in both workspaces. `lib/brand-dashboard.ts` derives the B01 counts from owned applications and unique C13 links. No provider message, media, payment, or legal-signature service is called.

Logical pipeline:

`eligible campaign + current participants → invitation or selected B09 application → existing C13 record → validated immutable offer version → participant acceptance → budget, scope and availability confirmation → agreed snapshot + deterministic C13 deliverables → allowlisted Brand/Creator views + B01 summary`.

### Canonical keys and indexes

- Invitation identity is the `(campaignId, creatorId)` application relationship. Duplicate active invitations return the original row; an existing non-invitation application or ambiguous duplicate relationship fails closed.
- Negotiation identity is the existing C13 record linked by `applicationId`. `indexRecordsByApplication` preserves ambiguity as `null`; the UI does not silently create a second record if the relationship is ambiguous or absent.
- Offer identity is `(negotiationId, version)` plus a stable offer ID. The current offer is the last immutable version.
- Acceptance identity is `(offerId, actor role, actor ID)` with an operation ID used for retry idempotency.
- Agreement identity is stored on the canonical C13 record and references that negotiation, collaboration, application, campaign, Brand, Creator and exact accepted offer version.
- Prepared `CampaignApplicationIndex` and `CampaignRecordIndex` are built once per current app state and reused by invitation, response, offer, acceptance and budget checks. Ambiguous identities are not resolved by first-match order.

## Engineering capabilities A01–A16

| Capability | Implementation and boundary |
| --- | --- |
| A01 — Participant identity and authorization | Every domain transition validates Brand, Creator, campaign, application and C13 record identity. `projectNegotiationRecord` is participant-scoped and returns `null` for a foreign account. Browser roles and localStorage are demonstration controls, not production authorization. |
| A02 — Invitation eligibility and deduplication | Invitation creation checks current campaign ownership/status, discoverability, explicit mandatory incompatibility, expiry and existing campaign/creator relationships. Missing optional evidence does not become incompatibility; unknown fit is labeled for Creator confirmation. Indexed ambiguity fails closed. |
| A03 — Invitation lifecycle | `pending → accepted / declined / withdrawn`, with expiry derived at `now >= expiresAt`. Creator responds; the owning Brand withdraws a pending invitation. Acceptance changes application state only and does not accept terms. Same-response retries are idempotent. |
| A04 — Negotiation lifecycle | States are `awaiting-offer`, `offer-pending`, `counteroffer-pending`, `awaiting-confirmation`, `agreed`, `declined`, and `cancelled`. A current revision and authorized participant are required for every mutation. Declined/cancelled/agreed records cannot be reopened or silently rewritten. |
| A05 — Offer normalization | `normalizeOfferTerms` validates currency, pricing basis, supported format, positive quantity, unique compatible itemized lines, amount bounds, timezone, deadlines, usage terms, revisions and expiry. Itemized and package pricing are mutually exclusive; no profile or B08 estimate is copied as a quote. |
| A06 — Exact money | Offers use B07 `CampaignMoney` integer minor units. Itemized total is `Σ(quantity × unitAmount)` with safe-integer and currency checks; package basis uses only the package amount. No currency conversion, tax, fee or discount is inferred. Zero/negative or missing proposed prices are rejected by the current supported commercial model. |
| A07 — Offer versions and counteroffers | Material proposals append a new immutable version with `supersedesOfferId`. A participant cannot overwrite an unanswered proposal. Old versions remain visible as history but cannot be accepted as current after a revision change. |
| A08 — Mutual acceptance | Each participant accepts the exact current offer ID at the expected negotiation revision. One acceptance leaves the state awaiting confirmation. A counteroffer makes earlier acceptance inapplicable to the new offer. The Creator must explicitly acknowledge dated availability and any unresolved mandatory requirements. |
| A09 — Budget commitments | `campaignCommitmentAssessment` counts each existing obligation once from canonical C13/legacy agreed records, ignores unaccepted proposals, rejects currency ambiguity and checks remaining budget, per-Creator cap and per-deliverable cap. It excludes the current relationship when computing a replacement delta. Payment remains `0` and distinct from commitment. |
| A10 — Capacity and scheduling | The existing C13 detector defines half-open conflicts for explicit Creator work intervals; B10 does not convert date-only offer deadlines into invented intervals or exclusive campaign bookings. Since offer terms carry no effort duration or work slot, Creator acceptance requires explicit availability confirmation and the Brand sees no private calendar details. Quantitative workload validation remains unavailable until a real effort/interval is supplied. |
| A11 — Deliverable compatibility | Each offer must match the current B07 campaign requirements, supported formats, quantities and due-date bounds. Negotiated terms are not permitted to rewrite campaign requirements. Agreement creation deterministically creates C13 deliverables once from the accepted offer; media bytes are not stored. |
| A12 — Agreement snapshot | The snapshot captures the exact offer/version, application, campaign and requirements revisions, participants, currency and complete accepted terms. It sets `legalSignature: false` and `actualPayment: false`. Mutable campaign drafts do not replace the stored terms. |
| A13 — Expiry | Tests and mutations receive an explicit instant. An invitation/offer expires at the exclusive boundary `now >= expiresAt`; restore does not bypass revalidation. UI state derives expiry on access, with no background job. |
| A14 — Idempotency | Stable operation IDs, application relation keys, offer IDs, acceptance IDs and one canonical collaboration prevent repeated invitation, acceptance, or agreement operations from creating duplicate business records. Expected revisions reject stale writes. Local synchronous transitions do not guarantee concurrent production safety. |
| A15 — Cross-workspace synchronization | Brand and Creator read the same application/C13 records. Only participant-scoped projections are rendered, and reload reconstructs negotiation/agreement state from stored canonical records. C14 unpublication preserves the private business record while removing revoked public analytics. |
| A16 — Summaries and explanations | `summarizeNegotiations` counts unique owned application/campaign/C13 joins, pending invitations, active negotiations, response/confirmation states, confirmed demo collaborations, upcoming deadlines, and committed amounts by currency. Ambiguous or missing commitments are reported as unavailable. B01 counts agreed relationships without duplicating the application and agreement. |

## State transitions

| Record | Transition | Actor and preconditions | Result / retry behavior |
| --- | --- | --- | --- |
| Invitation | Absent → pending | Owning Brand; campaign Open/Active, discoverable Creator, current revisions, no prior relationship, valid future expiry | One `Application` row with `rate: 0`; no C13 commercial record is implied by the invitation. |
| Invitation | pending → accepted | Invited Creator; invitation pending and unexpired, campaign and requirements revisions current, available campaign slot | Application becomes Accepted; C13 synchronization reuses an existing application record or creates the one applicable record. No terms are accepted. |
| Invitation | pending → declined | Invited Creator; same freshness and expiry checks | Application becomes Withdrawn, invitation history remains. |
| Invitation | pending → withdrawn | Owning Brand; same campaign and invitation revisions | Invitation becomes Withdrawn. A response retry is unchanged; stale or terminal actions fail. |
| Negotiation | awaiting-offer → offer-pending | Either authorized participant on an existing eligible C13 record; current application and campaign | Append version 1; no budget is committed. |
| Negotiation | offer-pending/counteroffer-pending → counteroffer-pending | Opposite participant after proposal has been answered or expired; valid expected revision and terms | Append next immutable version; superseded terms remain historical. |
| Negotiation | current offer → awaiting-confirmation | One participant accepts exact current offer; validations pass | Append one acceptance for actor and version; no agreement or committed amount yet. |
| Negotiation | awaiting-confirmation → agreed | Other participant accepts same current version; campaign, deliverables, budget, availability and requirements checks pass | Write one agreement snapshot and materialize C13 deliverables. Repeat confirmation is a no-op. |
| Negotiation | active → declined | Authorized participant; expected revision | Terminal declined state; subsequent offers cannot reopen it. |
| Negotiation | active → expired | Derived when current offer reaches its exclusive expiry | Stale acceptance is rejected; history remains intact. |

## Numerical fixture

The controlled INR fixture has two Reels at ₹12,500 each and three Stories at ₹2,000 each:

`2 × 1,250,000 + 3 × 200,000 = 3,100,000 paise = ₹31,000.00`.

With a ₹100,000.00 campaign budget and ₹70,000.00 of existing canonical obligations, remaining headroom is ₹30,000.00. A ₹35,000.00 proposed agreement exceeds that amount by ₹5,000.00 and cannot be accepted. ₹30,000.00 exactly fits; ₹30,000.01 fails by one minor unit. Duplicate references to the same obligation are de-duplicated. A current relationship with ₹20,000.00 already recorded and a ₹25,000.00 replacement computes a ₹5,000.00 incremental obligation.

The replacement delta is checked during the authorized same-application agreement flow: a controlled legacy ₹20,000 obligation is replaced by a mutually accepted ₹25,000 offer, so only ₹5,000 is incremental. This does not amend a previously confirmed B10 snapshot. B10 has no post-agreement amendment editor; confirmed snapshots remain immutable. Any future amendment must be a separately authorized, revision-checked replacement workflow that retains prior terms.

## Privacy, retention and projections

`projectNegotiationCampaign` is an explicit allowlist: it contains campaign identity/status, dates, timezone, formats, deliverable requirements and offer currency, while excluding total budget, per-Creator cap and per-deliverable rate. Creator projections additionally exclude Brand notes, contact data, generic C13 commitments/history, private calendar intervals, other Creators' prices, private evaluations and analytics. `campaignCommitmentAssessment` runs on the owner-side current context; only the action result and scoped reason are presented to the Brand. Creator UI says the Brand budget and other Creator prices are not shown.

Negotiation, agreement and collaboration history are business records and are not removed by the C14 analytics retention or sharing revocation. C14 unpublication revokes public analytics/profile projection; it does not erase an existing private collaboration or allow negotiation UI to retrieve revoked analytics. No C08, C09, C17 or C18 private analysis is an input to terms or negotiation calculations.

The current client app remains a local demonstration. A production implementation requires authenticated immutable tenant/account IDs, server-enforced participant authorization, current permission reevaluation, audit events and tenant isolation/RLS. Client projections alone are not a security boundary.

## Performance and complexity

Let `A` be applications, `C` campaign rows, `R` C13 records, `D` offer deliverables, `H` offer history, `U` currencies, and `n_c` explicit intervals for Creator `c`.

- Preparing application/relationship/slot and campaign-record indexes is `O(A + R)` time and memory. Actual consumer paths build these indexes once for the current React state; fallback pure APIs may scan input arrays when no index is supplied.
- Invitation eligibility with a prepared relationship index is expected `O(1)` lookup plus bounded validations; fallback deduplication is `O(A)`.
- Current offer resolution is `O(1)` from the array tail. Offer normalization is `O(D)`; append and event history copying is `O(H + D)` in this immutable local model.
- Budget assessment is `O(R_campaign)` with `BigInt` aggregation and relationship deduplication. The prepared campaign index avoids scanning unrelated campaigns.
- Agreement materialization is `O(D + R_campaign)` including current commitment validation.
- Summary construction is `O(A + C + R)` plus `O(U log U)` to order currency totals, using `O(A + C + R + U)` auxiliary memory.
- C13 scheduling sorts interval groups and checks potentially overlapping same-Creator active intervals: `O(Σ n_c log n_c + P)` where `P` is the number of same-Creator candidate overlap comparisons; worst case remains quadratic for a single Creator with densely overlapping intervals. Different Creator intervals are not compared.

Measured local benchmark runs, 10 warmups and 20–60 measured repetitions per operation, are recorded with raw JSON in [verification/BENCHMARKS.md](verification/BENCHMARKS.md) and [verification/benchmark.json](verification/benchmark.json). For 10,000 records on Node v24.12.0 / Windows x64, medians were 0.0005 ms for prepared application lookup, 0.0004 ms for prepared current-negotiation lookup, 0.1468 ms for invitation validation, 48.2182 ms for capacity conflict assessment, 6.9332 ms for budget aggregation, 6.8106 ms for agreement confirmation and 9.2181 ms for owner summary. Data/index preparation and correctness preflight took 483.647 ms. These are local single-process demo measurements, not production or concurrent transaction guarantees.

## Production data and transaction readiness

No database migration is applied. The logical production model is:

| Entity and grain | Identity and relationships | Candidate uniqueness/indexes, ownership and retention |
| --- | --- | --- |
| Brand/Creator account | Immutable authenticated tenant/account primary key | Tenant/Creator ownership and current C14 publication/grant are enforced server-side. Business records persist beyond analytics retention. |
| Campaign revision | One campaign ID with independent campaign and requirements revisions, owned by Brand | FK to Brand; index `(brand_id, status, campaign_id)`; retain revision referenced by offer/agreement. |
| Application/invitation | One logical `(campaign_id, creator_id)` relationship; invitation state/version lives with the application | Unique `(campaign_id, creator_id)` and stable application PK; index by `(brand_id, campaign_id, status)` and `(creator_id, status)`; invitation response records actor/time/expected revisions. |
| C13 collaboration | One canonical collaboration per applicable accepted application/source relationship | FK to application, campaign, Brand and Creator; unique applicable application/source; index `(campaign_id, state)` and `(creator_id, state)`; private business retention. |
| Negotiation | One negotiation per C13 collaboration | Unique `collaboration_id`; expected revision and terminal lifecycle; index by participant/campaign/current state. |
| Offer version | One immutable offer per negotiation revision | PK offer ID; unique `(negotiation_id, version)`; FK to negotiation and proposer; exact integer currency minor units; index `(negotiation_id, version DESC)`. |
| Acceptance | One participant's decision on one offer version | Unique `(offer_id, actor_id)`; unique idempotency key scoped to negotiation/actor; FK to participant and offer; record exact accepted offer/time and required confirmations. |
| Agreement snapshot | One canonical snapshot for a mutually accepted current offer | Unique `(collaboration_id)` and `(negotiation_id, offer_id)` for the initial agreement; FK to exact application/campaign/Brand/Creator and offer; preserve old snapshots if a future amendment model is added. |
| C13 deliverable | One deliverable per agreed offer scope item | Unique `(collaboration_id, agreement_id, source_line_id)`; derive from snapshot once; do not duplicate on retry. |
| Workflow event | Append-only invitation/offer/acceptance/agreement event | Unique `(negotiation_id, operation_id)`; actor, expected/new revision and timestamp; index by negotiation/time and participant/time. |

In production, final agreement requires one database transaction that reloads authorization, campaign/requirements revisions, current offer, acceptance, creator slot/capacity and budget; then creates the agreement, C13 deliverables and audit event atomically. Lock the campaign/commitment scope or use serializable isolation with bounded retry and idempotency. Cross-row budget invariants cannot be enforced by a row-level `CHECK` alone. Conditional revision writes can follow RFC 9110 `If-Match` semantics. These choices are design guidance only; production auth, persistence and concurrency are not implemented.

References: [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html), [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html), and [transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html). The local implementation uses ordinary deterministic state transitions and does not introduce a database, queue, Redis, external AI, provider API or media storage.

## B11 handoff contract

B11 may consume a canonical C13 record only when `workflow.negotiation.agreement.state === 'confirmed-demo'`. The handoff carries `collaborationId`, `agreementId`, `negotiationId`, `offerId` and accepted `offerVersion`; `brandId`, `creatorId`, `campaignId`; `applicationId` (which is the accepted invitation/application relationship); campaign and requirements revisions; immutable agreed terms; exact currency/amount; deliverable format, quantity, requirements, review/publication flags and due dates; timezone; revision allowance; C13 lifecycle; and prior amendment references if a future amendment contract provides them.

B11 must consume the agreement snapshot and its derived deliverables. It must not reconstruct agreed work from a mutable B07 campaign draft or infer signature/payment. This document does not implement execution, content submission, Brand review, publication or B11 state transitions.

## Engineering self-review

- The domain has single-purpose pure operations for identity/index preparation, term normalization, invitation transitions, offer transitions, budget assessment, expiry, persistence restoration, projection and summaries. This is the repository's functional TypeScript style; adding service classes or a dependency-injection container would add indirection without improving the single-process domain.
- Ownership is validated before mutation and projection; the actual consumer uses current shared Application/C13 records, and ambiguous joins fail closed. Expected revisions and stable operation/offer IDs protect local retries. A future API must repeat these checks inside an authenticated transaction rather than trusting React state.
- Integer minor units and `BigInt` aggregation avoid floating currency accumulation. Offer and agreement snapshots clone accepted terms; no mutable campaign reference is held by the agreement.
- Prepared `Map`/`Set` indexes and `useMemo` avoid rebuilding identity joins for unrelated React renders. The benchmark makes setup and warm paths visible; 10,000-record summary/agreement work is linear in the owned records, while dense same-Creator schedule overlap can still be quadratic as documented.
- Privacy uses campaign and participant allowlists; browser checks exercise the Brand/Creator roles, budget non-disclosure, C14 unpublication and reload. Browser roles/localStorage do not provide production isolation.
- The screen reuses existing CCB cards, panels, controls, navy/purple/blue tokens and responsive shell; labels, keyboard focus, 375/1440 widths and overflow are checked. No extra runtime dependency, AI request, provider call, persistent media asset or B11 workflow was introduced.
- Remaining product boundaries are explicit: no post-agreement amendment editor, no quantitative work interval in offer terms, and no server authorization or transaction. The agreement remains immutable and the Creator must confirm date feasibility; no unsupported capacity or legal/payment claim is inferred.

## Verification and remaining boundaries

The complete 58-fixture mapping and actual run results are in [verification/VERIFICATION.md](verification/VERIFICATION.md). Desktop and mobile evidence is saved as [negotiations-desktop.png](verification/negotiations-desktop.png) and [negotiations-mobile.png](verification/negotiations-mobile.png).

Local B10 implementation, automated verification, browser verification, TypeScript and benchmark work are complete. Independent acceptance and production services remain pending. B11 now consumes the handoff through the canonical C13 workflow. Usable Git metadata remains unavailable. [B11 execution and verification](../B11-campaign-execution/README.md)

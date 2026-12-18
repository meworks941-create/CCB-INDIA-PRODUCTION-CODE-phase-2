# E10 · Financial Administration, Refunds, Settlements & Reconciliation

Open **Demo Admin → Financial Management** using one of the fictional finance accounts listed on the sign-in screen. Ordinary reviewers sign into Trust & Access for Brand Access Requests and Reports & Moderation. Finance reads the existing subscription and campaign journals through narrow projections. E10 records refund reservations, approvals, verified fictional adjustments and reconciliation decisions beside the source records.

| Role | Grants |
|---|---|
| Finance proposer | Overview, inspection, proposals, settlement inspection, reconciliation, export and audit. |
| Finance approver | Overview, inspection, review, information requests, approval, rejection, settlement inspection, reconciliation and audit. |
| Finance operator | Overview, inspection, execution simulation, settlement inspection, reconciliation and audit. |
| Trust & Access reviewer | E01 and E05 reviewer scope. |
| Creator, Brand or Agent | Own protected customer refund history under active ownership or membership. |

Approver and proposer must differ. The operator must differ from both. Every mutation reloads the active role under the browser lock. The financial release gate remains closed. The optimized E10 fixture flag authorizes only localhost demo verification. The journal is browser-local simulation evidence.

## Monetary results

The original ₹20,000 campaign collection remains in E09. Its ₹2,000 commission allocation and ₹18,000 Creator allocation are independently visible. The ₹5,000 verified test refund creates a balanced adjustment of ₹500 against commission and ₹4,500 against Creator allocation. Remaining amounts are ₹15,000 collected, ₹1,500 commission and ₹13,500 Creator allocation. For a positive cumulative refund amount **R** and commission **C**, the fixture uses integer division **floor(R × C / original collection)**, with each incremental reversal equal to the difference between cumulative values. The Creator receives the residual rounding adjustment. Final full reversal matches the original paise exactly.

When Creator funds have already settled, the amount due for recovery is recorded as unresolved. The original settlement remains recorded. Subscription refunds preserve the funded coverage period in this fixture. Cancellation and renewal remain E08 operations.

A ₹17,500 verification against ₹18,000 expected records ₹500 short. A later matched ₹500 settlement can support resolution. No fee or tax is inferred. Separate successful collections remain visible as unallocated, with no automatic reassignment.

## Capabilities and verification

| ID | Contract and evidence |
|---|---|
| A01 | Read-only E08 and E09 source adapters and an independent E10 operation journal. |
| A02 | Explicit finance capabilities and three independent controlled roles. |
| A03 | Separate gross subscription and campaign collections, commission, earnings, refunds and settlement metrics. |
| A04 | IST day selection interpreted as inclusive date bounds converted to a half-open UTC interval. Collection and refund use their own occurrence times. |
| A05 | Bounded E08 payment, owner, offer, order, mandate and coverage projection. |
| A06 | Bounded E09 accepted agreement, obligation, beneficiary, commission and settlement projection. |
| A07 | Audited transaction detail and safe references. Views omit provider credentials, bank data and moderation evidence. |
| A08 | Versioned refund request with exact original payment reference, cause, approval, execution and provider identity. |
| A09 | Verified collection and remaining amount checks reserve exact paise. |
| A10 | Requested, review, information, approval, rejection, execution pending, submission, processing, verification, failure and reconciliation. |
| A11 | Maker-checker separation, exact sensitive-action confirmations and required reasons. |
| A12 | Injected PG refund transport and signed webhook adapter. Subscription and split submission paths are gated pending certification. |
| A13 | Only matched provider observations can complete a refund. Replayed observations create one effect. |
| A14 | Compensating entries use the cumulative refund fixture. Settled Creator recovery is unresolved. |
| A15 | Verified subscription refund preserves E07 coverage in the controlled policy. |
| A16 | E10 has no B10 agreement, B11 submission or E04 review mutation port. |
| A17 | Read-only settlement expectations and verified amounts, linked to E09 vendor and split evidence. |
| A18 | E09 rejects unmatched beneficiary and currency evidence. E10 imports discrepancies and detects a short verified settlement. |
| A19 | Bounded reconciliation of canonical source discrepancies with explicit continuation. |
| A20 | Versioned case states from review through evidence, proposed action, resolution and reopening. Resolution requires matching evidence or a verified refund of a duplicate/excess collection. |
| A21 | E08 duplicates and E09 excess deposits stay visible. Finance can link confirmed corrective refunds. |
| A22 | Chargeback, reversal and returned settlement observations produce financial cases without automatic recovery. |
| A23 | Financial dispute intake records a reported allegation attached to a transaction. It cannot initiate moderation or refunds. |
| A24 | Shared balance validation, exact paise, stable journal and original-payment references, and reason and actor provenance. |
| A25 | Cached indexed source projections and prefix sums reproduce period totals and distinguish completed adjustments. |
| A26 | Existing Earnings, Campaign Payments and Subscription show owner-scoped, paged customer refunds. |
| A27 | Audited CSV with explicit period, a 100-row ceiling, exact paise, controlled fields and formula escaping. |
| A28 | Attributed inspection, refund commands, provider observations, reconciliation and export events. |
| A29 | Fresh owner scope remains mandatory. Social restriction and expiry are independent of existing financial history. |
| A30 | E10 refund and reconciliation events supplement E08 subscription and E09 settlement events for E11. Audit reasons are excluded. |
| A31 | Local lock and single journal commit make reservation and adjustment changes atomic within one browser origin. Provider work uses reserved references. |
| A32 | Commercial financial validation remains closed until all required policies, credentials and controls receive approval. |

Date filtering distinguishes flowed amounts from snapshots. Outstanding obligations use creation dates. Pending settlement uses the most recent verified observation or collection date and subtracts completed reversals of unpaid Creator allocation. Verified settlements remain dated journal postings. Commission and Creator allocation are shown gross alongside separate reversal totals. An INR collection with no matched obligation remains in gross unallocated totals. If confirmed success arrives after a refund was marked failed, the conflicting evidence opens a case and the original transaction is blocked from further refund proposals and submissions pending reconciliation. No provisional tax invoices, wallet balances or payouts are offered.

[Provider contracts](CASHFREE.md) · [Verification and benchmarks](VERIFICATION.md) · [DA01–DA10 handoff](PRODUCTION-HANDOFF.md)

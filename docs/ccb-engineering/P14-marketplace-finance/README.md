# P14 · Marketplace finance and restricted review

[Combined verification](../P12-P14-VERIFICATION.md) · [Screenshots](verification/) · [Integrity](audit.json) · [Lock checks](contention.json)

## Sources and amounts

The accepted P05–P08 agreement version fixes the payer participant, creator beneficiary, currency and agreed paise. A separate immutable financial snapshot is required before reserving a charge. The three actual obligations were already unpaid at ₹525, ₹525 and ₹600. No frozen payment policy was attached to them. The UI displays the contractual amounts, identifies missing terms and offers the parties a dispute action. Neither frontend preferences nor a confirmation redirect supplies the order amount. Only a controlled policy bound to the exact agreement and currency is eligible for the internal order path.

| Controlled inputs | Exact results |
| --- | --- |
| ₹20,000 with 1,000 bps deducted | ₹20,000 payable, ₹18,000 Creator, ₹2,000 commission |
| Same terms with commission additional | ₹22,000 payable, ₹20,000 Creator, ₹2,000 commission |
| ₹5,000 verified refund against deducted example | ₹4,500 Creator reversal, ₹500 commission reversal, ₹15,000 net collected. Recoverable ₹4,500 if fully settled. |
| ₹12,000 then ₹10,000 reservations against ₹20,000 | Second exceeds capacity. Database head stayed at ₹12,000. E10 tests cover both orderings. |
| Brand and Agent ₹525 agreements, temporary 10% deducted | ₹472.50 Creator and ₹52.50 commission per agreement. Distinct excess payment went to reconciliation. |
| ₹315 verified refund per controlled journey | ₹283.50 Creator and ₹31.50 commission reversal. Remaining gross less refunds ₹210. Settled fixture left ₹283.50 unresolved. |

E09 `allocate` uses BigInt intermediate values with half-up percentage rounding and frozen terms. E10 `refundAdjustment` floors cumulative proportional commission and subtracts the prior cumulative share. The residual goes to the Creator. PostgreSQL stores integer paise and uses numeric intermediate arithmetic. Aggregate values cross the client boundary as decimal strings. A transaction includes effect receipt, immutable header and signed entries, projections and event outbox. Clearing balances creator payable and commission, deferred subscription receipts or the unallocated account. A verified refund posts a linked adjustment. Settled exposure moves to unresolved recovery. No balance is represented as recognized revenue, tax, wallet, escrow or bank recovery.

## State and evidence

* The payer reserves a request and order with a stable operation reference. A normalized, independently checked payment identifies the merchant, order, participant, agreement, amount, currency and beneficiary. The application and allocation head serialize funding. Neither an order status nor a split implies settlement.
* The restricted observation handler consumes existing submitted splits only. Merchant, operation, verified vendor, eligible binding, exact Creator, payer, allocation and collection must agree. A separate matched full settlement posts debit to Creator payable and credit to provider clearing. A refund reservation, mismatch, missing split, unexpected partial settlement or distinct second settlement goes to review. All split and settlement inputs in the exercise are rollback-only. No vendor, KYC file, bank credential, split instruction or payout was created for operational use.
* The payer may request a refund of a positive available amount and withdraw a requested refund. Proposal, independent approval and capacity reservation precede execution intent. Verified evidence consumes the reservation and changes accounting. Pending or contradictory evidence remains reviewable. Approval alone never reduces gross collection. External execution including subscription and split refunds is disabled.
* Parties can open obligation disputes. Reviewers can investigate, request evidence and review discrepancies. Resolution requires a service action linked to matching verified evidence and a corrective journal. Controlled observation alone cannot resolve a case. No arbitrary change of expected amount is allowed.

## Access

| Capability | Surface and limits |
| --- | --- |
| Creator owner | Own agreement, allocation, settlement, reversal, unresolved recovery and history |
| Brand or Agent owner | Only own payer statements, order eligibility, requests, disputes and refunds |
| finance.inspect | Latest bounded internal transactions, cases, disputes and refunds |
| finance.refund.propose | Propose a requested refund |
| finance.refund.approve | Approve and reserve or reject. Proposal actor and requester cannot independently approve. |
| finance.refund.execute | Separate operator, intent only. Never granted in these sessions. |
| finance.reconcile | Case review and dispute investigation, stale revisions refused |
| finance.summary / finance.settlements / finance.audit | Distinct summary, observation and audit projections |
| finance.export plus finance.inspect | Reauthorized latest 50 collections with audit record. The download omits payment, party and provider references. Positive privileged test pending owner approval. |

The authenticated Admin page is `/demo-admin/finance` in this application only. Current permissions are checked for every action. The isolated E10 simulator remains behind the existing fixture guard. No production Admin changes. The successful browser run used three separate 15-minute grant sets for proposal, approval and reconciliation, each with inspection. A prior rehearsal failed on an ambiguous UUID cast in its test setup. Both runs revoked all rights, rotated passwords and disabled the six temporary logins. Their authorization history remains. No ordinary workspace user received a finance grant. Browser images show actual empty queues. Rollback transactions exercised populated queues, revision conflicts and maker-checker denials. Verification injected an execution-pending fixture intent under rollback without granting execution to anyone.

## Remaining boundaries

The current adapter covers single full verified settlements. Partial or aggregated vendor remittance, automation of corrective evidence, real reconciliation, invoice generation, taxes, gateway fees, Agent liability, public commission rules, settlement terms, holds and recovery policy need approved contracts before launch. Historical Admin filters and every legacy operator workflow have not been independently certified. See the combined report for scope and timings.


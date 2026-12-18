# E09 · Campaign Payments, Platform Commission & Creator Earnings

Campaign Payments is available in the Brand and Agent campaign navigation. Open an accepted B10 agreement, create its fictional payment request and use the local simulator. Creator → Earnings includes the separate E09 financial record alongside legacy Creator tools. The payer's accepted compensation and the Creator's earnings use different lifecycle stages. This increment does not enable commercial checkout or payouts.

## Controlled financial policy

Edit `lib/campaign-payments/policy.ts` to version the fixture commission basis, rate or fixed amount, and allocation method. B10 validates the complete offer and calculated amount, and B11 supplies the canonical collaboration join. The current fixture creates one obligation per confirmed agreement and snapshots its offer version, immutable payable allocation and participant IDs. Its single full-amount eligibility condition is tied to agreement acceptance. The data type admits milestone and date-based conditions. An accepted installment schedule requires a future agreement contract. Existing obligations retain their original policy version and amounts.

For compensation **C** in paise and basis-point rate **R**, percentage commission is integer division of **(C × R + 5,000) / 10,000**. A half paise rounds up. Fixed commission uses the configured exact paise. Zero commission leaves the gross amount unchanged. Deducted commission makes payer total **C** and Creator share **C − commission**. Additional commission makes payer total **C + commission** and Creator share **C**. BigInt guards precision and safe-integer conversion. Currency and positive compensation are validated.

| INR 20,000 fixture | Payer total | Commission | Creator allocation |
|---|---:|---:|---:|
| 10% deducted | ₹20,000 | ₹2,000 | ₹18,000 |
| 10% additional | ₹22,000 | ₹2,000 | ₹20,000 |
| Zero | ₹20,000 | ₹0 | ₹20,000 |

Typed future components cover commission tax, withholding, processing fees, settlement adjustments and refunds. Their allocation depends on approved policy. A refund observation does not rewrite recorded collection, recognition or payment history.

## Capability coverage

| ID | Implementation and evidence |
|---|---|
| A01 | Agreement, obligation, request, order, payment, allocations, split and settlement are distinct records. See ledger tests. |
| A02 | B10 exact-version acceptance and B11 linked execution are required. Drafts and unaccepted offers are rejected. |
| A03 | Immutable payer, Creator and full-amount fixture obligation; unique agreement plus installment identity. |
| A04 | Current E01/E12 scope and active owner membership establish fictional financial authority. |
| A05 | Agreement binds the Creator. A trusted directory supplies a matched verified vendor. |
| A06 | E08 INR conversion and BigInt accounting, checked for two-decimal input, nonnegative amounts and safe precision. |
| A07 | Central versioned percentage, fixed and zero fixture settings. |
| A08 | Replay revalidates allocation arithmetic; changing the configuration preserves saved terms. |
| A09 | Explicit deducted and additional allocations reconcile exactly. |
| A10 | Typed extensions and commercial release blockers for unresolved fee and tax policies. |
| A11 | Created, awaiting payment, checkout initiated, pending, failed, expired, verified and reconciliation views. |
| A12 | Independently versioned Cashfree PG transport with create, lookup and payment retrieval. |
| A13 | Server-owned order model and hosted SDK contract; browser runs the isolated simulator. |
| A14 | Matching provider order, reference, environment, payer, purpose, amount, currency and successful payment establish fixture collection. |
| A15 | Shared raw-body HMAC, schema versions, timing-safe comparison and journal deduplication. |
| A16 | Stable commitment, request, reserved order, receipt, payment effect and split identities. |
| A17 | Distinct excess collection posts to unresolved allocation and leaves earnings unchanged. |
| A18 | Timeout retains the same reserved order. Reconcile via lookup. Late failure leaves a verified payment intact. |
| A19 | Vendor directory binds Creator and environment independently of account verification. Local status is fictional. |
| A20 | Typed post-payment split uses the immutable net Creator allocation. See provider contract for API limits. |
| A21 | Split preparation, submission, confirmation, failure and uncertainty are distinct from bank settlement. |
| A22 | Owner-indexed contracted, outstanding, collected, recognized and settled projections. |
| A23 | Separate settlement reference, lifecycle and exact matched movement. |
| A24 | Append-only replay and balanced clearing/payable/commission/unallocated postings. |
| A25 | Summary is derived from applied canonical events. Replay reproduces postings, projections and outbox. |
| A26 | Protected Campaign Payments in both commercial workspaces. |
| A27 | Creator earnings, verification status and bounded record pages in existing Earnings. |
| A28 | Financial transitions carry agreement references and cannot modify the B10/B11 record. |
| A29 | E07 protected surfaces plus fresh membership allow legitimate existing obligations independent of social access and subscription renewal. |
| A30 | Typed refund, reversal, chargeback and adjustment observations queue reconciliation. E10 owns resolution. |
| A31 | Bounded order/payment/settlement reconciliation and explicit discrepancy records. |
| A32 | Derived stable, typed recipient events for E11 consumption. |
| A33 | Atomic local history replacement under Web Locks; transaction port and failure injection in tests. |
| A34 | Release validation blocks unresolved commission, timing, tax, onboarding, approval, webhook, settlement and authority requirements. |

## Ownership and records

| Reader or operator | Authorized scope |
|---|---|
| Creator | Own agreements and earnings, matched by immutable Creator ID. |
| Brand financial owner | Own accepted agreements and test payment lifecycle. |
| Agent financial owner | Explicit independent Agent fixture with matching ownership on the campaign and agreement. |
| Other accounts | Own records only. Changes to membership are checked on each command. |
| Provider processor | Authenticated gateway retrieval and evidence application through the repository boundary. |

The ledger records the provider clearing receivable as a debit for a verified collection, Creator payable and commission allocations as credits, and unmatched INR funds as an unallocated credit. Provider settlement debits Creator payable and credits provider clearing. Non-INR evidence stays in discrepancy records because the fixture has no exchange or foreign-currency journal policy. Refunds and returned settlements remain observations requiring E10 review. Commission is an allocation, with statutory revenue and tax treatment pending accounting approval.

[Provider contracts](CASHFREE.md) · [Verification and benchmarks](VERIFICATION.md) · [DA01–DA10 handoff](PRODUCTION-HANDOFF.md)

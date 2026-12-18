# P13 · Subscription checkout and evidence

[Verification and limits](../P12-P14-VERIFICATION.md) · [Marketplace](../P14-marketplace-finance/README.md)

The authenticated Subscription screen shows the database head, internal grant, checkout state, mandate, commitment, payment qualification, funded period count and recent owner history. The E08 catalog supplies six immutable internal test offers. Each role has a monthly ₹123.45 and annual ₹1,234.50 example. These amounts have no public approval. A checked confirmation and the exact version and terms are required. Reservation creates immutable purchase terms, stable reference, receipt, checkout attempt, intent, job and event in one transaction. Abandonment requires a pending unclaimed intent. Cancellation is a request until the matching observation. There is no redirect-based activation or invoice generation.

| Integration | Pinned contract | Current use |
| --- | --- | --- |
| [Cashfree subscriptions](https://www.cashfree.com/devstudio/preview/subs/web/checkout) | 2025-01-01 | E08 server adapter retained. No real enrollment. |
| [PG orders](https://www.cashfree.com/devstudio/preview/pg/web/checkout) | 2025-01-01 | E09 order and payment references. No external checkout. |
| [Webhook verification](https://www.cashfree.com/devstudio/preview/pg/tools/webhookVerification) | Webhook schema 2025-01-01 in E08, E09 and E10 | Original bytes and timestamp, HMAC and constant-time comparison before parsing. Controlled envelopes require a version. |
| [Create refund](https://www.cashfree.com/docs/api-reference/payments/latest/refunds/create-refund) | 2026-01-01 REST | E10 contract retained separately from webhook version. External execution disabled. |
| [Easy Split order details](https://www.cashfree.com/docs/api-reference/payments/latest/easy-split/get-split-and-settlement-details-by-orderid) | 2026-01-01 read contract | Vendor split observations require an already bound eligible vendor. No payout initiation. |

Cashfree documentation was checked separately for these surfaces. Documentation and controlled fixtures do not establish merchant compatibility. The existing E08 sandbox adapter looks for CCB_BILLING_MODE, CCB_ALLOW_SANDBOX, CCB_CASHFREE_SANDBOX_APP_ID, CCB_CASHFREE_SANDBOX_SECRET and CCB_SANDBOX_RETURN_URL. No credentials were requested or changed. No merchant sandbox or live operations ran. A future sandbox test needs explicit merchant scope, approved operations, endpoint, credentials, product availability, webhook version, independently fetched provider facts and callback validation. Production requires a separate approved configuration and storage boundary.

## Controlled processing

The worker entry in `lib/finance/controlled.ts` uses E08 raw signature verification and independent field matching. It accepts only internal_test and ccb-controlled-v1. Verification scripts generate a temporary signing key and second-read fixture. No public route accepts fixture signatures. Raw bodies, credentials and payment instruments stay out of customer projections. The database stores a digest and normalized evidence under the installed fictional evidence constraint. Delivery replay and payment replay use separate identities. Missing verification, currency conflicts, unmatched references and contradictory facts require review. Distinct overpayments on a bound instrument are posted to unallocated funds. Current access requires an actual matching funded application, amount, ownership and terms.

The UTC anniversary derives each boundary from the original anchor. Tests cover leap years, month-end, failed then successful charge, late arrival, authorization charge, wrong currency, amount, owner and reference, duplicate and conflicting delivery, cycle 2 arriving before cycle 1, cancellation and late post-cancellation evidence. No grace is inferred. Uncertain creation retains its stable reference and schedules a lookup. Stale generations fail. A provider result must be verified outside the database transaction before finishing a claim. The internal worker performs no external dispatch. Unattended scheduling, automatic case recovery, certified ingress and live merchant integration remain disabled.


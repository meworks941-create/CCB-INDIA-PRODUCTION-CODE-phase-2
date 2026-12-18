# E08 · Cashfree subscription billing

The Creator–Brand subscription screen now supports a complete local purchase and renewal using fictional INR offers. Creator accounts own their subscriptions. Brand organizations own theirs, and an eligible organization owner manages billing. The normal development feature allocation still comes from E07. The restricted verification build demonstrates actual Free-to-Pro transitions.

The default workflow uses the bounded local simulator. The Cashfree sandbox adapter and raw webhook handler execute in Node contract tests with injected transport and an isolated transactional repository. External sandbox verification, merchant configuration, authenticated server routes and durable production storage remain pending. No external merchant request was made.

## Capability record

| ID | Delivered behavior and evidence |
|---|---|
| A01 | Separate offer, checkout, mandate, payment observation, verified charge, cycle allocation, normalized access, history and reconciliation records. |
| A02 | Four labeled fixture offers cover Creator/Brand and monthly/yearly. All price, currency, cadence, version and external plan mapping fields are in one typed catalog. |
| A03 | Reservation copies the selected terms and schedule anchor. Later catalog edits apply to new purchases. The snapshot test changes price and version after reservation. |
| A04 | Integer paise with exact lexical decimal parsing and safe bounds. Numeric JSON amounts are read from their original token, including trailing digits. |
| A05 | E01/E07 supply the current actor and eligible owner. Billing additionally checks active owner membership with matching user and organization. Customer reads and commands repeat authorization. |
| A06 | Merchant subscription IDs survive checkout retries. One current recurring commitment is reserved per owner. Historical agreements, charges and periods survive resubscription. |
| A07 | Reservation precedes provider creation. Uncertain creation leaves the existing operation recoverable by lookup. Checkout and mandate histories have independent state. |
| A08 | A typed provider port covers creation, session retrieval, status, individual and batch payment retrieval and cancellation. The Node sandbox adapter pins headers, field and path mappings. |
| A09 | The adapter imports Node cryptography and accepts server configuration. The runtime factory has simulator and explicitly enabled sandbox modes. Production provider configuration is rejected. |
| A10 | The UI offers a labeled simulated checkout. The sandbox service obtains a session from server-owned terms. The client SDK port accepts a short-lived authorized session and invokes hosted subscription checkout. |
| A11 | Return rechecks the current owner and reconciles the reserved merchant ID. Query values cannot establish coverage. The browser test returns with a false success flag and foreign reference. |
| A12 | Exact raw bytes, strict timestamp/signature parsing, HMAC-SHA256, constant-time verification and a 256 KiB limit. A separate Python vector cross-checks the implementation. |
| A13 | Signed events normalize to payment, mandate, refund or unsupported observations. Subscription status is fetched again. Refund observations create review work. |
| A14 | Matched provider and merchant references, environment, offer plan, currency, amount, successful charge and exact cycle establish coverage. Authorization charges remain separate in history. |
| A15 | Operation reservation, merchant and provider claims, delivery digest, payment identity, unique cycle funding and stable outbox IDs each prevent duplication at a different boundary. |
| A16 | Pending/failure cannot erase a verified success. Separate collections for one cycle remain separate financial records. The reconciler can apply already-recorded contiguous cycles in order. |
| A17 | UTC calendar anniversaries use the original schedule day. Periods include their start and exclude their end. Tests cover month end, leap day, yearly recurrence and an offset timestamp. |
| A18 | A qualifying charge commits a funded period and E07 state. Mandate approval and navigation keep the effective tier Free. Development receipts carry the simulator environment. |
| A19 | Each renewal independently verifies its purchase terms and cycle. Failed/pending renewals do not extend coverage. Provider periodic billing owns charge scheduling. |
| A20 | Cancellation request, confirmation and effective expiry are distinct. The provisional fixture keeps funded coverage until its end. Closed mandates can be followed by a new subscription with a new identity. |
| A21 | Reconciliation compares provider state, reference and payments with the attempt, journal and periods. Missing evidence, mismatches and uncertain outcomes receive typed findings. API refresh takes bounded batches. |
| A22 | Authorized, deterministically ordered history shows plan, terms version, amount, timestamp, status, safe reference and coverage. Pagination returns a maximum of 50 rows. |
| A23 | The existing E07 engine reads an owner-scoped billing head. Local mutation, storage notification and time boundaries refresh applicable projections. E01–E06 resource rules continue to govern the data. |
| A24 | Stable billing events and existing E07 transition events are committed alongside the state. Financial observations and review findings stay internal. E11 delivery is deferred. |
| A25 | The journal keeps operation/payment references, delivery fingerprints, observation outcomes, timestamps and transitions. Customer projections exclude raw diagnostics, contact details and provider responses. |
| A26 | Provider calls sit outside repository transactions. The local simulator uses an owner Web Lock and staged snapshots with a committed head. Failure-injection tests verify recovery at commit boundaries. |
| A27 | Timeouts, lost responses, duplicate callbacks, closed browser, incorrect amounts, missing webhook and cancellation uncertainty have testable retry or review paths. |
| A28 | The loopback simulator supplies authorization, charge, pending/failure, duplicate, renewal, mismatch, unmatched payment, withheld event, stale failure, cancellation and controlled clock operations. Signed and invalid deliveries run in the Node fixtures. |
| A29 | Commercial billing validation enumerates mandatory approvals and runtime prerequisites. The commercial build invokes both the feature and billing validators. |
| A30 | The normalized owner, stable plan ID, coverage and revision form the future authenticated mobile API. Mobile purchasing rules require a separate release decision. |

## Maintenance and local use

On loopback, open **Subscription** in the Creator or eligible Brand workspace. Choose the monthly or yearly development offer, prepare checkout, open it and authorize the test mandate. Select a simulator outcome and apply it. **Return and verify status** retrieves the simulator's retained provider observations and recovers withheld delivery. A timed-out create can be recovered through that same action. The history persists across reloads. Subscription fixtures are capped at 64 subscriptions and 128 provider payment observations per subscription and have a 512,000-character snapshot limit per owner.

For fixture price changes, edit `offers` in [offers.ts](../../../lib/billing/offers.ts). INR 123.45 per month and INR 1,234.50 per year are test amounts. Give a changed offer a new version, keep its stable ID, and preserve the old purchased snapshot and provider plan. For a proposed real price change, create a new reviewed provider plan and obtain any required new consent before switching future collections. Never overwrite terms on an existing mandate. E07 feature allocations stay in their existing catalog.

- [Official provider contracts and unsupported cases](CASHFREE.md)
- [Scenarios, reproduction, screenshots and benchmarks](VERIFICATION.md)
- [Production schema, transactions, ownership, events and policy decisions](PRODUCTION-HANDOFF.md)
- [Implementation file inventory](FILES.md)

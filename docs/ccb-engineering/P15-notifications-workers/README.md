# P15 notifications and durable work

Internal project xwywyiinrwjelzcwwgyb · 13 December 2026. See [measurements](../P15-P16-VERIFICATION.md), [operations](RUNBOOK.md) and [remaining acceptance](../P15-P16-CLOSURE.md).

## Database boundary

The internal installation uses DA06 tables and its existing event insert trigger, dispatcher, job attempts, lease checks and completion functions. No additional database, installer run or parallel queue. The versioned corrections in database/increments are already installed.

- 20261213004500_p15_notifications.sql adds indexes, restricted functions, service identity, timer and evidence triggers. scripts/p15-internal.mjs compiles the E11 policy snapshot at installation. Review the generated [49-row catalog](policies.csv) against lib/notifications/policy.ts before changing either. A new versioned change is required for database policy changes.
- 20261213004600_p16_deadlines.sql corrects date-only end-of-day handling and outstanding acceptance selection. It invalidates replaced audiences and reschedules eligible sources. It checks the expected function bodies first.
- Existing business commands continue to own validation, receipts and changes. Triggers join the business transaction, including rollback. P03 through P08 supply canonical events. Cases resolve to reporter updates or scoped review notices. P02 decisions, restrictions, funded cycles, collection, allocation, mandate, refund and discrepancy records use narrow bridges. Each derived event carries a source, revision, operation and actor or service identity. Linked financial transitions and timeout publication retain parent evidence. Unmatched evidence never causes an invented success.
- The policy map identifies producer paths, not 49 observed outcomes. Only verified payment applications cause earnings. Failed attempt and refund observation handlers depend on their actual evidence. The current provider adapter supplies final verified settlements. A nonfinal observation without an attributable allocation produces no settlement notice. No mandate execution, payouts, refunds, email, SMS, push, ad or publishing jobs were enabled.

## Effects and isolation

Dispatch claims due outbox records with database locks and commits enqueue plus acknowledgement together. The worker handles a bounded batch in a transaction. It resolves current participants and accounts from the source, checks blocks and eligibility, and serializes on the per-account scope head before checking or writing an immutable receipt. Previously processed events cannot increase a group count a second time. E11 groups messages by recipient, conversation and fixed UTC 30-minute bucket. A new distinct event advances sequence and reopens the group. Financial receipts are per effect. The head watermark limits bulk mark-read to observed, visible rows. Individual commands require the current sequence. Category and unread filters apply to the displayed ten-row page. The header badge and bulk scope cover the whole authorized inbox.

The authenticated server verifies the subject and current feature policy. The reader role can call p15_inbox, p15_ops and p15_admin_notices. The profile role can call p15_update and p15_operate. Legacy authenticated notification RPCs bypassing destination checks are denied. The new worker has one private entry point, p15_worker, and no direct business table privileges. Owner credentials are confined to controlled installation and verification. Scopes include account, participant and current membership generation. Money notices require owner access. Optional categories are network, campaign and intelligence. Contract, security, billing and payment notices remain protected. Source authorization runs for list, count and mutation. Open returns a reauthorized destination page. The page applies its own authorization. It does not autoselect the exact source record.

Notification parameters are empty. Bodies and titles are bounded E11 text. Only identifier, kind, timestamp, sequence, count and read state reach participant rows. No message body, private review, planning content or payment identifier travels in invalidation. The shared private channel revalidates workspace access and coalesces events during in-flight reads. Reconnect and visibility refresh reload current data. Offline fallback runs every seven seconds in a visible tab with a 25-second recheck even while healthy. Instagram pages reuse the stream during active work. Operator pages reauthorize on focus and every 30 seconds.

## Timers and registered jobs

| Rule | Authoritative anchor and window |
| --- | --- |
| Deliverable | 23:59 agreement-local date with Asia/Kolkata default, lead 24 hours and expiry 24 hours later. Open platform work only. |
| Negotiation | Current offer expiry, lead 12 hours. Prefer the responding party and skip existing acceptances. |
| Payment | Explicit unpaid due_at only, no invented dates, expires 12 days later. Applied collections disqualify. |
| Coverage | Current funded unadjusted cycle end, lead 72 hours. A separate expiry check requires unchanged coverage. |
| Planning | Connected owner and planned action start, lead 24 hours through the following 24 hours. |

Source updates reschedule with unique occurrence and revision. Evaluation checks current revision, audience, deadline, state and expiry. Read-time checks also suppress obsolete reminders. Worker execution never accepts an agreement or collects money. Unmatched reviews use the existing provisional 14-day rule and a collaboration row lock. Only a completed platform collaboration with matching completion evidence, eligible parties, no active review restriction and an unpublished eligible review can release. The publication transition emits a safe event once. Public policy remains undecided.

| Registered contract | Runtime |
| --- | --- |
| process-event | Consumer job, plus versioned coverage and provisional review timeout work |
| resolve-recipient | Inline with effect and receipt |
| evaluate-reminder | Dedicated fenced DA06 job |
| simulate-delivery | Isolated E11 fixture only |
| cleanup | Hourly bounded preview, no destructive action |
| instagram-sync | P09 sync job, opt-in worker, separate credentials and generation |
| analytics-recompute | P09 commit invalidation, compatible latest media evidence and revision-bound cache on final page. Existing TypeScript engines calculate on authorized reads. |
| financial-reconciliation | Hourly internal merchant unresolved and uncertain counts with observation acknowledgement. No external action or case resolution. |

Queries use indexed keys and bounded pages. Exact authorized totals still examine visible candidates in one scope. Group lookup and receipt identity are indexed. Dispatch and claim work scale with the limited batch. Recipient fan-out still scales with eligible members. Recheck real tenant cardinality before deployment.


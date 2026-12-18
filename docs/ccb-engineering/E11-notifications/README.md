# E11 · Shared Notifications, Reminders & Event Processing

The local Creator, Brand and Agent workspaces use a shared notification inbox. It projects committed business, networking and simulated provider evidence into account-scoped notices. The demo Admin workspace uses separate reviewer, finance and event-operations scopes. The Creator Action Center remains available for C16 tasks and their existing snooze and resolution controls.

- [Event inventory and policies](EVENT-INVENTORY.md)
- [Verification, benchmarks and screenshots](VERIFICATION.md)
- [Production data and integration handoff](PRODUCTION-HANDOFF.md)
- [Consolidated local increment index](../LOCAL-IMPLEMENTATION-INDEX.md)

## Capability record

| Capability | Local implementation and boundary |
|---|---|
| A01 Event inventory | The inventory records every C, B and E increment, including internal and intentionally quiet paths. |
| A02 Typed registry | 49 version-1 notification-producing event kinds, including five time-derived kinds. Another seven internal signal labels are classified and excluded from participant delivery. |
| A03 Event producers | Adapters read committed canonical local journals, guarded workflow history and verified simulator observations. |
| A04 Outbox | E01/E02/E03/E04/E05 and E08–E10 retain source evidence. B07/B09–B11 preserve versioned workflow history. A local inbox and job snapshot writes under one owner lock. Production must write an outbox in the source transaction. |
| A05 Idempotency | Event kind, source identity and typed recipient form the delivery key. Payload conflict detection, replay receipts, job generation and capped retention bound repeated work. |
| A06 Recipients | Canonical owner IDs, verified collaboration ownership, typed pairs, exact financial audiences and current Admin grants. Organization recipients are additionally isolated by account in the browser. |
| A07 Policies | One registry owns categories, text templates, priority, routing, grouping, local expiry and in-app delivery. |
| A08 Current authorization | Check source, current account and capability again when projecting, reading or opening. Blocked conversations and private planner evidence stay scoped. |
| A09 Records | One sanitized summary schema plus immutable event reference, template version, count, created, expiry and nullable read timestamp. |
| A10 Inbox | Shared list with all/unread, category filters, pagination, empty/error states, read controls and preferences. |
| A11 Unread | Header preview and inbox use the same indexed projection. Counts exclude hidden, expired and unauthorized rows. |
| A12 Navigation | A closed route registry and fresh source checks precede routing. Messages open the canonical conversation, B09 selects the campaign, and B11 selects the corresponding collaboration. Some other destinations open the authorized workspace section. |
| A13 Networking | Incoming requests, accepted connections and permitted conversation activity. Creator-peer messaging remains disabled. Blocks and unblocks are internal signals. |
| A14 Campaigns | B07 status on linked work and B09 applications, selections and invitations. Current ownership is derived from canonical campaign IDs. |
| A15 Negotiation | Offer/counteroffer, awaiting acceptance, exact confirmed offer version and expiration reminders. |
| A16 Execution | Submitted content, requested revision, exact approval, manual publication reference, completion and outstanding deadlines. E04 publication follows its own completion-evidence checks. |
| A17 Creator intelligence | C08 and C09 dated owner actions through C16. Private C17/C18 diagnostics have no independent producer. Passive metrics and uncertain evidence remain quiet. |
| A18 Subscription | Verified activation/renewal, charge failure, confirmed future cancellation, paid end, upcoming paid expiry and customer-relevant reconciliation. Mandate and return URLs have no success side effect. |
| A19 Campaign payments | Obligations, payer requests, collection and failure, recognized Creator earnings, confirmed split and status/completion of settlement. An associated payer can see a generic evidence-review notice while a payment has open items. |
| A20 Financial Admin | Refund review/decision and verified completion/failure are distinct. Finance reconciliation is restricted and requires the corresponding role. |
| A21 Verification/reputation/moderation | Applicant decisions within Brand access, reviewer queue, published reviews, reporter receipts/current status, subject restriction and reversal. |
| A22 Reminder architecture | Five policy types with canonical due and expiry times. Verification events and publication eligibility are event-driven. No independent due date exists for requesting a review in E04 or providing more information in E01. |
| A23 Invalidation | Recompute current candidates. Changed due time creates a new key, and cancellation fences an in-flight claim. Fulfilled or revoked work loses visibility immediately on the next authoritative refresh. |
| A24 Job registry | Eight typed job names, two locally executed business handlers, synthetic operator recovery and a simulated external channel contract. Provider sync, analytics recomputation and finance reconciliation have reserved job identifiers. |
| A25 Lifecycle | Pending, scheduled, claimed, running, succeeded, retry, failed, terminal and cancelled, with leases and generation checks. |
| A26 Recovery | Transient or rate-limited retries, capped exponential backoff, and scoped replay. Validation, authorization, unsupported and uncertain finance errors have no blind retry. |
| A27 Preferences | Owner-scoped optional network, campaign and planning controls. Account, safety, contract and financial notices are always available when currently authorized. |
| A28 Grouping | Only conversations group, by typed recipient, exact thread and 30-minute UTC bucket. Financial, safety and contractual events retain independent identities. |
| A29 External delivery | Provider-neutral email/push dispatch and result types with a deterministic simulator. All policies use in-app only. |
| A30 Synchronization | Local origin lock, cross-tab storage notifications, domain commit signals, focus refresh and periodic reminder wake-up. No production Realtime is connected. |
| A31 Operations | Existing demo Admin shell, isolated fixture operator, bounded failure classes and redacted run references and timestamps. Replay is limited to the controlled synthetic job. |
| A32 Retention | Local preview cap, expiry and idempotency windows run on access. Original business and money evidence remains in its source module. Production retention is open. |
| A33 Performance | Hash maps for event, ownership, jobs and inbox indices, due/lease heap, bounded query pages and processing batches. Benchmark separates preparation from warm lookups. |
| A34 Release | Review validation and the build chain fail closed for commercial release until production notification, security, consent and operational requirements are approved. Existing financial gates remain in place. |

## Design and review

Policy and typed event encoding are separate from source adapters, projection, queue transitions and React. The browser adapter owns local transactions. React renders only visible page slices and uses one controller per active workspace. An epoch guard drops stale asynchronous results during an account change. The projection and destination entry points use the same canonical sources. Date-only campaign deadlines use the accepted agreement timezone.

The local transaction coordinates live tabs on one origin and under one account. Storage is inspectable and editable by the browser owner. The demonstration uses fixture sessions and verified simulator evidence. Background processing stops when the relevant workspace is closed. This workspace has no usable Git metadata, so the file inventory lists inspected implementation paths. It does not establish an authoritative diff.

## Changed paths

| Area | Paths |
|---|---|
| Core contracts | `lib/notifications/policy.ts`, `contracts.ts`, `inbox.ts`, `jobs.ts`, `business.ts`, `local-sources.ts`, `local.ts` |
| Source integration | `lib/ccb-data.ts`, `lib/campaigns/lifecycle.ts`, `lib/moderation/model.ts`, `lib/reputation/local.ts` |
| Workspace | `components/ccb/notifications.tsx`, `notifications.module.css`, `ccb-app.tsx`, `workspace-pages.tsx`, `execution-workspace.tsx`, `organization-networking.tsx` |
| Demo Admin and access | `lib/trust-access/admin-browser.ts`, `components/trust-access/demo-admin-workspace.tsx`, `applicant.tsx` |
| Verification | `tests/notifications.test.mjs`, `tests/fixtures/execution.mjs`, `scripts/verify-notifications-browser.mjs`, `scripts/benchmark-notifications.mjs`, `scripts/validate-notifications.mjs`, `package.json` |
| Engineering | E11 package, consolidated index, master progress, shared roadmap, verification and integration, functionality, algorithm and privacy inventories, applicable source handoffs |

The Creator–Brand application remains local. Commercial approval, real Cashfree certification, authenticated production storage, live workers, email and push delivery, and independent system verification are pending. Advertising and direct Instagram publishing remain deferred.

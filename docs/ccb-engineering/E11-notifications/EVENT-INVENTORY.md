# E11 event inventory

The policy registry in [policy.ts](../../../lib/notifications/policy.ts) is the definitive version-1 source of templates, priorities, destinations, grouping and channel decisions. Event source IDs use committed record and transition identities. Fixture simulators write their existing ledgers before E11 observes them. The inventory below covers active producers, consumer eligibility and intentionally quiet modules.

## Increment coverage

| Module | Evidence and notification integration |
|---|---|
| C01 · Growth Intelligence | Account metrics. No new event for a trend fluctuation or refresh with no durable authoritative completion receipt. |
| C02 · Audience Intelligence | Read-only evidence; no notification of demographic or inferred audience changes. |
| C03 · Engagement Intelligence | Read-only analysis; missing denominators and fluctuations produce no notice. |
| C04 · Content Intelligence | Analytics observations support qualified views. No content-provider refresh event is fabricated. |
| C05 · Publishing Intelligence | Recommendation views remain pull-based. Scheduling recommendations do not represent actual publishing. |
| C06 · Audience Quality | Passive evidence and assessment. No safety or quality notice is inferred. |
| C07 · Forecasting | Predictions remain pull-based. A forecast crossing alone does not establish a committed outcome. |
| C08 · Growth Planner | Current dated, unresolved, owner-authorized planning actions from C16 can generate planning reminders. |
| C09 · Experiment Lab | Current dated C16 experiment follow-up actions can generate a planning reminder. No estimated result is reported as an outcome. |
| C10 · Anomaly Detection | Intentionally skipped in the programme. No producer. |
| C11 · Content Studio | Existing local studio/action workflow. No external publishing event. Qualifying campaign submission/publication references arrive through C13/B11. |
| C12 · Opportunities | A committed B09 application, application stage and pending B10 invitation reach the relevant participant. |
| C13 · Collaborations | The shared B10 agreement and B11 execution events supply versioned evidence. Privately tracked external work remains in C13/C16. |
| C14 · Portfolio and Media Kit | Uses current disclosure itself. No recipient notification for an analytics grant, revocation or profile view. |
| C15 · Campaign Reports | Owner reporting continues on eligible evidence. No export, analytics content or report metadata enters E11. |
| C16 · Action Center/Settings | Supplies private dated C08/C09 reminder inputs. C16 action commands stay in their existing consumer. E11 has its own delivery preferences. |
| C17 · Market Finder | Private on-demand intelligence. Dated work initiated via C09 follows the C09 rule. |
| C18 · Areas to Improve | Private on-demand intelligence. Confirmed dated actions routed into C08/C09 follow those rules. |
| B01 · Brand Overview | Reads current business data. No duplicate event from dashboard projections. |
| B02 · Discovery | Searches and profile reads produce no notice. |
| B03 · Matching | Recommendations remain pull-based. Selected application transitions follow B09. |
| B04 · Comparison | Comparison is a private view. No event. |
| B05 · Evaluation | Derived performance/reliability views are private. Review publication uses E04. |
| B06 · Shortlists | Private shortlist membership changes do not contact the Creator. |
| B07 · Campaign Management | On authorized linked collaboration, latest versioned campaign status transition is meaningful. Unassociated campaigns are excluded. |
| B08 · Planning/Budget | Private planning and budget simulations. No message or payment effect. |
| B09 · Applications/Selection | Real stage history supplies incoming applications, recipient updates and contractual selection notices. |
| B10 · Invitations/Agreements | Pending invitation, offer/counteroffer, action required and exact accepted version. Pending actions/reminders re-evaluate state and expiry. |
| B11 · Execution/Approvals | Versioned submissions, changes requested, approvals, manual publication, eligible completion and deliverable due time. |
| E01 · Verification | Request receipt to authorized demo reviewer. Information request, approval, rejection and revocation to original applicant. Applicant-only projection remains available before a grant. |
| E02 · Connections | Incoming and accepted relationship events. Block/unblock and permission changes update visibility and stay internal. |
| E03 · Messaging | A permitted stored message produces generic activity, keyed by typed pair and recipient. Drafts, message reads and private text create no notice. |
| E04 · Reputation | Publication from canonical completion, double-blind release and current safety rules. Private submissions and review text are omitted. |
| E05 · Moderation | Reporter receipt and reporter-visible status, plus restricted subject notices and reversals. Intake is available to the demo reviewer. Evidence and reviewer notes stay protected. |
| E06 · View as Brand | Read-only transparency projection. No outbound or synthetic activity. |
| E07 · Entitlements | Current route/capability access for visible notices and navigation. Actual billing transitions come from E08. |
| E08 · Subscriptions | Verified paid activation/renewal, failed charge, confirmed cancellation, expired paid coverage and upcoming coverage end. Uncertain receipts, redirect results, mandates and raw provider payloads produce no success. |
| E09 · Campaign payments | Accepted obligation, payer request, collection/failure, earnings recognition, split, partial/status settlement and verified full settlement. Commission stays internal. |
| E10 · Financial administration | Refund request/decision/progress with independently verified completed/failed outcomes. Scoped finance reconciliation and settlement discrepancy notices. Audit data, raw records and exports stay outside participant inboxes. |
| E11 · Shared Processing | Projection, reminder evaluation, read/preferences, bounded retry, operations and aggregate status. |
| E12 · Agent workspace | Agent typed recipient for Creator–Agent and Brand–Agent social events and applicable B09–B11/E07–E10 journals. Creator-peer relationships are allowed while peer messaging remains disabled. |

## Audience and policy

| Destination scope | Authorized event kinds | Conditions |
|---|---|---|
| E02 receiver or original requester | `connection-request`, `connection-accepted` | Exact typed pair, current authority, current actionable request or visible accepted status. No block disclosure. |
| E03 message recipient | `message-received` | Active permitted conversation, trusted authorship, current typed participant, no block. A 30-minute UTC bucket groups a single thread. |
| Selected Creator / owning organization | `campaign-invitation`, `application-received`, `application-updated`, `creator-selected`, `campaign-updated` | Actual campaign/application linkage. Creator gets invitation and updates. Owning organization gets application receipt. |
| Opposite negotiation party or parties to agreement | `proposal-received`, `agreement-action`, `agreement-accepted` | Current collaboration and committed offer version; no award, contract or approval inferred from draft. |
| Creator or associated reviewer | `deliverable-submitted`, `revision-requested`, `content-approved`, `publication-recorded`, `collaboration-completed` | Exact collaboration/version. Submission and publication reference go to commercial party. Review decision goes to Creator. Completion goes to both. |
| Published review subject | `review-published` | Canonical completion, eligible publication time, current review restriction check. |
| Subscription manager | `billing-activated`, `billing-renewed`, `billing-failed`, `billing-cancelled`, `billing-ended`, `billing-reconciliation` | Creator self or current organization owner. Relevant reconciliation refers to the current checkout; a failed mandate is excluded from billing payment failure. |
| E09 payer | `payment-requested`, `payment-collected`, `payment-failed`, `payment-reconciliation` | Verified obligation ownership, with an unresolved linked issue for reconciliation. Collection is independent of Creator settlement. |
| E09 Creator beneficiary | `obligation-created`, `creator-earnings-recognized`, `split-confirmed`, `settlement-updated`, `settlement-completed` | Canonical linked beneficiary and exact financial state, including aggregation of settlement evidence. |
| E10 transaction customer and applicable beneficiary | `refund-requested`, `refund-approved`, `refund-rejected`, `refund-failed`, `refund-completed` | Exact immutable refund source and owned subscription/campaign flow. |
| E10 reconciler | `finance-case` | Finance-specific access and reconcile right. No customer data in summary. |
| E01 applicant / demo reviewer | `access-updated`, `access-requested` | Applicant current session and membership; reviewer scope through demo Admin. |
| E05 reporter, subject or reviewer | `report-received`, `report-updated`, `restriction-updated`, `moderation-case` | Source projection controls eligibility. Separate subject-only restrictions and reversals. |
| Typed owner of scheduled source | `deliverable-due`, `negotiation-due`, `payment-due`, `coverage-due`, `planning-due` | Same authorization, current source and due key revalidated when running and opening. |

Internal classifications include `connection-block`, `connection-unblock`, `report-inspected`, `review-submitted`, `commission-allocated`, `mandate.updated` and `financial-audit`. These labels are distinct from the 49 delivered event kinds. Event adapters pass allowlisted metadata only. E08 and E09 use local append-order or revision references so native IDs that contain provider fingerprint inputs stay in their source journals. Templates carry no bodies of collaboration documents, links supplied by a participant, messages, review text, bank metadata or private moderation notes.

## Reminder fixtures and preferences

| Reminder | Lead and expiry | Sources that invalidate it |
|---|---|---|
| Deliverable | 24 hours before local 23:59 in the accepted timezone, through 24 hours after due | Fulfillment, cancellation, changed due, owner or agreement |
| Negotiation | 12 hours before committed offer expiry, expires at expiry | Accepted, superseded, declined or inaccessible offer |
| Campaign payment | 48 hours after acceptance for an outstanding local payment, expires 14 days after acceptance | Verified settlement of the payer's obligation, revoked authority |
| Paid coverage | 72 hours before paid period end, expires at period end | Updated coverage, no eligible paid access, prior expiry |
| Private planning | 24 hours before date or instant, through the following 24 hours | Task resolved/dismissed, source disabled, changed deadline or entitlement |

Optional categories are professional networking, campaign updates and Creator planning. Existing essential notices remain available while entitled and authorized. Muting a category suppresses new deliveries during the mute and hides existing rows. Retained historical rows can reappear when it is re-enabled. Local notices expire after 14 days for networking or 60 days otherwise, with up to 250 retained per account scope and a 75-day replay horizon. These are controlled local values. Production timings, channels, preferences and data retention await approval.

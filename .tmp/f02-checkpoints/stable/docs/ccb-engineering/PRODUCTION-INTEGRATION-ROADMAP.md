# Production integration roadmap

| Increment | Current handoff |
| --- | --- |
| P01 | Internal Supabase Auth and restricted data-access foundation implemented and verified. [Implementation and evidence](P01-supabase-foundation/README.md) |
| P02 | Complete for internal testing. Ten Auth accounts, canonical ownership, professional profiles and Brand access requests verified. Authenticated Creator and shared Brand/Agent workspaces restore the released navigation with live or unavailable states. [Workspace correction](P02-identity-provisioning/WORKSPACE-CORRECTION.md) |
| P03 | Canonical professional networking, portfolio publication and Brand-only consent integrated for the internal workspaces. [Scope and evidence](P03-connections-consent/README.md) |
| P04 | Canonical private messaging and Supabase Realtime integrated for internal workspaces. [Scope and evidence](P04-messaging-realtime/README.md) |
| P05 | Internal campaigns, invitations, applications, shortlists and planning integrated. [Scope](P05-campaigns-applications/README.md) |
| P06 | Exact mutual agreements and unpaid references verified for Brand and Agent. [Scope](P06-negotiations-agreements/README.md) |
| P07 | Submission through explicit completion verified. Private scheduling and manual external work have [limits](P07-collaboration-execution/README.md). |
| P08 | Mutual reviews and audited internal moderation verified. [Scope](P08-reviews-moderation/README.md) and [combined checks and limitations](P05-P08-VERIFICATION.md) |
| P09 | [Instagram sync](P09-instagram-sync/README.md) restricted worker and 03800–04200 installed internally. Four assigned slots and dashboard sync verified with controlled provider responses and unconfigured browser sessions. No live Instagram credentials. |
| P10 | [Creator adapters](P10-creator-intelligence/README.md) windowed account data, planning, experiments, Market Finder, opportunities and report selection tested with controlled evidence. Draft reauthentication verified. Connected UI and full parity remain open. |
| P11 | [Commercial intelligence](P11-commercial-intelligence/README.md) hosted release and withdrawal tested. Bounded discovery filters and consent-gated negotiation preparation added. See [feature acceptance](P09-P11-ACCEPTANCE.md) for scope and remaining work. |
| P12 | [Entitlements](P12-entitlements/README.md) · Internal E07 policy, explicit Free heads and restricted management for all ten participants. Public allocations pending. |
| P13 | [Subscription billing](P13-subscriptions-billing/README.md) · Internal reservation, signed controlled evidence, coverage and cancellation. Merchant certification pending. |
| P14 | [Marketplace finance](P14-marketplace-finance/README.md) · Canonical unpaid obligations, journal, reviewer separation and controlled financial effects. [Verification and release limits](P12-P14-VERIFICATION.md). No live execution. |
| P15 | [Notifications and workers](P15-notifications-workers/README.md) · Internal processing and restricted recovery verified. [Deployment and recovery](P15-notifications-workers/RUNBOOK.md) still require hosted activation. |
| P16 | [Persistence cleanup](P16-demo-cleanup/README.md) · Authenticated runtime audit, explicit data boundaries, retention candidate reporting and [closure register](P15-P16-CLOSURE.md). [Combined verification](P15-P16-VERIFICATION.md). No destructive execution. |
| F01 | [Internally accepted through 05500](F01-feature-completion/ACCEPTANCE.md) · Full eligible directory assessment, server allocation, private tools and financial paging. 900 tests, 354 additional Chromium assertions, ten accounts checked. [72 decisions](F01-feature-completion/register.csv) and [F02, P17 and dependency handoff](F01-feature-completion/HANDOFF.md). F02 follows below. |
| F02 | [Studio implementation and verification](F02-product-design/IMPLEMENTATION.md) · Owner selected D. All 132 role destinations, ten participants and four internal inspection views checked. No change to external release gates. [Meta preparation](F02-product-design/META-REVIEW.md) remains separate from certification. P17 has not started. |

Other increments retain the sequencing in the approved integration plan. Commercial release remains disabled.

## Authenticated UI acceptance requirement

Every integration increment must retain the released surfaces, visual components, navigation and safe controls of the approved frontend in real authenticated workspaces. Exercise real Creator, Brand and Agent accounts where applicable. Compare Brand and Agent shared commercial screens at 1440 px and 375 px. Verify actual workspace isolation separately from layout parity. Use authorized database projections for integrated features and explicit unavailable states for pending data.

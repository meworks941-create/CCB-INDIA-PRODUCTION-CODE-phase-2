# Shared platform extension roadmap

The approved implementation order is listed below. The planned local Shared implementation now includes E01–E12. The scope and limits of verification are recorded in each increment’s evidence.

1. **E01 — Brand Verification, Access Requests & Admin Foundation**. [Local implementation and evidence](E01-trust-access/README.md)
2. **E02 — Connections, Blocking & Profile Permissions**. [Implementation, verification and database handoff](E02-connections/README.md)
3. **E03 — Private Messaging & Conversation Management**. [Implementation, verification and database handoff](E03-messaging/README.md)
4. **E04 — Mutual Ratings, Reviews & Reputation**. [Implementation, verification and database handoff](E04-reputation/README.md)
5. **E05 — Reporting, Moderation & Admin Trust and Access**. [Implementation, verification and database handoff](E05-moderation/README.md)
6. **E06 — View as Brand & Profile Transparency**. [Implementation, verification and database handoff](E06-view-as-brand/README.md)
7. **E07 — Subscription Plans & Code-Based Feature Entitlements**. [Implementation, policy and handoff](E07-entitlements/README.md)
8. **E08 — Cashfree Subscription Billing, Checkout & Subscription Lifecycle**. [Local simulator, Cashfree contracts and production handoff](E08-billing/README.md)
9. **E12 — Agent Workspace & Multi-Participant Networking**. [Local implementation and evidence](E12-participants/README.md)
10. **E09 — Campaign Payments, Platform Commission & Creator Earnings**. [Local simulator, provider contract and handoff](E09-campaign-payments/README.md)
11. **E10 — Financial Administration, Refunds, Settlements & Reconciliation**. [Local workflows, verification and finance handoff](E10-financial-admin/README.md)
12. **E11 — Shared Notifications, Reminders & Event Processing**. [Local implementation, evidence and database handoff](E11-notifications/README.md)

Creator and Brand accounts support subscriptions under the approved plan. E12 adds controlled Agent subscriptions under independently configurable allocations. Agent commercial terms await owner approval. Feature availability belongs in centrally maintained, version-controlled code. Cashfree is the selected web payment provider. Final design and integration of the single production Supabase database follow E01–E08, E12 and E09–E11.

E05 reporting and moderation and E10 financial administration extend the Creator–Brand application’s demo Admin workspace at `/demo-admin`. Production integration follows the separate database design phase.

Advertising and direct Instagram publishing are deferred. E10 approval and release controls cover fictional financial operations in the demo workspace.

E11 provides the shared in-app inbox, local reminder and retry processing. Commercial release remains gated. Production database design and integration, real provider certification, actual external delivery, owner approvals and independent verification remain separate work. [Consolidated documentation index](LOCAL-IMPLEMENTATION-INDEX.md)

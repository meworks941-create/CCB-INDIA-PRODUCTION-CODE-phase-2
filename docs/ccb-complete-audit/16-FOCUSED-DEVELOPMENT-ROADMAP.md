# Focused development roadmap

| Task | Module / current state | Scope and likely files | Depends on | Complexity / expertise | Acceptance criteria |
| --- | --- | --- | --- | --- | --- |
| DEV-01 | Metric contracts / partial | Add source, period, units, freshness types; `ccb-data.ts`, analytics consumers | None | High; analytics + TS | Every displayed metric has explicit provenance and compatible period |
| DEV-02 | Finance ledger / partial | Centralize commitments, invoice totals, payment entries; `professional-data.ts`, creator/brand workspaces | DEV-01 | High; accounting domain | No duplicated paid source; partial/full/overdue invariants verified |
| DEV-03 | Match scoring / defective | Unify matching and campaign fit; `workspace-pages.tsx`, `brand-intelligence-workspace.tsx` | DEV-01 | High; ranking/statistics | One deterministic factor model, dynamic coverage, missing-data reasons |
| DEV-04 | Forecast / demo | Estimate scenarios from comparable median/variance; Brand intelligence | DEV-01, DEV-03 | High; analytics | Explain sample, variance, cost and budget constraints |
| DEV-05 | Retention / simulated | Replace or relabel 90-day generated series; charts and analytics pages | DEV-01 | Medium; data engineering | No detailed daily actual history outside retention window |
| DEV-06 | Campaign lifecycle / partial; B10 agreement flow locally implemented | Invitation, versioned offer, mutual acceptance and deliverable state transitions on the existing C13 record; `app` shell, B10 negotiation service and C13 workflow | DEV-02 | High; product workflow and transaction design | Each transition updates one shared record with history; production authorization, audit persistence and atomic budget protection remain required |
| DEV-07 | Payment/invoice / partial | Payment ledger, validation, duplicate prevention, print isolation; Creator business workspace | DEV-02 | High; finance + frontend | Invariants and isolated invoice export verified |
| DEV-08 | Creator intelligence / partial | Evidence-backed insights, goals and experiments; intelligence/business workspace | DEV-01 | High; statistics | No causal wording, insufficient sample state, period shown |
| DEV-09 | CRM/passport / partial | Verified record-derived reliability and renewal; brand/business workspace | DEV-06 | Medium; analytics | New creators show insufficient data, not zero quality |
| DEV-10 | Authorization / simulated | Central expiry/rights eligibility; Brand/Creator business workspaces | DEV-06 | Medium; security | Declined/expired content never eligible in any UI path |
| DEV-11 | Portfolio / demo | Public persistence, enquiry flow, analytics semantics; portfolio files | Backend contract | Medium; frontend/backend | Explicit privacy allowlist and public state contract |
| DEV-12 | Reports / partial | Shared report model and print/export isolation | DEV-01, DEV-06 | Medium; document UX | Missing metrics represented honestly, exports limited to report |
| DEV-13 | Responsive/accessibility / unverified | Test six viewport sizes and keyboard flows, globals.css/components | Stable routes | Medium; frontend QA | No critical overflow, controls accessible, evidence screenshots |
| DEV-14 | Backend adapter / absent | Supabase/Cloudflare service contracts and auth model | DEV-01/02/06 | Very High; backend/security | Tenant isolation, authorization, idempotency, audit tests |
| DEV-15 | Test harness / absent | Add unit/integration/browser tests to application | DEV-01/02/03 | Medium; QA automation | Stable automated checks cover math and workflows |

Each task should be assigned independently only after its dependencies and contract are agreed. Do not combine backend integration with formula correction in one oversized task.

B10 and B11 use existing application, collaboration and content approval identifiers. Their local results are in the [B10 verification](../ccb-engineering/B10-invitations-negotiations-agreements/verification/VERIFICATION.md) and [B11 verification](../ccb-engineering/B11-campaign-execution/verification/VERIFICATION.md) records. DEV-06 and DEV-14 remain open for production transactions, authenticated tenant isolation and durable event history. Independent acceptance remains pending.

## E01 shared platform extension

The [shared extension roadmap](../ccb-engineering/SHARED-EXTENSION-ROADMAP.md) records the approved E01-E11 sequence. E01 is locally implemented. Later increments are queued. [E01 implementation](../ccb-engineering/E01-trust-access/README.md)

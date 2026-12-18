# Brand functionality inventory

Primary evidence: `components/ccb/sidebar.tsx`, `components/ccb/workspace-pages.tsx`, `components/ccb/brand-intelligence-workspace.tsx`, `components/ccb/action-dialogs.tsx`, `components/ccb/ccb-app.tsx`, `lib/ccb-data.ts`, and (for B01) `lib/brand-dashboard.ts`.

| Area | Existing behavior and integration | Assessment |
| --- | --- | --- |
| Brand context and overview | B01 adds an owner-scoped dashboard read model for campaign, application, saved-shortlist, linked C13 deadline/progress and timestamped activity data. It distinguishes empty from unavailable sources and routes actions to existing workflows. No direct BR/FUN overview ID exists in the audited inventory; this is an integration increment. | Implemented in the local demo; 15 focused tests and 25 Chromium checks; independent review pending. See `docs/ccb-engineering/B01-brand-overview/README.md`. |
| Creator discovery/search | FUN-021. Published C14 profiles and labeled fictional listings share normalized retrieval, compatible measurements, audience marginals, grouped filters, sorting and pagination. Existing shortlist actions reuse FUN-023. | Implemented and verified locally. See [B02 engineering](../ccb-engineering/B02-creator-discovery/README.md). |
| Recommended creators | FUN-022 uses the campaign brief, current authorized candidates, evidence groups and factor explanations. | Implemented locally; see [B03](../ccb-engineering/B03-creator-matching/README.md). |
| Saved/comparison lists | FUN-023 supplies Brand-scoped general saved IDs and B04 comparison. B06 adds current-directory validated memberships, named collections, optional same-Brand active campaign references, normalized search/filter/sort, scoped bulk operations and B01 aggregation. B04 retains current C14 selection and measurement gates, reference deltas, evidence coverage and current B03 brief context. | B06 is implemented locally; 15 focused tests, full 444-test suite and TypeScript pass. The follow-up Chromium run passed 61 checks. See [B04](../ccb-engineering/B04-creator-comparison/README.md) and [B06](../ccb-engineering/B06-creator-shortlisting/README.md). |
| Creator profile preview and evaluation | Profile drawers open B05 for discoverable creators. Current C14 summaries, explicitly shared trends and selected-post measures, compatible cohorts and Brand-owned delivery evidence support separate evaluation dimensions. Related FUN-021–024 supply entry points and actions. No dedicated evaluation ID is assigned. | Implemented and verified locally. [B05 engineering](../ccb-engineering/B05-creator-evaluation/README.md) |
| Campaign creation | B07 supports owner-scoped draft, publish, edit and close operations. Creator discovery uses public compensation terms. | 31 follow-up Chromium checks passed locally. [B07 verification](../ccb-engineering/B07-campaign-management/VERIFICATION.md) |
| Applications/lifecycle | FUN-026 uses B09 owner-scoped review, B03–B08 evidence, shared application stages, explicit atomic decisions and current-feasibility checks. B10 continues that existing application/invitation relationship into negotiation without changing the selection decision. | B09/B10 locally verified; independent review and production authorization pending. [B09](../ccb-engineering/B09-application-review/README.md) · [B10](../ccb-engineering/B10-invitations-negotiations-agreements/README.md) |
| Invitations, negotiations and agreements | B10 uses C14-discoverable Creator profiles, current B07 campaigns, B09 applications and the existing C13/FUN-049 collaboration record. Immutable offer versions, mutual acceptance, exact budget checks and participant-scoped projections feed the B01 summary. No new FUN or BR identifier was assigned. | 11 B10 domain tests, TypeScript, 58 Chromium checks, all B01–B09 browser regressions and 100/1,000/10,000-record benchmark; local demo only. No authentication, production persistence, payment, legal signature or B11 execution. [B10 report](../ccb-engineering/B10-invitations-negotiations-agreements/README.md) |
| Campaign execution and content approvals | FUN-038 and the retained execution portion of FUN-029. Brand Content Approvals and Creator Collaborations share the C13 record derived from immutable B10 scope. Review binds to the current submission version, updates revision allowance and feeds B01 and B05. B07 guards campaign completion. | B11 locally verified across 493 automated cases and 86 Chromium checks. The C15 performance projection requires current permission and qualified provider evidence. [B11 report](../ccb-engineering/B11-campaign-execution/README.md) |
| Campaign planner/budget | FUN-027 uses authorized, revision-scoped packages, bounded or exact search, independently verified cost, historical scenarios, alternatives and sensitivity. | 468 tests and 46 Chromium checks passed locally. [B08 implementation](../ccb-engineering/B08-campaign-planning/README.md) |
| Campaign health | Corrected `computeHealth` excludes unconfirmed applications from committed value, shows uncapped utilization and separates marketing-data absence. Estimated spend remains a stage-weighted heuristic. | Implemented by static inspection; not browser verified |
| Creator matching | FUN-024 opens the same B03 workflow from Brand intelligence. | Deterministic local matching verified; calibration and independent acceptance pending. |
| CRM/relationships | Derived from brand applications and local notes. | Partial; history is not a verified performance record |
| Conflicts | Conflict panel checks demo deal restrictions/availability from local data. | Partial; contractual categories and date overlap coverage need verification |
| Campaign finance | `isCommitted` is shared with health; pending states excluded. Shows budget, committed fees and signed remaining balance. | Static calculation verified against seed; actual spend/invoices unavailable |
| Rate intelligence | Fictional cohort distribution and private brand application values. | Labeled simulated; sample/median definitions inconsistent in some views |
| Meta ads | Seed ad records compute spend, impressions, clicks, conversions, value, CTR, CPM, CPC, CPA, ROAS. | Functional simulation; filters and zero cases not fully exercised |
| Partnership ads | Authorization ledger and creator approval state create simulated amplification records. | Functional simulation; expiry needs audit across all mutation paths |
| Intelligence feed/reports | Rule-generated actions route to named pages; generic reports are available. | Partial; no actual marketing outcomes or validated attribution |

Brand-only analytics, attribution and advertising are demo values. Real Meta account, delivery, permission and spend are not connected.

## E01 shared platform extension

E01 connects the existing Brand demo accounts to immutable campaign tenant IDs. Personal-address applicants use a separate organization-scoped access request and current exception grant. [E01 implementation](../ccb-engineering/E01-trust-access/README.md)


### E02 local implementation

Brand members network on behalf of their organization. Discovery, comparisons, saved lists, profile drawers and new commercial proposals respect current E01, E02 and C14 decisions. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

Authorized Brand employees use an organization-owned conversation with an individual read position and attributable send operations. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

Authorized Brand members share the organization review slot per completed collaboration and can view eligible Creator reputation. Human actor attribution stays internal. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

Authorized Brand members report as the organization, with individually recorded attribution, and see the organization case history. [Engineering package](../ccb-engineering/E05-moderation/README.md)


### E06 local implementation

The existing published Creator drawer and owner preview share the authorized professional profile and reputation formatting. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

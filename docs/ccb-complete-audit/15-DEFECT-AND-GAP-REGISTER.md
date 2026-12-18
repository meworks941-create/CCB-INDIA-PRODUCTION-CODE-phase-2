# Defect and gap register

| ID | Priority | Area | Finding and evidence | Impact | Recommended correction |
| --- | --- | --- | --- | --- | --- |
| F-001 | P1 | Brand discovery | Two independent match scores (`workspace-pages.tsx` CreatorCard and Brand Intelligence weighted model) | Inconsistent recommendations | Normalize one campaign-aware scoring utility |
| F-002 | P1 | Matching | Fixed coverage values and sparse factors in `brand-intelligence-workspace.tsx` | Overstates data completeness | Compute coverage from available inputs; expose missing fields |
| F-003 | P1 | Campaign finance | B10 now records an explicit agreed-terms snapshot and B01 summary, but legacy `FUN-029` campaign health still infers commitment from application status; no invoice/cash ledger exists | Campaign health may omit or mislabel B10 commitments; paid amounts remain unavailable | Reconcile FUN-029 to canonical B10/C13 agreement snapshots, then add a separate invoice/payment ledger |
| F-004 | P1 | Forecast | Fixed 0.72/1/1.28 scenarios; incomplete budget-to-creator coupling | False precision | Use historical comparable median/variance with explicit sample |
| F-005 | P1 | Retention | 90 generated daily points in `ccb-data.ts` | Misrepresents retention if labeled actual | Label simulated or align detail to rolling 30 days |
| F-006 | P1 | Payments | `CollaborationRecord.paid` and `Invoice.paid` coexist | Reconciliation/duplicate payment risk | One payment ledger with idempotent entries |
| F-007 | P1 | Partnership ads | Approved state shown as eligibility; expiry needs end-to-end enforcement | Expired authorization could remain actionable | Central eligibility predicate on all create/read paths |
| F-008 | P2 | Discovery | Hard thresholds and score additions in `CreatorCard` | Weak campaign fit | Match actual objective, budget, deliverables and brief |
| F-009 | P2 | Campaign finance | Uncommitted balance can be negative after correction (desired for overrun), but visual labeling should clarify cash vs commitment | Confusion | Separate allocated, committed, invoiced, paid and cash balances |
| F-010 | P2 | Analytics | Snapshot and generated series have incompatible periods | Misleading comparisons | Add period/source metadata to every metric |
| F-011 | P2 | Reporting | `window.print()` used in reports | Dashboard print contamination possible | Verify and scope print stylesheet |
| F-012 | P2 | Portfolio analytics | Simulated counters resemble traffic analytics | Commercial misrepresentation risk | Label sample records and add real event persistence later |
| F-013 | P2 | CRM | History derived from applications with modeled rates | Treats pipeline as relationship outcome | Separate proposed and confirmed/completed relationship facts |
| F-014 | P2 | Cross-workspace | Local storage remains the shared B10 invitation/offer/agreement store; role projections are client-side | No multi-user synchronization, authenticated participant authorization, RLS or concurrent transaction safety | Backend API, immutable tenant/account identity and revision-checked transactional persistence |
| F-015 | P2 | Goals/experiments | Thin sample/variance handling | Recommendations may overstate evidence | Add sample-size and data-coverage state |
| F-016 | P3 | UI | Dense long workspace modules | High cognitive load | Progressive disclosure and task-first summaries |
| F-017 | P3 | Responsive | B10 now has 1440 px and 375 px Chromium overflow checks and screenshots; unrelated routes retain their own coverage | This does not establish responsive correctness for every workspace route | Continue route-specific viewport and touch checks |
| F-018 | P3 | Code quality | Large components and long inline expressions | Hard to review and maintain | Extract domain utilities and subviews incrementally |
| F-019 | P3 | Settings | Generic page fallback in `workspace-pages.tsx` | Settings may be mostly placeholder | Inventory controls and implement scope in later task |
| F-020 | P4 | Production | No genuine attribution/Meta/Ads connection | Limited outcome measurement | Verify API/permission feasibility separately |

Severity reflects user/business impact for a future product. Simulation disclosures reduce prototype deception risk but do not eliminate production gaps.

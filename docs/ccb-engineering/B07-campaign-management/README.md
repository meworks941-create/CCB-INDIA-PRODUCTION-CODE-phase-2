# B07 — Campaign Creation & Management

**Browser follow-up during B08.** 31 local Chromium checks passed, with captures at 1440 and 375 px. This run supersedes the earlier startup limitation recorded below. [Verification evidence](../B08-campaign-planning/VERIFICATION.md#browser-evidence)

## Scope and status

B07 implements the retained Brand campaign creation and management flow for the existing `FUN-025` campaign creation functionality. It uses the shared canonical `Campaign` record and existing Creator marketplace, B03 matching and B06 shortlist workflows. No new `FUN-*` or `BR-*` identifier is assigned. B08–B11 remain unimplemented, and C08 was not changed.

Local implementation is complete for this increment. Automated and TypeScript verification passed. Browser interaction verification was attempted but Chromium could not launch because its GPU cache was locked by another process; no screenshots were produced. Independent review, formal acceptance, authenticated production persistence and production readiness remain pending.

## Access paths

- Brand workspace → **Campaigns** → **Create campaign** opens the six-step campaign editor.
- Existing Draft and Open campaign cards provide **Edit**; Drafts can be reviewed and published from the editor.
- Open and Active cards expose the existing **Saved Creators** workflow for campaign shortlist management.
- A published Open campaign is projected into Creator → **Brand Opportunities** through the shared marketplace listing. Private campaign ceilings and Brand ownership fields are excluded from that projection.
- Brand Overview consumes B01's existing dashboard calculation and the new campaign summary calculation.
- B03's **Recommended Creators** workspace can be initialized from the canonical campaign requirement adapter.

## Required user-facing capabilities

All requested capabilities have a local implementation path. Capabilities depending on an authenticated backend, live provider evidence or production concurrency remain production-deferred.

| Capability | Local result |
|---|---|
| Create a campaign | Six-step Brand editor creates one owner-bound canonical Draft. |
| Save campaign drafts | Validated draft save preserves a stable campaign ID and increments its revision on edits. |
| Edit campaigns under lifecycle constraints | Draft/Open editing is owner checked; material changes are blocked while dependent active applications or C13 work exist. |
| Define objectives | Supported objective options are stored on the canonical campaign. |
| Define requirements | Required and preferred B03-compatible criteria are normalized and revisioned. |
| Specify target audiences | Country, city and age requirements include an explicit required/preferred mode and optional minimum share. |
| Set mandatory and preferred creator criteria | Categories, skills, languages, formats, locations and available performance criteria use typed requirement contracts. |
| Define content formats and deliverables | Format and positive integer quantity per creator, optional due date and planned creator slots produce a derived planned total. |
| Define compatible budgets | Exact minor-unit total, currency, per-creator maximum and per-deliverable rate are stored separately; unlike currencies remain separate. |
| Establish dates and deadlines | Strict calendar dates, campaign timezone, application deadline, start/end and in-range delivery due dates are validated. |
| Validate publication readiness | The Draft → Open transition requires all publication fields and cross-field constraints to pass. |
| Publish, activate and close campaigns | The supported Draft/Open/Active/Completed/Cancelled/Archived transitions are enforced. |
| Connect to the Creator marketplace | Only eligible Open opportunities are allowlist-projected for Creator display. |
| View details and summaries | Campaign cards, lifecycle badges, deadlines and owner-scoped summary metrics use canonical campaign/application/shortlist records. |
| Associate existing Brand shortlists | B06's existing Brand-owned campaign association remains the only shortlist model. Membership never implies application or selection. |
| Generate B03 matching requirements | A typed adapter converts current campaign criteria into B03's existing brief grammar, without duplicating its scoring engine. |
| Cancel, complete and archive | Terminal transitions retain historical applications and require dependencies to be resolved first. |

## A01–A12 implementation matrix

| Algorithm | Status and evidence |
|---|---|
| A01 Identity and ownership | Implemented in `lib/campaigns/identity.ts`; stable demo Brand IDs are validated at domain mutation and summary boundaries. Conflicting campaign IDs fail closed. Production must use authenticated immutable tenant IDs. |
| A02 Requirement normalization | Implemented in `lib/campaigns/requirements.ts`; B03's typed criteria are reused, lists are Unicode-normalized, deduplicated and ordered, and matching fingerprints ignore label case and order. |
| A03 Cross-field constraints | Implemented in `lib/campaigns/validation.ts`; required/preferred contradictions, follower bounds, audience shares, format consistency and planned-total overflow are checked. |
| A04 Money validation | Implemented in `lib/campaigns/money.ts`; decimal text converts exactly to minor units, currencies are explicit, caps are separate and sums partition by currency. The current marketplace publish flow requires INR. |
| A05 Deliverable aggregation | Implemented in `plannedDeliverableTotals`; each format's per-creator quantity is multiplied by planned slots. These are planned quantities, never completed work. |
| A06 Temporal validation | Implemented in `lib/campaigns/time.ts`; dates must be real `YYYY-MM-DD` calendar values, timezone names must be supported, deadlines cannot follow start dates, end dates cannot precede starts, and due dates must fall within the campaign window. |
| A07 Lifecycle | Implemented in `lib/campaigns/lifecycle.ts`; allowed transitions are explicit, publication is readiness-gated, completion waits for campaign end, and dependent application/C13 records block unsafe close/cancel/archive operations. |
| A08 Revision and change management | Draft/Open edits retain identity and creation time, increment revision and update `requirementsRevision` only when B03-relevant requirements change. Application-linked Open campaigns reject material edits while allowing presentation-only title changes. |
| A09 Creator opportunity projection | Implemented in `lib/campaigns/projections.ts`; the projection is allowlisted and excludes Brand tenant identity and confidential total/per-creator budget fields. Current revision-managed campaigns must still pass readiness. |
| A10 B03 brief adapter | Implemented in `lib/brand-matching/brief.ts`; it preserves required versus preferred semantics and tags generated rules with campaign ID and requirement revision. Unsupported measurement cases are reported as limitations instead of coerced. |
| A11 Campaign summary | Implemented in `lib/campaigns/summary.ts` and connected to Brand Campaigns and B01. It counts unique campaign/application identities, separates shortlist memberships from applicants, distinguishes unavailable from zero, and groups ceilings by currency. |
| A12 Idempotency and dependencies | Implemented in `saveCampaignDraft` and `transitionCampaign`; a repeated save uses the same ID, same-state transition is idempotent, duplicate IDs are rejected, invalid mutations return the unchanged collection, and dependency history is retained. Production transactions are deferred. |

## Canonical contracts and source facts

`Campaign` in `lib/ccb-data.ts` remains the source of truth for campaign identity, Brand ownership, lifecycle status, title/description/objective, currency-coded budget, planned slots, creator criteria, deliverable requirements, dates, timezone and revisions. Existing `Application` records remain separate. C13 deal references are passed to lifecycle guards as active dependency IDs; no future agreements or delivery records are fabricated. `CreatorShortlist` in `lib/creator-shortlists/model.ts` remains the only campaign shortlist contract.

`requirements.ts` produces normalized criteria and deliverable facts. `plannedDeliverableTotals` is a derived view. Creator opportunity and B03 brief are projections from current canonical campaign requirements, not parallel campaign records. React component state is limited to the editor form and is committed through the domain mutation functions.

The demo mapping from Brand display names to stable `brand-demo-*` identifiers is a migration seam only. It is not production authentication or authorization evidence.

## Lifecycle transition matrix

| Current | Allowed next state | Gate |
|---|---|---|
| Draft | Open, Cancelled | Open requires full publication readiness. |
| Open | Active, Cancelled | Cancellation is blocked while a non-terminal application or active C13 workflow depends on the campaign. |
| Active | Completed, Cancelled | Completion requires end date reached and dependencies resolved; cancellation has the same dependency guard. |
| Completed | Archived | No active application/C13 dependency. |
| Cancelled | Archived | No active application/C13 dependency. |
| Archived | — | Terminal. |

Each transition is owner-scoped, increments the campaign revision, records an explicit transition result and retains the campaign/application history. Repeating the current status is idempotent.

## Requirement and deliverable contracts

- `OpportunityCriteria` is reused from B03: attribute sets, locations/work mode, audience segments/shares, follower ranges, compatible windowed metrics and compensation. Mandatory and preferred values are distinct; contradictory overlap is rejected.
- Deliverables use `CampaignDeliverableRequirement`: stable requirement ID, supported format, whole-number `quantityPerCreator`, optional date and description. Planned total is `creators × quantityPerCreator` per format.
- Example: 3 creator slots × 2 Reels each = 6 planned Reels. A four-member shortlist remains four memberships and does not change creator slots or planned delivery totals.
- `requirementsRevision` advances when the normalized B03 requirement/deliverable/date contract changes. General edits increment `revision` but do not invalidate matching output when the requirements stay equivalent.

## Money and time rules

Money uses `{ currency, minorUnits }`; input is parsed from decimal strings without floating-point rounding. The controlled fixture keeps an INR 100,000 total (`10,000,000` minor units), an INR 10,000 per-creator cap (`1,000,000` minor units) and an INR 2,000 per-deliverable rate (`200,000` minor units) as three separate limits. Currency totals are grouped and overflowed currency totals are withheld. There is no implicit FX rate. Creator marketplace publication is currently INR-only because the retained application workflow reports proposed fees in INR.

Dates are date-only business facts in the campaign's IANA timezone. They are not parsed as UTC instants to decide calendar order. Current instants are converted to the selected campaign timezone to get today's date. Deadline must be on/before start; end must be on/after start; delivery dates must fall within start/end. Inclusive application-deadline-day behavior is retained by the marketplace workflow.

## Marketplace, B01, B03 and B06 integration

- **Creator marketplace:** the canonical Open campaign is exposed through `projectCreatorOpportunity`. Creator display uses this allowlisted value rather than private planning fields. Drafts, expired campaigns and invalid revision-managed records are not returned.
- **B01:** `summarizeCampaigns` provides Brand-scoped status counts, published opportunity count, application count and distinct applicants, campaign shortlist membership/creator counts, general saved creators, planned deliverables and currency-grouped budget ceilings. B01's existing dashboard keeps ownership of its activity and campaign health calculations.
- **B03:** `campaignStartingBrief` adapts canonical requirements to the existing brief contract. Existing B03 matching, evidence validation, ranking and current-data access remain authoritative.
- **B06:** Campaign-specific Creator shortlist membership remains in `CreatorShortlist`; valid owned active campaign references are reused. B07 creates no second membership store. General saves remain distinct, and shortlist membership does not imply application, invitation, selection, booking or completed delivery.

## Privacy, ownership and dependency checks

Campaign mutations validate the stable demo owner against both the requesting Brand and the canonical record. Summary calculations filter to that owner and discard ambiguous duplicate records. Creator projection constructs a new object from an allowlist; tested absent fields include `ownerBrandId`, `totalBudget`, `maximumPerCreator`, `perDeliverableRate` and legacy `budget`. Internal Brand requirements and Creator-facing copy remain separate from owner-only commercial limits.

No C08 plan, C09 experiment, C17 recommendation, C18 diagnostic, raw analytics, access token or unrelated Brand campaign is consumed or exposed. Existing C14 sharing restrictions remain upstream for creator analytics in B02–B06. UI hiding is not treated as production authorization. Local browser persistence is user-editable and does not provide transactions, multi-user concurrency or tenant isolation.

## Complexity and measured benchmark

For `C` campaigns, `A` applications, `S` shortlist memberships and `D` deliverable rows, owner filtering and summary construction are expected `O(C + A + S + D)` time and `O(C + A + S)` auxiliary space. Campaign lookup uses indexed maps/sets for application and shortlist validation. A single campaign projection is `O(D + R)` where `R` is the normalized requirement size. Sorting currency groups or normalized requirement arrays adds `O(M log M)` for `M` values. The Campaigns screen memoizes owner-scoped campaigns, filtered cards, summaries and currency totals, and indexes applications by campaign for analytics rendering. The editor derives only its current form requirement rows.

`node scripts/benchmark-campaign-management.mjs` (local Node, single run; illustrative, not an SLA):

| Rows | Summary time | Listing projection time | Visible listings | Applications | Planned deliveries |
|---:|---:|---:|---:|---:|---:|
| 100 | 3.15 ms | 1.61 ms | 100 | 100 | 400 |
| 1,000 | 6.18 ms | 6.42 ms | 1,000 | 1,000 | 4,000 |
| 10,000 | 54.58 ms | 63.91 ms | 10,000 | 10,000 | 40,000 |

## Production persistence recommendation

Reuse the canonical campaign table/model. Recommended fields include immutable `brand_id`, campaign ID, status, current revision, requirements revision, timestamps, and a schema-validated canonical requirement/deliverable payload (or normalized child rows where query needs justify it). Keep monetary amounts as integer minor units with explicit ISO currency. If child tables are used, enforce a composite `(brand_id, campaign_id)` foreign key for requirements/deliverables and `(brand_id, campaign_id)` for applications/shortlists. Use a unique owner-scoped campaign key and a revision compare-and-swap on edits. Index `(brand_id, status, updated_at DESC)`, `(brand_id, deadline)`, and child lookup keys.

Apply campaign changes, status transitions and outbox/audit writes in one database transaction. Reject stale revisions rather than last-write-wins. Never cascade-delete application or collaboration history when a campaign closes. Enforce authenticated tenant ownership and current permissions in server-side code and row-level security. Keep creator analytics in existing canonical observation/disclosure sources.

References: [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [date/time types](https://www.postgresql.org/docs/current/datatype-datetime.html), [transaction commands](https://www.postgresql.org/docs/current/sql-begin.html).

## B08 integration contract

B08 may consume the B07 canonical campaign through a read-only, owner-scoped contract containing: campaign ID and immutable Brand ID; current revision and `requirementsRevision`; lifecycle status; objective; normalized eligible-creator requirements; target audience and windows; planned creator slots; currency-coded total budget and optional creator/deliverable caps; format quantities and due dates; application/start/end dates and IANA timezone; current B06 campaign shortlist references; and existing application/dependency counts with availability states.

B08 must validate the owner and revision it read, preserve integer minor units and currency boundaries, distinguish unavailable from zero, and treat ceilings and planning estimates as non-spend facts. It must not edit B07 canonical budgets/requirements, publish or cancel a campaign, select a creator, create applications or convert estimates to commitments without explicit Brand action in the owning workflow. It must not apply implicit FX or infer unknown provider evidence. B08 itself is not implemented by this increment.

## Files and evidence

See [verification and limitations](VERIFICATION.md) for the focused/full test results, TypeScript status, browser attempt, numerical fixtures, benchmark, environment constraints and review status. No screenshots were generated. The workspace has no usable Git repository metadata; this document does not claim an authoritative source diff.

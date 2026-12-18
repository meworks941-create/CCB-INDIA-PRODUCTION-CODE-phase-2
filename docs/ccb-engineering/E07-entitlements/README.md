# E07 · Subscription plans and code-based feature entitlements

E07 supplies a shared commercial access decision for the Creator and Brand development application. A Creator account owns its subscription. A Brand organization owns one subscription shared by currently eligible employees. The normal development configuration keeps all commercial features available. Controlled local builds exercise restrictions. The commercial release gate requires owner-approved allocations.

- [Canonical allocation and enforcement inventory](ALLOCATION-MATRIX.md)
- [Developer maintenance guide](MAINTENANCE.md)
- [Verification, timings and screenshots](verification/VERIFICATION.md)
- [Production handoff, DA01–DA10](PRODUCTION-HANDOFF.md)
- [Changed-file inventory](FILES.md)

## Capability record

| Capability | Implementation and observable behavior |
|---|---|
| A01 · Inventory | The matrix reconciles the C01–C18, B01–B11 and E01–E06 increments with the existing FUN inventory, lists component entry points and identifies infrastructure and reviewer-only operations. |
| A02 · Registry | 62 stable IDs map to workspace-specific surfaces. The registry distinguishes 45 commercial and 17 protected IDs. Display names are independent of IDs. |
| A03 · Creator configuration | 28 commercial rows explicitly define Free and Pro in `creatorFeatures`. |
| A04 · Brand configuration | 21 independent rows in `brandFeatures` cover the Brand workspace. Four commercial IDs apply on both sides. |
| A05 · Validation | Typed keys, Boolean allocations, duplicate surface detection, exact plan keys, prerequisite checks and release approval validation run before release. |
| A06 · Unapproved policy | Development and controlled allocations are identified as fixtures. The matrix records pending approval for each commercial tier. |
| A07 · Essential access | Safety, reporting, consent withdrawal, identity, account and subscription management, contracted work and required financial records remain subject to current resource authorization. |
| A08 · Plans | Four stable IDs combine Creator or Brand with Free or Pro. Prices, provider plan IDs and billing intervals remain unset. |
| A09 · Ownership | Local E01 eligibility resolves each actor and immutable owner. Changing organizations selects another subscription head. |
| A10 · State | Active access uses a half-open time interval. Pending, scheduled cancellation, expiry, suspension, revocation, Free and unknown have explicit outcomes. |
| A11 · Decisions | The engine exposes an effective plan, per-feature result, operation guard and workspace summary. The clock instant is supplied in the scope. |
| A12 · Composition | E01 identity, E02 relationship rules, E05 moderation, E04 eligible reviews, C14 publication and resource ownership remain authoritative. Missing eligible measurements retain their own availability state. |
| A13 · Operations | Fresh execution checks guard campaign and report commands, global actions, protected writes, worker dispatch and result delivery, and print. The matrix names route and nested consumers. |
| A14 · Derived outputs | Dashboard sections, action items, nested toolkit panels, command search, C14 profile metrics and B05 detail use commercial decisions. Independent baseline data and agreement evidence have separate access paths. |
| A15 · Navigation | Sidebar, internal navigation, query links, history restoration, direct public pages and underlying commands apply the same feature IDs. |
| A16 · Presentation | Restricted features show a reason and subscription entry. Management distinguishes Pro-only allocations, unavailable policy, data eligibility and permission denial. Restricted subtrees are omitted. |
| A17 · Transitions | A changed subscription refreshes projections, closes stale composers and preserves the canonical business records. Historical-copy treatment has an explicit undecided policy and controlled alternatives. |
| A18 · Existing obligations | An expired Creator can start previously agreed work and submit a version. An authorized Brand can review it. Subscription expiry preserves accepted terms and payment records. |
| A19 · Future limits | A typed reservation separates quantity, period, operation ID and limit revision from Boolean allocation. No quotas or counters are configured. |
| A20 · Freshness | Owner-specific storage changes, same-tab updates, focus, history, identity, permissions and time boundaries refresh readers. Commands resolve a fresh actor and owner before execution. |
| A21 · Profile preview | Hypothetical Free and Pro select the same narrow disclosure projection as the actual Brand reader. Only the owner can request the preview. Its actions remain disabled. |
| A22 · Management | Both workspace sidebars and the separately approved organization workspace expose Subscription. Current state, effective plan, end time and availability come from the local reader. |
| A23 · Events | Revision-checked transitions publish stable subscription, entitlement and invalidation identities. A due paid period closes at the boundary. An open fixture workspace records expiry once. |
| A24 · Provider boundary | A provider-independent subscription reader, revision transaction contract and verified evidence input prepare E08. Effective access requires normalized state. |
| A25 · Production and mobile | The engine is independent of React and browser persistence. The handoff specifies protected backend commands, versioned projections and invalidation. |
| A26 · Maintenance | The guide contains four allocation edits, review and release checks and instructions for onboarding a new feature. |

## Authorization and derived data

| Boundary | Allow condition | Result when access changes |
|---|---|---|
| Creator or employee | Current E01 permission for the canonical account or organization | Wrong session, owner or membership denies commands, even on Pro. |
| Commercial operation | A valid normalized state and an allowed Boolean allocation for its workspace | Denial happens before a guarded write or disclosure. Unknown state yields unavailable. |
| Public, actual Brand and preview profile | Applicable E02/E05 eligibility and current C14 publication, fields and data quality | The projection can remove measurements and evaluation detail. It cannot restore a revoked metric. |
| Reviews and messaging | Existing E02, E03, E04 and E05 participant, visibility and moderation rules | A paid plan supplies no additional relationship or review rights. |
| C15 report | Current Creator ownership, eligible evidence, report settings and current sharing policy | Report generation and PDF projection are separately checked. Export also needs the export feature. |
| B10/B11 | Existing party, exact agreement, current lifecycle and version rules | Required execution remains accessible after downgrade. Creating unrelated commercial work uses the normal commercial guard. |
| Historical output | Current entitlement by default. A retained-copy fixture also requires current authorized ownership | Canonical data stays intact. The commercial treatment of previously generated results awaits approval. |

## Engineering assessment

The application keeps one registry and one allocation per feature and workspace. Individual decisions are indexed and independent of subscriber count. Complete management summaries enumerate the registry. Calculation kernels remain reusable by multiple legitimate features. Mutation checks run at application service boundaries and React clears restricted content on invalidation. The production handoff specifies the corresponding authenticated server checks.

The remaining business decisions are Free/Pro allocations, pricing, intervals, trial or grace behavior, usage limits and historical output rights. This increment supplies no payment authority. The separate website's 189-test result is historical. E08 remains queued.

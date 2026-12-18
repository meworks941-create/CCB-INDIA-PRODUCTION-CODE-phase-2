# B06 Creator Shortlisting & Management

**Browser follow-up during B08.** 61 local Chromium checks passed, with captures at 1440 and 375 px. This run supersedes the earlier startup limitation recorded below. [Verification evidence](../B08-campaign-planning/VERIFICATION.md#browser-evidence)

**Status:** Implemented locally in the Brand demo; automated tests and TypeScript pass. B06 browser verification is blocked by the available Chromium environment. Independent review, formal acceptance and production integration remain pending.

## Scope and existing functionality

B06 completes the retained **Saved Creators / shortlist** workflow under existing **FUN-023**. It adds no FUN or BR identifier. It reuses B02 discovery (FUN-021), B03 matching (FUN-022/FUN-024), B04 comparison, B05 evaluation and B01's operational dashboard aggregate. It does not create applications, invitations, hiring or collaborations. The retained scope is shortlisting and organization; campaign-specific lists reference an existing active Brand campaign and do not alter that campaign's lifecycle.

Brand users open **Discover → Saved Creators**. Eligible creators can be saved from **Discover Creators**, **Recommended Creators**, creator profile previews and **Creator Evaluation**. In Saved Creators, the Brand can search, filter, sort, create a named list, optionally associate it with an existing active campaign, select creators, add or remove memberships in bulk, compare within B04's four-creator limit, open profiles, evaluate creators, revisit matching, and delete a named list after confirmation.

## Reused implementation

- `lib/discovery/projection.ts`, `lib/discovery/search.ts`, and `lib/creator-comparison/model.ts` supply current B02 identity, normalized search, and the directory assembled from current C14 publication data.
- `lib/brand-matching/*` and `components/ccb/brand-matching.tsx` supply the current brief, B03.1 eligibility groups, evidence coverage and explanations. Match output is recomputed from the current brief and is not saved in a shortlist.
- `lib/creator-comparison/selection.ts` and `components/ccb/creator-comparison.tsx` preserve B04 selection eligibility and its four-creator maximum.
- `lib/creator-evaluation/*` and `components/ccb/creator-evaluation.tsx` supply B05 multidimensional evaluation; B06 creates no aggregate creator score.
- `lib/portfolio-consumers.ts`, `lib/portfolio-projection.ts`, and `lib/portfolio-disclosure.ts` retain C14's deny-by-default, current publication and permission checks, inference protection, compatible measurement qualification and 60-day analytics retention.
- `lib/brand-dashboard.ts` remains the B01 aggregate owner. `brandDashboardShortlistIds` supplies it the distinct union of the general saved list and Brand-owned named lists; B01 then unions application-shortlisted identities and validates against known directory IDs.

## Domain and membership contracts

`lib/creator-shortlists/model.ts` owns typed `CreatorShortlist` and `ShortlistMap` contracts and pure operations. A collection stores only its stable local collection ID, Brand demo key, name, optional campaign ID and ordered creator-ID references. Creator metrics, profiles, match output, evaluation output and application state are not copied into shortlist storage.

The pre-existing `savedCreatorsByBrand` is the general Saved Creators collection. Named lists live separately in `shortlistsByBrand`; the two membership types remain distinct. A creator may belong to multiple collections. Within a collection, IDs are unique. General and named-list save commands are idempotent; an already-saved control is inert, and removal is a separate explicit action. Removal affects only the selected collection. Deleting a collection leaves creator records and all other memberships intact. Array insertion order is the local recency order; re-adding after removal appends the creator. No separate timestamp is currently stored.

Mutations validate the current Brand, list owner, current B02 directory membership, target campaign Brand and active status. Add-to-list validates the complete target batch before applying it. Each bulk add or remove is limited to **500 IDs**; invalid or oversized additions fail atomically, and the UI prevents oversized actions with a clear selection limit. Restore accepts only known Brand storage keys, validates collection shape and campaign ownership, deduplicates references, and drops malformed or foreign collection state. Current directory changes re-resolve saved references; inaccessible profile references are removed locally without exposing a reason.

The browser key uses the existing local demo-state record and Brand-name keys (`FinEdge India`, `UrbanLeaf Studio`). This demonstrates local workspace separation only. It is not an authenticated tenant identity or a security boundary.

## A01–A10 implementation matrix

| Algorithm | Implementation and behavior | Local evidence |
|---|---|---|
| A01 Current eligibility | `resolveMemberships` intersects unique valid stable creator IDs with the current B02/C14 eligible directory on read and after restore. Unpublished owners disappear; inaccessible references are removed without disclosing why. | F06–F10, F20–F22 |
| A02 Identity deduplication | One canonical creator ID per collection; repeated saves from B02, B03 and B05 are idempotent. A creator may remain in separate lists. | F01–F03, F27 |
| A03 Scoped membership | Brand-owned lists, optional same-Brand active campaign link, atomic add, scoped remove and collection-only delete. General saved IDs remain separate. | F03–F08, campaign lifecycle fixture |
| A04 Workflow boundary | Shortlist operations only mutate shortlist references. They do not create or advance applications, invitations, negotiations, agreements or C13 collaborations. | F29–F30 |
| A05 Search and filters | B02 normalization and current authorized projections power search/category/language/location. Active follower, shared-engagement and listed-rate bounds reject missing or invalid values; measured zero remains available. | F14–F16 |
| A06 Stable ordering | Most recently added, name, current authorized engagement/follower values and explicitly fictional listing values have deterministic name/ID tie breaks. Missing metric values sort after observed values and remain available when no metric filter is active. | F17–F19 |
| A07 Intelligence integrations | B02 discovery; B03 current brief and policy; B04 comparison; B05 separate evaluation; B01 distinct operational count. No downstream model is duplicated. | F23–F26, B01 dashboard fixture |
| A08 Refresh and invalidation | Current C14 projections are rebuilt for date/publication changes. Permission withdrawal removes measures from the projection; unpublication removes the creator reference. Expired analytics disappear while eligible membership remains. B03 output is derived from the current brief; shortlist records store no derived intelligence. | F20–F23 |
| A09 Summary | Counts membership rows separately from distinct creator IDs. Available empty input returns zero. An unavailable directory is represented explicitly as unavailable, not as zero. B01 consumes the distinct union plus application-shortlisted identities. | F11–F13, F31 |
| A10 Bulk operations | Add and remove are capped at 500 IDs per operation. Add is atomic, duplicate-safe and idempotent. Remove is collection-scoped and confirmed in the UI. Compare selected delegates to B04's four-creator maximum. No operation automatically invites or hires a creator. | F27–F30 |

## Privacy and data boundaries

B06 consumes `ComparisonProfile.row`, a current B02 projection built from current C14 disclosure. It does not read drafts, raw analytics evidence, tokens, private diagnostics, private improvement priorities, experiments or collaboration notes. C14's metric registry, inference checks, owner matching, selected disclosure, publication and retention rules remain upstream. Changes in published permission are reflected by the existing projection refresh; the durable list retains IDs only while the creator remains eligible. The controlled noninterference fixture changes an unselected measurement and private diagnostic value and observes identical shortlist output.

General saved creator references and named shortlist memberships do not modify application state. B01 deliberately combines those memberships with application records only for its documented distinct `Shortlisted creators` operational metric. The B06 list and application status remain separate records and lifecycles.

**Production security is deferred.** Browser localStorage is user-editable and is not authorization evidence. Production requires an authenticated immutable Brand tenant ID, server-side ownership checks, revisioned/transactional persistence and row-level security. This increment adds no database migration, external database, queue, search service, Redis, media storage or runtime AI call.

## Production data and indexed access proposal

Reuse the existing Brand, creator, campaign and general saved-creator records. If named collections are persisted, model one Brand-owned collection (`brand_id`, collection ID, name, nullable `campaign_id`, creation/update time) and one membership relation (`collection_id`, `creator_id`, `added_at`, optional position). Enforce a composite tenant/collection foreign key and `UNIQUE(collection_id, creator_id)`. Scope campaign references to the same tenant. Keep analytics in canonical observations with their existing expiry and disclosure rules; do not snapshot measurements into list rows. Keep matching and evaluation results transient and keyed to current input revisions.

Useful indexes are `(brand_id, updated_at DESC)` on collections, `(collection_id, added_at DESC, creator_id)` on memberships, and `(brand_id, creator_id)` for reverse membership and owner checks. Retain durable collection membership according to business policy rather than the analytics 60-day policy. Avoid a second physical general-saved table if the existing saved-creator relation can safely represent the default collection.

## Complexity and rendering

Let `S` be references scanned, `K` IDs in a bulk request, `T` unique eligible creators displayed, `F` active searchable/filter fields and `C` campaigns. Current code uses `Map` and `Set` lookups:

- Restore/sanitization: `O(C + S)` time and `O(S + C)` auxiliary space.
- Resolve eligibility: expected `O(S)` time and `O(S)` output.
- Add/remove membership: expected `O(S + K)` time and `O(S + K)` output space; `K` is capped at 500 per bulk action.
- Search/filter/order: `O(S·F + T log T)` time, `O(T)` output space.
- Membership summary and B01 distinct union: `O(S)` expected time and `O(S)` space.

The B02/C14 directory is memoized independently of shortlist changes. Membership projections are memoized over membership and current-directory inputs; selection reconciliation uses a stable memoized active-ID list. B03 is only prepared when a brief exists and depends on the current directory/brief/date; B05 delivery aggregation is only prepared on its consumer page. Membership changes do not rerun the upstream intelligence engines.

## Engineering review

The design follows the existing repository's TypeScript contracts and pure domain functions rather than adding classes or a framework where there is no lifecycle or dependency-injection benefit. Model validation, B01 aggregation, React presentation and browser persistence are separated. No universal creator score, new statistical estimator, causal claim or unsupported audience metric was introduced. Search and filtering reuse B02; selection and intelligence reuse B03–B05 definitions. The controlled tests cover ownership, invalidation, evidence visibility and larger synthetic loads. Numerical calibration and production concurrency are not assessable from local demo data.

See [verification results](VERIFICATION.md) for fixture outcomes, measured benchmark timings and the Chromium limitation.

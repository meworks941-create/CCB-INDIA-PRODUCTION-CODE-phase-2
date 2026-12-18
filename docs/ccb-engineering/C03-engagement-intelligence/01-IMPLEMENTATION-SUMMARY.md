# C03 / CR04 Advanced Creator Engagement Intelligence: implementation

Status: implemented and locally verified. Not accepted; external review is pending.

## Original implementation reviewed
The Engagement tab in `intelligence-workspace.tsx` hardcoded eight metric cards: likes 68, comments 1, shares 2, saves 1, reposts 1 and replies 0. It also showed "Interactions / reach" 15.34% (75 ÷ 489) and "Interactions / followers" 4.18% (75 ÷ 1,794). Below the cards were an interaction-type bar chart and shares/saves per reach, all calculated inline in JSX.

The tab had several gaps:
- no reporting window, scope, validation or period comparison;
- no media-level analysis;
- rates were applied to a follower count of unknown timing.

The audit rated it "Partially implemented; metric definitions vary by dataset" (02-CREATOR-FUNCTIONALITY-INVENTORY).

The local Wealthcrafter source (`lib/ccb-data.ts`) contains:
- **Account snapshot** (`verifiedMetrics`): reach 489, views 5,374, interactions 75 and profile visits 74. There is no window, collection time or paid scope.
- **Separate interaction-type list** (`verifiedInteractions`): its 73 actions do not reconcile with the 75 total, and its window is unknown.
- **Follower count:** 1,794.
- **Three content rows:** views, reach and a rounded supplied rate, with no counts or timestamps.

The reference figure of 66 accounts engaged is **not present** in the local source. It is therefore shown as not collected.

## Capabilities built
`lib/engagement/` is a framework-independent engine. `components/ccb/engagement-intelligence.tsx` replaces the old tab body.

| Layer | File | Responsibility |
|---|---|---|
| Contracts | `contracts.ts` | Account and media record types, metric definitions and aggregation semantics, rate definitions, bases, paid scopes, the presentation policy (`engagementConfig`), and timezone-day helpers. Reuses C01 date utilities and the C02 state vocabulary. |
| Statistics | `statistics.ts` | Rate, mean/median/weighted aggregation, robust summary, midrank percentile (binary search), concentration and change. Reuses C01 `quantile` and the C02 `proportions`/`topShare`/`hhi`/`inverseHhi` unchanged. |
| Validation | `normalization.ts` | Runtime validation of untrusted account and media records, duplicate and conflict handling, retention, fixed-age tolerance, and lifetime-snapshot deduplication. |
| Composition | `composition.ts` | Provider total, derived total or classified subtotal, with the remainder or discrepancy exposed. |
| Account windows | `account.ts` | Per-window and per-batch rates, per-1,000 intensities, and consecutive period comparison. |
| Media cohorts | `media.ts` | Per-item eligibility, publication cohorts, robust baseline, concentration, viral dependency, formats, cohort comparison and personal percentile. |
| Engine | `engine.ts` | Orchestration for one creator and the selected period, rate definition, basis and scope. |
| Insights | `insights.ts` | At most 6 deterministic, de-duplicated insights. |
| Adapter | `adapters.ts` | The undated Wealthcrafter sample, kept as two separate batches. |
| Scenarios | `scenarios.ts` | 11 deterministic synthetic scenarios, each on its own account. |

Delivered:
- account interaction intensity, engaged-account share, interactions per 100 views, and media rates by reach, views or follower count at observation;
- interaction totals and composition;
- per-1,000 action intensity;
- mean, median and exposure-weighted aggregation;
- robust baselines with small-sample tiers;
- consistency compared against the creator's own previous cohort;
- concentration and dependency on the top post;
- leave-one-out personal historical percentile with no future leakage;
- fixed-age (24 h and 7 d) and lifetime bases with age-compatibility labelling;
- format comparison;
- period-over-period comparison;
- explainable insights.

Deferred, as out of scope: Content Intelligence (topic and creative), anomaly detection, Posting Intelligence, real Meta ingestion and persistence.

## UI (Creator > Engagement Analytics)
The page is organized top to bottom:
1. **Engagement summary.** Source selector (measured or labelled demo), and a period selector that shares the Creator date range with Growth. A paid-scope selector appears only when several scopes exist. The rate-definition selector shows the formula and caveat for the chosen rate. Four tiles show total interactions, accounts reached, the selected account rate and engaged-account share, each with its change against the previous period where valid.
2. **Interaction composition**, with its basis label, per-1,000 intensities and any remainder.
3. **Typical engagement and consistency.** A basis selector (lifetime, first 24 h, first 7 d) shows snapshot counts. Four tiles show median, weighted rate, mean and spread. An accessible strip chart plots post rates against the median and IQR. An unequal-age warning and the previous-cohort comparison follow. Supplied Wealthcrafter content rows are listed as "not analyzed".
4. **Engagement concentration**: the top five contributing posts, effective post count, and the rate with and without the top post.
5. **Format comparison** table, with limited-sample flags.
6. **Insights**, as cards that expand to show definition, period and limitations.
7. **Data availability and provenance**: statistical details (full robust summary, personal percentile selector, per-post table with exclusion reasons), the account-window table, media and rejection counts, retention and privacy notes.

The account KPI strip is hidden on the Engagement view only, matching Growth and Audience.

## Preserved
- C01 and C02 engines, UIs and tests are unchanged.
- The seed data is unchanged.
- The Account, Content, Posting, Conversions and Benchmarks views are unchanged. Benchmarks still uses its own `verifiedEngagementByReach`.
- The public portfolio's creator-selected "Interactions / reach 15.34%" statistic is unchanged.
- `InteractionBars` remains exported from `charts.tsx` but is no longer used by this view.

## Files
Created:
- `lib/engagement/`: contracts, statistics, normalization, composition, account, media, engine, insights, adapters and scenarios (all `.ts`)
- `components/ccb/engagement-intelligence.tsx`
- `tests/engagement.test.mjs`
- `scripts/benchmark-engagement.mjs`
- the four documents in this folder

Modified:
- `components/ccb/intelligence-workspace.tsx`: the Engagement block is replaced by `<EngagementIntelligence>`, the KPI strip is hidden on this view, and unused imports and constants are removed.
- `app/globals.css`: an appended `eng-*` block that reuses the C02 `aud-*` layout primitives.
- `package.json`: `test:engagement` and `bench:engagement` added.
- `docs/ccb-engineering/MASTER-PROGRESS.md`

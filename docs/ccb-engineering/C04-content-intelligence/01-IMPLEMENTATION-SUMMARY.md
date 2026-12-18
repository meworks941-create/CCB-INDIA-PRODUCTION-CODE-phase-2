# C04 / CR05 Advanced Creator Content Intelligence: implementation

Status: implemented and locally verified. Not accepted; external review is pending.

## Original functionality reviewed
The Content tab in `intelligence-workspace.tsx` showed:
- four hardcoded cards: average Reel views 1,353.3, median 168.5, highest 39,746, and duration/watch time "Unavailable";
- a three-row table of `verifiedContentPerformance` (views, reach and a rounded supplied rate);
- a format panel from `simulatedFormatPerformance`;
- a post-lifecycle chart from `simulatedContentLifecycles`, illustrative curves scaled from the lifetime totals.

There was no validation, cohort, benchmark, attention, duration, topic or longevity logic.

The local source has three content rows. They have no publication or collection timestamps, no interaction counts, durations, watch time or skip rate. `initialContent` provides calendar dates (2025-01) and captions for the same posts. The reference figures (45/44 items, 36 Reels, 16.749 s watch time, 45.7% skip rate, 81.6% view share) are **not present** as records.

The old cards labelled the 1,353.3 / 168.5 summary "Verified sample · 44 Reels", while the reference notes give 44 analyzed items of which 36 were Reels. Neither can be confirmed locally. The new view shows these figures as a previously reported summary that cannot be recomputed.

## Capabilities built (`lib/content-intelligence/`)
| Layer | File | Responsibility |
|---|---|---|
| Contracts | `contracts.ts` | Content metadata and observation records, eight explicit objectives with direction and definition, duration bands, and presentation policy (`contentConfig`). Re-exports C03 formats, scopes, bases and date helpers. |
| Statistics | `statistics.ts` | Uplift, watch-time ratio, average ranks, Pearson, Spearman, Pareto, interval velocity and distribution. Reuses C01 `quantile` (through C03), C03 `robust`/`midrankPercentile`/`rate`, and C02 `proportions`/`topShare`/`hhi`/`inverseHhi`/`shannonEntropy`/`shannonDiversity`. |
| Validation | `normalization.ts` | Runtime validation, unit conversion, duplicate and conflict handling, retention, fixed-age tolerance and permalink allowlist. Reuses the C03 timestamp parser. |
| Performance | `performance.ts` | Per-item objective values for a basis and scope, cohorts, personal benchmarks, deterministic ranking and age compatibility. Engagement, save and share intensity come from C03 `mediaItems`. |
| Attention | `attention.ts` | Reel attention medians and coverage, leave-one-out contrasts, Spearman duration associations, and the Pareto frontier. |
| Patterns | `patterns.ts` | Duration bands, formats (extends C03 `cohort().formats`), topics, overlapping tags and caption hashtags, bounded success patterns, and the portfolio. |
| Longevity | `longevity.ts` | Interval velocities from actual cumulative snapshots. |
| Engine | `engine.ts` | `prepareContent` validates once per source; `analyzeContent` runs per period, basis and scope. |
| Insights | `insights.ts` | At most 6 deterministic, de-duplicated recommendations. |
| Adapter | `adapters.ts` | The undated Wealthcrafter rows and reported summary, shown and never analyzed. |
| Scenarios | `scenarios.ts` | 13 deterministic simulated scenarios, each with its own account. |

Deferred, as out of scope: CR06 Publishing, CR07 Audience Quality, CR08 Forecasting, CR11 Experiment Laboratory (patterns are only proposed for it), CR12 Anomaly Detection, CR28 Sponsored Content, caption generation, competitor monitoring, hashtag research and media processing.

## UI (Creator > Content Analytics)
The page is organized top to bottom:
1. **Overview.** Source and period selectors (the period is shared with the other tabs), and a paid-scope selector when several scopes exist. Objective selector in five groups (discovery, attention, engagement, amplification, save efficiency), with a definition, direction and absolute-versus-efficiency label. Basis selector (lifetime, first 24 h, first 7 d) with snapshot counts. Four tiles. For the measured source, supplied rows and the reported summary.
2. **Content library.** Format and topic filters; sorting by objective (direction-aware), by views or newest first; 12 rows with "show all"; ranks shown only for eligible posts. Ineligible posts are listed with their reason. A Compare button per row.
3. **Personal comparison** against earlier same-format posts (baseline median, difference, relative uplift and percentile), and a Pareto frontier with two objective selectors.
4. **Reel attention**: medians, coverage and contrasting outcomes.
5. **Duration and format**: band table, Spearman associations under disclosure, and the format table.
6. **Topics and patterns**: topic table, tags and hashtags under disclosure with an overlap note, and the bounded pattern table.
7. **Portfolio and longevity**: share of posts versus share of views, HHI, effective and Shannon diversity, longevity tiles, per-post velocities under disclosure, and interval-based period activity.
8. **Recommended actions.**
9. **Technical details and data quality.**

Simulated permalinks are never linked. Only measured, validated instagram.com permalinks would be rendered as links, with `rel="noopener noreferrer"`.

## Preserved
- C01–C03 engines, UIs and tests are unchanged.
- The seed data is unchanged.
- The Account, Posting, Conversions and Benchmarks views are unchanged.
- `PostLifecycleChart`, `simulatedContentLifecycles` and `simulatedFormatPerformance` remain exported and are no longer used by the Content view. `creator-business-workspace.tsx` still uses `PostLifecycleChart`.

## Files
Created:
- `lib/content-intelligence/`: contracts, statistics, normalization, performance, attention, patterns, longevity, engine, insights, adapters and scenarios (all `.ts`)
- `components/ccb/content-intelligence.tsx`
- `tests/content.test.mjs`
- `scripts/benchmark-content.mjs`
- the four documents in this folder

Modified:
- `components/ccb/intelligence-workspace.tsx`: the Content block is replaced, the KPI strip is hidden on Content, and unused imports, state and the `number` helper are removed.
- `app/globals.css`: an appended `cnt-*` block.
- `package.json`: `test:content` and `bench:content` added.
- `docs/ccb-engineering/MASTER-PROGRESS.md`

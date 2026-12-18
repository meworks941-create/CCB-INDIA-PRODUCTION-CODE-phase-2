# Algorithms, metric contracts and denominator semantics

## Record contracts (definition `cr04-engagement-v1`)
**Account observation** fields:
- account, scope `account`, metric and provider `metricId`;
- value, which is either a nonnegative integer or null with an explicit availability;
- window `[periodStart, periodEnd)` in local dates, or an undated `batch` (records in one batch come from one provider response);
- zone, collection timestamp with an offset, provider, API version, provenance, and paid scope (`organic`, `organic-and-paid` or `unknown`).

Metric semantics:

| Kind | Metrics |
|---|---|
| Period unique | reach, accounts engaged |
| Period total | views, total interactions, likes, comments, shares, saves, replies, reposts, profile visits |
| Snapshot | followers |

Unique metrics are never summed across windows or posts.

**Media observation** fields:
- account, media ID, format (reel, image, carousel, video or story), publication and collection timestamps;
- observation type: `lifetime` (cumulative to collection) or `fixed-age` (nominal `ageHours`);
- paid scope, provider and provenance;
- per-metric value: an integer, null (not collected), `unsupported` or `withheld`;
- follower count with `followersBasis` of `at-observation` or `current-snapshot`.

The profile declares `componentSemantics`. A value of `exhaustive` means the six components are documented as complete and mutually exclusive, and only then may they form a derived total.

States: `available`, `insufficient data`, `provider withheld`, `not collected`, `unsupported`, `invalid data`, `incompatible comparison`. A genuine 0 is a number. Missing values are never replaced with zero.

## Validation
Rejected with a reason:
- non-objects, an unknown version or scope, a cross-account record, measured/simulated mixing, a timezone that differs from the profile, an unknown metric;
- non-integer, negative or non-finite counts;
- an available record without a value, or an unavailable record with one;
- invalid or offset-less timestamps, collection before publication, or collection after the analysis cutoff;
- windows with end ≤ start, a snapshot spanning days, or records outside the 60-day retention window or after the analysis date;
- undated records without a batch;
- a fixed-age snapshot collected more than max(1 h, 5% of age) from its nominal age;
- a follower count without a basis.

Identical duplicates are collapsed. Conflicting duplicates are removed entirely and counted, never averaged. A media item whose format, publication time or scope differs across snapshots is dropped. Repeated lifetime snapshots of one item are cumulative, so only the latest is used. The others are counted as superseded and never added.

## Rate definitions (all ×100; zero, missing or negative denominators return unavailable; never clamped)
| Definition | Formula | Note |
|---|---|---|
| Account interaction intensity | interactions ÷ accounts reached | Can exceed 100% |
| Engaged-account share | accounts engaged ÷ accounts reached | Same window, batch and scope. A value above 100% is shown and flagged as conflicting with the subset definition. |
| Interactions per 100 views | interactions ÷ views | Views include repeats |
| Media intensity | media interactions ÷ media reach | Summed reach is labelled "reach exposures, not unique accounts" |
| Follower-based | media interactions ÷ followers at observation | Current-snapshot follower counts are excluded. Not computed for account periods. |

Per-1,000 intensity = 1,000 × action ÷ reached accounts, or interactions ÷ views, from the same window. These are action intensities, not probabilities.

Account rates combine only metrics from one dated window, or one provider batch, with the same paid scope. The Wealthcrafter interaction-type list is a separate batch, so no reach-based component rate is computed from it.

## Interaction totals and composition
The interaction total is chosen in this order:
1. Provider `total_interactions`.
2. A derived total, only for exhaustive semantics with every supported component observed.
3. Otherwise unavailable, with a separately exposed classified subtotal.

Composition shares = component ÷ base. When a provider total is used, the remainder (total − Σ components) is exposed as `unclassified` (partial semantics, positive) or `discrepancy`. Counts are never redistributed.

## Aggregation and baseline
For eligible items with I_i ≥ 0 and D_i > 0, r_i = 100·I_i/D_i. The engine reports:
- mean(r_i);
- median(r_i);
- exposure-weighted 100·ΣI/ΣD, over the same eligible items.

The robust summary gives n, mean, median, raw MAD = median|r − median|, Q1, Q3, IQR, min and max, plus P10 and P90 when n ≥ 10. Quantiles use linear interpolation at rank (n − 1)p (Hyndman–Fan type 7, via C01 `quantile`).

Presentation tiers are product safeguards, not significance thresholds:

| Eligible posts | Tier |
|---|---|
| 1–4 | Descriptive observations |
| 5–9 | Provisional baseline |
| 10 or more | Descriptive distribution |

## Cohorts and periods
A cohort is the content published in `[end − P, end)` in the reporting zone, on one basis and one paid scope.

Bases:
- **Lifetime:** the latest cumulative snapshot. Ages are labelled compatible only within 24 h. Otherwise a warning states that dividing by age does not correct accumulation.
- **24 h or 7 d fixed-age:** actual snapshots only, never interpolated.

Selecting posts published in a period does not make their lifetime interactions belong to that period. The UI labels the account period and the content cohort separately.

Period comparison uses the exact provider window `[end − P, end)` against the consecutive window `[end − 2P, end − P)`, and requires the same scope and metric definitions. A 60-day comparison is unsupported under the 60-day retention window.

Reported changes:
- absolute change, in percentage points for rates;
- relative change, 100·(current − previous)/|previous|, undefined for a zero baseline.

Cohort comparison needs at least 5 eligible posts in each period. It reports median, MAD and IQR changes, the share of current posts above the previous median, and the changes in median saves and shares per 1,000 reached.

## Concentration, dependency and percentile
- p_i = I_i/ΣI, giving top-1, top-3 and top-5 shares, HHI = Σp² and effective posts = 1/HHI. Concentration is unavailable when ΣI = 0.
- Dependency reports the top post's share, the median count and median rate, and the weighted rate with and without the top post. The second rate needs at least 3 remaining posts.
- Personal percentile = 100·(below + ½·equal)/n, found by binary search on a sorted baseline in O(log n). The baseline excludes the item itself and includes only eligible same-scope posts published earlier and collected no later than the item, so later observations cannot leak in. At least 5 baseline posts are required, and the result is labelled personal historical, not industry.

## Insight rules (deterministic; ranked by priority and then ID; at most 6)
| Insight | Trigger |
|---|---|
| Concentration | ≥ 3 posts and top share ≥ 50% |
| Typical versus mean | Suppressed when concentration fires; requires ≥ 5 posts and \|mean − median\| > MAD |
| Rate up while reach down, or interactions up while rate down | Account period comparison |
| Generic period rate change | Account period comparison, when neither case above applies |
| Save/share intensity | Relative change ≥ 20% against the previous cohort |
| Consistency | MAD and IQR move in the same direction, previous MAD > 0, relative MAD change ≥ 20% |
| Format | ≥ 2 formats with ≥ 4 eligible posts each; limited samples are flagged |
| Typical baseline | Only when nothing else applies |
| Data limitations (one merged card) | Any limitation present |
| Interactions above reach | Account intensity above 100% |

Insights never claim significance, causation, authenticity, fraud, virality or purchase intent.

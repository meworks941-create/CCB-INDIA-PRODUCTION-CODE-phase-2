# Algorithms, metric contracts and missing-data handling

## Dataset contract (`AudienceDataset`, definition `cr03-audience-v1`)
Each dataset describes one aggregate distribution. It is not a daily time series, so it does not use the C01 `Observation` contract.

| Field | Meaning |
|---|---|
| `account`, `provenance` | Must match the profile. A mismatch rejects the dataset before any calculation. Simulated data never mixes with measured or derived data. |
| `population` | `followers` is a snapshot. `reached` and `engaged` are counted over a reporting window. |
| `breakdown` | One dimension (`country`, `city`, `age`, `gender`) or an explicitly supplied joint pair. |
| `unit`, `percentBase` | `count`, or `percentage` with a required base: `population` (share of the whole population) or `reported-categories`. |
| `populationTotal` | An independently known total of the same population, window and collection. Null when unknown. Never borrowed from another metric. |
| `reportedTotal` | Provider-declared category sum, used only as a consistency check. |
| `timeframe`, `periodStart`, `periodEnd`, `collectedAt`, `zone` | Kept exactly as supplied. `unspecified` and null are allowed and are never filled in. The collection day is the calendar date in the timestamp's own offset. |
| `provider`, `metric`, `apiVersion` | For example `follower_demographics`, `reached_audience_demographics` or `engaged_audience_demographics`. |
| `availability` | `available`, `provider-withheld`, `not-collected` or `unsupported`. Unavailable datasets must carry no categories. |
| `completeness`, `truncationLimit`, `suppressed`, category `status: 'withheld'` | `exhaustive` means omitted categories are true zeros. `top-n` and `unknown` mean they are not zeros. |

Meta API semantics: demographic metrics are `lifetime` breakdowns selected by `timeframe`, such as `this_week` or `this_month`, and they do not support `since` or `until`. Engaged-audience demographics are not returned below 100 engagements, and follower demographics are not returned below 100 followers. The engine therefore does not build arbitrary 7, 14, 30 or 60-day windows and never sums overlapping observations.

Result states: `available`, `insufficient data`, `provider withheld`, `not collected`, `unsupported`, `invalid data`, `incompatible comparison`.

## Normalization rules
- Values must be finite and nonnegative. Counts must be safe integers. Percentages must be at most 100.
- Exhaustive percentages must sum to 100 within ±0.05 points per category. Non-exhaustive percentages must not exceed that bound. Counts must match `reportedTotal` within max(1, 0.5%) and must not exceed `populationTotal` by more than that tolerance.
- Category identity is stable and specific to each dimension:
  - Country: an ISO alpha-2 code from a code, an English name (via `Intl.DisplayNames`) or an explicit alias such as UAE, USA or UK.
  - Age: provider bands.
  - Gender: male, female or unknown. Any other provider label is kept unchanged.
  - City: the full provider label, so two different cities with the same name stay separate.
  - Unrecognized labels are kept unchanged and flagged. Raw labels are retained.
- Duplicates with the same value are counted and removed. Conflicting duplicates make the dataset `invalid data`.
- `U` and `Unknown` become a separate Unspecified category, and `Other` stays Other. Neither is redistributed or treated as a demographic group in concentration or diversity.
- Several datasets for one population and breakdown are ordered by their last described day. If any of them is undated, or two describe the same day, the set is `invalid data`. Detailed records outside the rolling 60-day retention window, or dated after the analysis date, are rejected.

## Distribution measures (O(n), top-k O(n log n))
For category counts x_i:
- N = Σx_i and p_i = x_i / N. The result is unavailable when N = 0.
- Basis is `complete` only for an exhaustive, unsuppressed breakdown with no withheld categories. Otherwise it is `partial`.
- `reportedShare` is the share of reported categories. `populationShare` = x_i / T only when T is a compatible known total, or when the basis is complete. For percentage data with a population base, it is the provider value divided by 100. Provider percentages are never multiplied by an unrelated total.
- Coverage = R / T and residual = T − R, when T is known. The residual is shown as "Unreported audience". It is never treated as a demographic group.
- Concentration and diversity use known categories only:
  - Top-k C_k = sum of the k largest shares.
  - HHI = Σp_i², also shown on the conventional ×10,000 scale in technical details. No antitrust thresholds are applied.
  - Inverse HHI = 1 / HHI.
  - Shannon entropy H = −Σ p ln p in nats, with 0·ln 0 = 0.
  - Shannon diversity D = exp(H).
  - Normalized entropy H / ln K only for a complete, recognized breakdown with a fixed universe: 7 age bands or 2 known genders. It is undefined for K < 2.
- `topPopulation` is an exact full-population top-k share. It is given only when every larger category is known: complete data, or provider top-n truncation with k ≤ the number of returned categories.

## Comparison measures
Compatibility checks require the same account, compatible provenance, the same breakdown, the same unit and denominator, and the expected population relationship.

Timing for population comparisons:
- Two periods must share dated windows, or share a timeframe and collection day.
- A follower snapshot must be collected within the period window, or on the same day as the period's collection.
- An unknown time relationship makes the comparison `incompatible comparison`.

Timing for history comparisons:
- Snapshots of the same metric must be on different collection days.
- Periods must have the same timeframe and length, and windows must not overlap. Overlapping rolling windows are refused.

Category alignment:
- When both sides are complete, the union of categories is aligned and absent categories are true zeros. Jensen–Shannon and total variation are computed.
- When both sides have full-population shares but are partial, the result is a limited comparison. A category reported on only one side is "not reported", not zero, and overall distances are unavailable.
- Otherwise the result is incompatible. Segments are never silently dropped to make the two sides align.

Measures:
- M = (P + Q) / 2. JSD = ½KL(P‖M) + ½KL(Q‖M), using log₂. The distance is √JSD, in [0, 1]. Divergence and distance are reported separately.
- TV = ½Σ|P_i − Q_i|. Similarity = 1 − TV, labeled "demographic distribution similarity", not overlap.
- The primary creator-facing measure is D_i = 100(Q_i − P_i) percentage points. Ratio R_i = Q_i / P_i is shown only when P_i ≥ 2% and, for counts, the baseline count is at least 20. Otherwise its status is `zero baseline` or `small baseline` and no infinite or unstable ratio is shown.
- History also reports changes in top-1 share, HHI and Shannon diversity.

## Insight rules (deterministic; sorted by priority, then ID; at most 6)
- **Representation opportunity.** The largest eligible positive difference of at least 5 pp, per comparison and dimension, with the top 2 kept. The segment must be at least 2% of the comparison population and, for counts, at least 10. The 13–17 age band and gender are excluded as targeting recommendations.
- **Target-market summary.** Appears for creator-selected countries.
- **Composition change.** A segment changed by at least 5 pp between comparable datasets.
- **Geographic concentration or spread.** Concentration means the leading share is at least 60%. Spread means the leading share is below 40% and Shannon effective countries are at least 4. Both are descriptive and are never quality labels.
- **Limited gender interpretation.** Unspecified gender is at least 50%.
- **Data limitations.** Covers incompatible comparisons, unavailable or withheld breakdowns, rejected datasets and invalid breakdowns.

All thresholds are in `audienceConfig`. They are presentation safeguards and do not classify an audience as reliable or unreliable. Insights never claim fake followers, fraud, causation, guaranteed growth, conversion probability or brand suitability.

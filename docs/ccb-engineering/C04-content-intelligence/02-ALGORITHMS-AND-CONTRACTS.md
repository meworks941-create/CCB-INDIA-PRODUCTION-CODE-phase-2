# Algorithms, metric contracts and assumptions

## Records (definition `cr05-content-v1`)
**Content metadata** fields:
- account, media ID, title, format (reel, image, carousel, video or story), provider product type preserved as supplied;
- publication time (offset required), caption;
- duration in seconds with source (`provider` or `creator`);
- permalink, which must be https on instagram.com and is never fetched;
- creator-defined primary category and up to 20 tags;
- provenance and collection time.

**Content observation** fields:
- account, media ID, and type: `lifetime` (cumulative to collection), `fixed-age` (cumulative to `ageHours`, within max(1 h, 5%) of the actual age) or `interval` (totals within `[intervalStart, intervalEnd)`);
- collection time, paid scope, provider, API version and provenance;
- count metrics (views, reach, total interactions, likes, comments, shares, saves, replies, reposts), each a nonnegative integer, null, `unsupported` or `withheld`;
- attention metrics (average watch time, total watch time, skip rate);
- explicit units: watch time in `seconds` or `milliseconds`, skip rate as `percent` (0–100) or `fraction` (0–1).

Watch time is converted to seconds and skip rate to percent only from the stated unit. An unknown unit, an out-of-range value, or a numeric attention metric on a non-video format is rejected. Missing values stay missing; they are never zero.

## Validation
Rejected with a reason:
- cross-account records, mixed measured and simulated records, an unknown version or scope;
- invalid timestamps, publication after the analysis date, collection before publication or after the cutoff, collection outside the 60-day retention window;
- non-integer or negative counts, non-finite attention values, unknown metrics;
- an observation without metadata;
- a fixed-age snapshot at the wrong age;
- a non-instagram permalink.

An invalid duration (≤ 0, non-numeric, over 3 hours, or without a source) is ignored, with the reason "invalid duration" on duration-dependent metrics.

Identical duplicates are collapsed. Conflicting metadata removes the item and its observations, and conflicting observations are removed. Repeated lifetime snapshots are cumulative: the latest is used for performance and consecutive pairs for longevity, and they are never added.

## Objectives and benchmarks
| Objective | Direction | Definition |
|---|---|---|
| Reach | max | Unique accounts reached (absolute) |
| Views | max | Plays or displays, including repeats (absolute) |
| Average watch time | max | Provider-supplied average, in seconds |
| Watch-time ratio | max | 100 × average watch time ÷ duration; above 100% is valid and not clamped |
| Skip rate | min | Provider definition, in percent |
| Interactions per reach | max | C03 `mediaItems` rate |
| Shares per 1,000 reached | max | C03 `shares1000` |
| Saves per 1,000 reached | max | C03 `saves1000` |

Average watch time is never derived from total watch time ÷ views. Skip rate is never derived from other metrics. No retention curve is reconstructed.

**Cohort.** Content published in `[end − P, end)` in the reporting zone, with an observation on the selected basis and paid scope. Lifetime cohorts are age-compatible only within 24 hours; otherwise the UI states that the ranking is not age-matched.

**Personal benchmark.** Same format, eligible for the objective, published earlier and collected no later than the item, and the item itself excluded. It reports n, mean, median, Q1, Q3, IQR, raw MAD (type-7 quantiles from C01), midrank percentile (C03), difference = x − m, and relative uplift = 100(x − m)/m. Relative uplift is reported only for n ≥ 5 and m > 0. Improvement is direction-adjusted, so a lower skip rate counts as an improvement.

| Eligible baseline posts | Tier |
|---|---|
| Fewer than 5 | Descriptive |
| 5–9 | Limited baseline |
| 10 or more | Broader baseline |

These tiers are product safeguards, not significance thresholds.

**Ranking.** Direction-aware objective value, then newest first, then media ID. Ineligible posts follow, unranked.

## Attention, duration and multi-objective analysis
- **Contrasts** (Reels only, leave-one-out): the item is at or above the other Reels' Q3 and ≥ 1.25 × their median on one objective, and at or below their Q1 and ≤ 0.8 × their median on another. The pairs are views/ratio, ratio/views, shares/reach and ratio/engagement. Contrasts require at least 5 Reels with each metric. Cost is O(n² log n), bounded by the cohort.
- **Pareto frontier:** A dominates B when it is at least as good on every directed objective and strictly better on one. Equal vectors do not dominate each other. Items missing an objective are excluded with their reason. Cost is O(n²k), capped at 500 items.
- **Duration bands** (upper bound inclusive): ≤ 15 s, 15–30 s, 30–60 s, > 60 s. Per band: count, median views, ratio, skip rate, shares and saves, and ratio MAD. A band difference is reported only when at least two bands each have ≥ 5 Reels and the gap exceeds the larger within-band MAD.
- **Spearman correlation:** average ranks for ties, then Pearson on the ranks; null for constant input or n < 2. It is interpretable only at ≥ 10 pairs. The duration–watch-time ratio pair is flagged as mathematically coupled. No significance is calculated.

## Topics, patterns and portfolio
- **Topics** are mutually exclusive primary categories. Unclassified content is its own group and is never assigned a topic. Each topic is compared with the median of posts outside it.
- **Tags and caption hashtags** are multi-label. Hashtags are extracted from captions, lowercased, and labelled as caption hashtags. Overlapping counts are never summed.
- **Success patterns** are bounded to format, topic, duration band, format × topic and topic × duration band, and at most 24 are reported.
  - Each pattern reports group and outside medians, difference, relative uplift, MAD, and the share of group posts above the overall cohort median.
  - A pattern is actionable only with ≥ 5 posts both in the group and outside it.
  - An insight additionally requires the improvement to exceed the group MAD and the relative uplift to be at least 20%. The number of candidate groups is disclosed.
- **Portfolio:** published share by topic and by format, with C02 HHI, 1/HHI, entropy and exp(H) over classified posts. The share of observed views is computed separately, and unclassified posts are reported separately.

## Longevity
Velocity = (later − earlier cumulative value) ÷ actual elapsed days between consecutive lifetime or fixed-age snapshots of one scope. A decrease is flagged as a possible provider correction and given no velocity; it is never clamped. The "after week 1" share is (latest − value at the last snapshot at or before 7 days) ÷ latest. Nothing is fitted or forecast. With one snapshot, longevity is unavailable.

## Insights (deterministic; ranked by priority and then ID; at most 6)
| Insight | Trigger |
|---|---|
| Views concentration | Top-1 share ≥ 50%, with at least 3 posts |
| Attention standout | Percentile ≥ 90, relative uplift ≥ 20%, limited or broader baseline |
| Pattern | Rule above |
| Discovery versus attention | Age-compatible cohort, Pareto frontier of at least 2, and each leader ≥ 20% below the other on its weaker objective |
| Contrast | Only when discovery versus attention does not apply |
| Duration bands, or duration insufficient | Rules above |
| Continued accumulation | ≥ 3 posts gaining ≥ 20% after week 1 |
| Front-loaded | Median post-week gain < 5% |
| Topic concentration | Top topic ≥ 60% of at least 5 classified posts |
| Data limitations | One merged card |

No insight claims causation, significance, guaranteed growth, purchase intent or fraud.

# Algorithms, timezone and activity contracts, recommendation eligibility

## Activity contract (definition `cr06-publishing-v1`)
Fields:
- account, metric ID (only `online_followers` is supported; anything else is "unsupported metric definition");
- aggregation:
  - `date-hour`: source-local date and hour;
  - `weekday-hour`: a provider weekday aggregate over `[periodStart, periodEnd)`;
  - `aggregate-hour`: one 24-hour profile over a window;
- source hour 0–23 and value, a nonnegative integer or null with availability `provider-withheld` or `not-collected`;
- **source zone**: IANA or null for unverified, never inferred;
- collection time, provider, API version, completeness and provenance.

Values are presence counts per hour. The same follower appears in many hours, so counts are never summed into followers.

Rejected with a reason:
- negative, non-integer or non-finite values;
- invalid hours, dates or zones (fixed offsets such as `+05:30` are refused);
- dates on or after the analysis date, or outside the 60-day retention window;
- aggregates without a window, or with one ending after the analysis date;
- cross-account records, mixed provenance, unsupported metrics.

Identical duplicates collapse. Conflicting duplicates are removed. Exactly one compatible definition set (aggregation, metric, zone, provider and window) is analyzed, preferring date-hour, and the others are reported, never merged.

## Timezone handling
- Offsets come from `Intl.DateTimeFormat` with `longOffset` at each instant, cached per zone and 15-minute instant. DST, half-hour and 45-minute offsets work: Asia/Kolkata gives +05:30 and Asia/Kathmandu +05:45.
- Each local time keeps its UTC instant, zone, date, weekday, hour, minute and offset.
- `zonedToUtc` returns every instant at which the wall clock reads the given time: none for a spring-forward gap, two for a fall-back overlap.
- Date-hour buckets are placed at their exact instant and re-expressed in the display zone. A nonexistent or ambiguous source hour is rejected rather than guessed. A non-integer offset difference keeps each bucket whole and starts it at a phase; for example, UTC buckets shown in IST start at :30. Counts are never split.
- Aggregates are converted only when the zone difference is constant at the start, middle and end of the window. Otherwise the source hours are shown unconverted.
- Unknown source zone: raw "src HH" hours, labelled unverified. No local activity evidence enters slots or plans.
- Slot grids align with the activity phase, so both dimensions use the same boundaries. Recommendations are 2-hour ranges, never minutes.

## Activity statistics
- **Per hour:** eligible dates n, median, mean, MAD (n ≥ 3), IQR (n ≥ 4), missing = expected − n, and coverage. Expected is the period's day count for date-hour data, 7 for weekday-hour and 1 for an aggregate. A single aggregate has n = 1 and no variability.
- **Relative index:** 100·A_h / max(A). Unavailable when max ≤ 0. Missing hours stay null and the profile is labelled partial.
- **Circular smoothing:** S_h = 0.25·A_(h−1) + 0.5·A_h + 0.25·A_(h+1), with indices mod 24.
  - A missing centre stays missing.
  - With one missing neighbour, the weights are renormalized (divided by 0.75).
  - With both neighbours missing, there is insufficient support.
  - Smoothed values are labelled as such, never as counts.
- **Windows** (a heuristic):
  - Needs at least 18 smoothed hours.
  - All-zero profiles get no window.
  - A flat profile ((max − min)/max < 0.15) gets no window.
  - Qualifying hours are at or above the upper quartile and strictly above the median.
  - Windows are contiguous circular runs; missing hours break a run.
  - At most 3 windows, ranked by mean smoothed value, then length, then start.
- **Weekly matrix:** 7 × 24 cells from dated weekday-hour points only, each with n, expected dates for that weekday, median and coverage. Weekday and weekend peaks require at least 2 dates per group. An aggregate-hour profile gets no matrix.
- **Previous-period comparison** (7, 14 or 30 days, date-hour data, same frame, all 24 hours observed in both periods): total variation distance between hourly activity shares, a shape change and not a follower change.

## Historical slots and normalization
- Posts come from the C04 pool for the selected basis and paid scope, filtered to local publication days in the period and optionally to one format. Each post's slot is the local 2-hour slot on the phase-aligned grid.
- **Baseline:** the C04 personal benchmark. It uses the same format, basis and scope, excludes the post itself, and includes only posts published earlier and collected no later. It needs at least 5 posts.
  - Higher-is-better objectives use R = value ÷ median, unavailable when the median ≤ 0.
  - Skip rate uses D = median − value in percentage points (positive means less skipping).
- **Slot summary:** posts, n, distinct dates, median, IQR, MAD, coverage, format mix, and exposure-weighted interactions per reach (C03 `aggregateRates`).
- **Shrinkage:** w = n/(n + k) with k = 5, and S = w·m + (1 − w)·ref, where ref is 1 for ratios and 0 for differences. This is a regularized ranking heuristic: not a probability, interval or posterior.
- **Tiers** (product safeguards, not confidence): fewer than 3 posts is insufficient; fewer than 5 posts or fewer than 3 dates is exploratory; otherwise eligible.

## Evidence classes and recommendation
"Strong" means an adjusted index ≥ 1.05 (or ≥ 2 pp for skip rate). "Weak" means ≤ 0.95 (or ≤ −2 pp).

| Class | Condition |
|---|---|
| Supported by both | Slot overlaps an activity window and has eligible, strong performance |
| Performance candidate | Eligible, strong performance; activity missing or outside a window |
| Activity candidate | In an activity window; performance limited, or eligible but not weak |
| Experimental | Exploratory tier with a strong raw median |
| Insufficient | Otherwise |

Conflict flags are set when a slot is in an activity window but performance is weak, or performance is strong while relative activity is below 60. Both are shown, never hidden.

- **Pareto (C04):** maximize relative activity and adjusted index. Slots with insufficient performance or missing activity are excluded.
- **Recommendation:** the primary window is shown only for "supported by both". Up to 2 alternatives and 2 experimental windows are listed. Order within a class uses the qualifying dimension first.

## Weekly plan
1. Candidates are each available day × each non-insufficient slot whose start hour lies in [start, end). That range may cross midnight; equal bounds mean the whole day.
2. Ranking: class (both < performance < activity < experimental), then the qualifying dimension, then the other dimension, then weekday-specific activity, then the largest minimum circular gap to already chosen posts (spreading), then week position.
3. A greedy loop adds the best feasible candidate until the target is reached. It enforces at most N posts per day and the minimum gap, measured on the circular 168-hour week so Sunday wraps to Monday.
4. Any shortfall is reported with reasons. No candidates means no plan.

Gaps are wall-clock in the planning zone; across a DST week the actual elapsed time can differ by the DST shift. The plan is not claimed to be optimal and nothing is scheduled.

## Frequency
Frequency metrics are computed only inside the recorded `publishingCoverage`, which is required, so uncollected time is never treated as inactivity.
- Gaps are actual elapsed days between consecutive covered posts; the median uses C01 type-7 quantiles.
- The IQR needs at least 4 gaps.
- Posts per week is averaged over completed 7-day weeks counted back from the analysis date.
- Also reported: active days, time since the last post (when coverage reaches the analysis date), and the previous-period count (7, 14 or 30 days).
- Weekly output versus per-post median ratio, totals and exposure-weighted rate need at least 4 covered weeks. Spearman ρ is reported only with at least 6 weeks. It is descriptive, not causal.

## Holdout
Normalized posts are sorted chronologically. The first ⅔ (at least 10) form the training set and the last ⅓ (at least 5) the evaluation set. Normalization already uses only earlier posts. Three rankings are made on training data only: the adjusted slot index, the raw slot median, and activity only (which uses the full activity profile, a disclosed limitation). For each, the evaluation-post count, coverage and median in its top slot are reported alongside the overall evaluation median. No accuracy score is produced.

# Algorithms, evidence contracts and eligibility rules

Definition version: `cr07-quality-v1`. Every setting below is a product screening choice. None is a calibrated probability or significance level.

## Indicator contract
Each indicator carries: `id`, `version`, `dimension`, `family`, `kind`, `account`, `metric`, `definition`, `algorithm`, `window`, `baseline`, `evidence[]`, `values`, `sampleCount`, `coverage`, `provenance`, `collectedAt`, `state`, `notable`, `interpretation`, `alternatives[]`, `limitations[]` and `action`.

- **Kinds.** `check` is a screening rule that can return "investigate". `descriptive` is context only and can be marked `notable`, never flagged. `coverage` describes data completeness.
- **States.** `available`, `no-unusual`, `investigate`, `insufficient`, `incompatible`, `unavailable`, `invalid`.
- **Dimensions.** Growth consistency, audience composition, engagement distribution, data completeness and compatibility.

| Indicator | Dimension | Family | Kind | Source |
|---|---|---|---|---|
| `growth-screening` | growth | follower-series | check (core) | C01 daily series |
| `growth-persistence` | growth | follower-series | check | same screening |
| `growth-summary` | growth | follower-series | descriptive | C01 period summary |
| `follower-flow` | growth | follower-flow | check | C01 balances and flows |
| `composition-<x>-<y>-<dim>` | composition | own family per pair and dimension | descriptive | C02 comparison |
| `stability-<population>-<dim>` | composition | own family | descriptive | C02 history |
| `engagement-rate` | engagement | engagement-level | descriptive | C03 account window |
| `engaged-subset` | engagement | engaged-subset | check | C03 engaged share |
| `engagement-top-share`, `engagement-hhi` | engagement | engagement-concentration | descriptive | C03 concentration |
| `engagement-variability` | engagement | engagement-consistency | descriptive | C03 cohort statistics |
| `data-growth`, `data-demographics`, `data-engagement`, `data-validation` | data | one each | coverage | C01–C04 validation |

Composition covers country and age, and the pairs are C02's `comparisonPairs` (followers vs reached, followers vs engaged, reached vs engaged).

## Growth screening
- **Daily change.** Taken from C01's 60-day series. A change exists only where both boundary snapshots exist; missing days are never filled.
- **Baseline.** Up to 28 preceding complete daily changes, at least 10. The evaluated day and every later day are excluded, so there is no future leakage.
- **Modified Z.** M = 0.67448975 · (x − median) ÷ MAD, where MAD is the raw (unscaled) median absolute deviation of the baseline. |M| ≥ 3.5 flags the day.
- **Zero MAD.** No score is produced. The result is a labelled "flat baseline" deviation x − median, flagged only when x lies outside every baseline value.
- **Direction.** Interpretations say "higher than your recent baseline" or "lower than your recent baseline" separately, comparing x with the baseline median.
- **Per-day context.** Explicit follows, unfollows and daily reach for the day; posts published that day or the day before (local day in the growth timezone), with their view percentile among the C04 pool and whether paid distribution was included; creator context events on the same two days. A post at or above the 75th view percentile, a paid post or a creator event counts as recorded context. Context is shown alongside the flag and never clears it.

## Persistence
- Every day of the selected period is one non-overlapping interval: flagged (true), screened and not flagged (false), or not screened (null).
- Fraction = flagged ÷ screened. The longest consecutive flagged run is also reported. Null days break runs and are not counted as normal.
- Two or more flagged days put `growth-persistence` in "investigate"; a single flag is reported as isolated.

## Follower-flow reconciliation
- Residual = (closing − opening followers) − (follows − unfollows), using the selected period's balances and C01 gross flows.
- Tolerance = max(2, 1% × (follows + unfollows)). |residual| > tolerance gives "investigate".
- Requires complete gross flows. Net change alone never substitutes for gross flows, and balances are never adjusted to match.
- The days with a daily C01 discrepancy are listed as evidence.

## Composition (descriptive)
- Reuses C02 comparisons unchanged: aligned category shares, total variation distance (TV) and Jensen–Shannon distance, which describe the same difference and count once.
- TV ≥ 0.25 between two populations marks the indicator `notable`. TV ≥ 0.15 between comparable snapshots of one population marks stability `notable`.
- C02 states map to quality states. A missing collection date or mismatched windows give `incompatible`; overlapping history windows are dependent samples and also give `incompatible`.
- Country, age and gender differences are never an authenticity penalty. A reached audience in a different country can be a growth opportunity.

## Engagement
- **Basis.** C03 runs on the 7-day (168 h) basis with the reach definition and falls back to lifetime only when no 168 h cohort exists.
- **Interaction intensity** is descriptive. Low or high engagement never changes any state.
- **Engaged-subset check.** Accounts engaged ÷ accounts reached must not exceed 100% in any window. An excess means the two metrics disagree with the provider definition, which is a reporting-consistency issue, not an audience judgement.
- **Concentration.** Top-post share, top-three share and HHI = Σ shareᵢ² (effective posts = 1 ÷ HHI), from C03. A top-post share ≥ 50% with at least 3 eligible posts is notable. Top share and HHI share one family.
- **Variability.** Median, MAD and IQR of post interactions per reach, with the previous-cohort MAD change when available.

## Synthesis
- **Families.** Correlated indicators share a family and count once in summaries and findings.
- **Family state.** A family that contains checks is summarized by its checks only. Otherwise it takes its most informative member (investigate, then no-unusual, available, incompatible, invalid, insufficient, unavailable).
- **Dimension summary.** Families, indicators, families evaluated (available, no-unusual or investigate), unavailable, investigate, `screened` (families whose checks reached no-unusual or investigate) and notable.
- **Overall state.**
  - "Some observed patterns deserve investigation" if any evaluated check family is in investigate.
  - Otherwise "Available observations show no unusual patterns under the evaluated rules" only if the core `growth-screening` check was evaluated.
  - Otherwise "Insufficient evidence to assess". The engaged-subset check alone, or descriptive context alone, never yields a reassuring state.
- **Findings** (at most 4, fixed priority, then id): growth screening (10), follower-flow (20), engaged-subset (25), most relevant notable composition difference (30; followers vs reached first, then larger TV), engagement concentration (35), composition stability (40), excluded records (42), and the growth-screening limitation when it could not be evaluated (45).

## Eligibility and validation rules
- **Profile.** Requires a non-empty account, `measured` or `simulated` provenance, an events array, a valid as-of date and a supported period (7, 14, 30 or 60).
- **Component ownership.** Follower history, audience, engagement and content must carry the profile's account and provenance class. A mismatched component is refused, never mixed in; refused follower history turns all growth checks `invalid`.
- **Record cap.** More than 20,000 follower records refuses the follower history.
- **C01–C04 validation** applies unchanged: conflicting duplicates, timezone, source, definition and window mismatches stop or exclude data rather than producing partial results.
- **Creator context events.** Kind ∈ {sponsored, collaboration, promotion, media-coverage, other}, note a string of at most 200 characters, `source: 'creator-provided'`, and a date inside the 60-day retention window before the as-of date. Events are a creator statement, shown as context, not verification.

## Authenticity limitations
- The status is always "Not independently assessable from available aggregate data."
- Aggregate Instagram metrics cannot show whether individual followers are genuine, automated or purchased. No fake-follower percentage, authenticity percentage, bot probability, trust score or fraud claim is produced, and the test suite and browser checks scan for such wording.
- "No unusual pattern" is scoped to the evaluated checks and windows and does not prove authenticity. "Investigate" lists alternative explanations (high-performing content, promotions, seasonality, platform corrections, reporting timing) and is not an accusation.
- Demographic distance is not user-level overlap.

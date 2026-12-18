# C07 / CR08 — Growth Forecasting

Growth Forecast is available from Creator Analytics in the sidebar, Analytics tabs and command palette. It uses the approved [C01–C06 presentation kit](../UI-PRESENTATION/README.md) for the data selector, headline, KPIs, cards, legend, recommendations and explainer. The latest undated Wealthcrafter count remains 1,794. The account has no eligible history, so the screen shows one empty state and omits the chart and forecast KPIs. Twelve clearly labelled fictional accounts cover steady, stable, accelerating, slowing, declining, viral, loss, variable, short, incomplete, stale and milestone cases.

## Contracts and eligibility

- The engine consumes a follower-only batch using the C01 account snapshot contract. Each row binds account, timezone, source, definition version, day and collection instant to the supplied context. The supported reporting zones are UTC and Asia/Kolkata. Counts must be nonnegative safe integers. Collection instants must match local midnight and use a valid ISO date and explicit offset.
- C01 normalization rejects conflicting duplicates and incompatible records, collapses identical snapshots and excludes records after the supplied reporting day. Only measured or simulated provenance is eligible. C07 keeps the most recent 60 calendar slots, including the reporting date, then uses the latest contiguous suffix. A missing or unavailable count breaks the series. No values are interpolated, and unusual observations remain in the input.
- Eligibility starts at 14, 28 and 45 snapshots for 7, 14 and 30 days respectively. The 7-day estimate is preliminary with 14–27 snapshots. Any horizon with fewer than five completed validation origins falls back to the latest count and is also preliminary. Projection dates start at the latest recorded date, with its age shown if stale.

## Models, validation and uncertainty

- Seven candidates from six families compete at each horizon: last value, drift, median daily change, EWMA with α of .2 and .5, latest-anchored Theil–Sen and its custom damped form with φ of .9. The model applies the chosen trend to the latest count and floors forecasts at zero. Negative trends are preserved. The damped candidate is a geometric sum of future increments. Theil–Sen reuses C01’s pairwise slope and quantile functions.
- Rolling origins use at least 14 snapshots. For a given horizon, all candidates use identical training ends and target dates. The engine computes MAE, RMSE, signed bias (actual minus predicted) and MASE using each training prefix’s mean absolute one-day change. MASE is suppressed when a scale is zero. MAE drives selection. A candidate must improve on naive by at least 5%. Among qualifying candidates within 5% of the lowest MAE, the fixed order in `models.ts` prefers the simpler one. These are configurable product safeguards.
- Model-selection scores are diagnostics. The range separately replays the selection procedure at each eligible historical origin, with only errors whose target dates had already passed at that origin. The range uses the resulting signed Q10 and Q90 errors for the same lead, floors bounds at zero and requires 20 errors at the requested end date before drawing any band. Bounds can sit on one side of the projection when the historical errors are biased. Overlapping origins share observations, so the range does not guarantee future coverage.
- With 60 snapshots, candidate validation has 40, 33 and 17 origins. After enforcing the availability rules on the historical forecasts themselves, replay has 40, 19 and 0 completed endpoint errors. The 14- and 30-day forecasts therefore omit numerical ranges in this module.

## Momentum, milestones and recommendations

The latest two full seven-day sets of daily changes use C01 medians and raw MAD. The comparison ignores differences within the larger of both deviations and one follower per week. A meaningful increase takes precedence. Otherwise a negative recent median is declining, a meaningful decrease is slowing, and the remainder is stable. Incomplete weeks produce insufficient evidence.

The next milestone rounds up by a follower-count tier. The first supported projected day at or above the target is returned, with explicit states for reached and beyond the horizon. Dates are never extrapolated past the chosen horizon. At most three recommendations refer to projection direction, recent momentum, age or preliminary status. They suggest checks or investigations without causal claims.

## Privacy and integration

The examples and their errors stay inside each simulated account. The workspace has no forecast write, credential, Meta or Supabase connection, or media storage. The public portfolio and media kit receive no forecast result. Production requires authorized server-side account binding, provider timestamp and metric verification, retention enforcement and access policies. Replay assumes time-stamped observations were available on the recorded date. A production system that accepts late imports or revisions should preserve ingestion and revision timestamps and replay the data known at each origin.

## Files

- `lib/growth-forecasting/` — adapters, contracts, validation, models, chronological evaluation, uncertainty, momentum, recommendations, milestones and engine.
- `components/ccb/growth-forecast.tsx` and its CSS module — shared-kit view and chart. Creator navigation is wired through `intelligence-workspace.tsx`, `workspace-pages.tsx`, `sidebar.tsx` and `command-palette.tsx`. The unused earlier average-based forecast chart was removed.
- `tests/forecast.test.mjs`, `scripts/benchmark-forecast.mjs` and `scripts/verify-forecast-browser.mjs` — numerical fixtures, benchmark and local production browser verification.

## Local verification — 7 December 2026

- `node --test tests/*.test.mjs` passed all **185** tests (23 C07, 162 regressions), with zero failures or skips. Fixtures independently assert the six model families, signed error metrics, the [1160, 1260] range, day-five milestone, account isolation, as-of model choices and insufficient history. Node emitted its existing module-format warning for direct TypeScript imports.
- `tsc --noEmit --incremental false` and `corepack pnpm build` passed. Next.js 16.4.6 generated the static pages and both dynamic public routes.
- `node scripts/verify-forecast-browser.mjs` passed **43** headless Chrome checks against `next start` on localhost. Checked all horizons, actual and projected tooltips, a seven-day range, two longer horizons without ranges, a -21-follower projection, an in-window milestone, stale dates, a gap, short history, source isolation and both public routes. No console warnings, errors or outbound HTTP requests were observed in the tested flows.
- At viewport widths 320, 375, 390, 768, 1024 and 1440 px, document scroll widths were 305, 360, 375, 753, 1009 and 1425 px. Both the populated and empty states stayed within the viewport. This pass used desktop Chrome viewport emulation. Physical device touch and full accessibility verification remain pending.

### Screenshots and visual findings

- [Populated desktop](screenshots/populated-1440.png) — the same card spacing and type hierarchy as the approved Creator screens. The solid blue history, dashed purple forecast and purple range are visually distinct.
- [Populated 375px](screenshots/populated-375.png) — widened the Data control to fit the selected example text and let Expected growth span the KPI row. The legend wraps with readable chart ticks and stacked milestone and momentum cards.
- [Empty account](screenshots/empty-1440.png) — removed a redundant overview heading after inspection. The page shows one empty state and the supplied 1,794 count.
- [Negative growth](screenshots/negative-1440.png) — the signed KPI, declining trajectory and momentum make the loss readable without relying on colour.
- [Missing range](screenshots/no-range-1440.png) — a visible dashed 30-day projection, with one short note explaining why the band is absent.

### Benchmark

`corepack pnpm bench:forecast` ran on Windows x64, Node 24.12.0, Intel i5-1155G7. Each fictional creator has 60 snapshots and seven candidates. The 7-, 14- and 30-day horizons use 40, 33 and 17 candidate validation origins and 40, 19 and 0 completed replay errors respectively.

- **1 creator** — 8.627 ms compute, 0.004 ms cached result read.
- **100 creators** — 772.339 ms compute, 0.095 ms cached result read.
- **1,000 creators** — 10,670.952 ms compute, 0.804 ms cached result read.

These are medians of three runs after one warm-up per batch size. Inputs are prepared outside the timer. Compute includes normalization, prefix model preparation, all three forecast horizons, selection replay and recommendations. Each prefix shares its model parameters across horizons. Cached reads measure traversal of completed results without a browser. Four separate cached horizon switches in headless Chrome took 32–64 ms including two animation frames and the test driver. This local synthetic benchmark excludes storage, network and production load.

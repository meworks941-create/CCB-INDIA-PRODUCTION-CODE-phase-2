# Verification and benchmark evidence

Environment: Windows x64, Node 24.12.0, pnpm 12.3.4 via corepack, Next 16.4.6 (Turbopack), Intel Core i5-1155G7 at 2.50 GHz. All commands ran from the standalone project.

## Automated tests
| Suite | Command | Result |
|---|---|---|
| Publishing | `pnpm test:publishing` | **27 passed**, 0 failed |
| C04 content regression | `pnpm test:content` | 23 passed |
| C03 engagement regression | `pnpm test:engagement` | 24 passed |
| C02 audience regression | `pnpm test:audience` | 29 passed |
| C01 growth regression | `pnpm test:growth` | 39 passed |

Hand-calculated fixtures:
- **A.** [20, 40, 80, 60] gives [25, 50, 100, 75]. All-zero input gives null.
- **B.** Smoothed hour 0 = 40. Hour 23 = 0.25·30 + 0.5·20 + 0.25·40. A missing centre gives null, two missing neighbours give null, and a single neighbour is renormalized by 0.75.
- **C.** A missing hour has median null, n 0, missing 7 and relative null; a genuine zero hour keeps 0.
- **D/E.** Shrinkage gives 2/7 and 1.285714286, and 1.266666667. For difference objectives the reference is 0.
- **F.** Gaps are [2, 3, 4] with median 3 and longest 4. Without coverage there are no gaps.
- **G.** 2026-12-06T20:00Z is Monday 2026-12-07 01:30 in Asia/Kolkata (+330 minutes). Asia/Kathmandu gives 01:45.
- **H.** New York 05:30Z and 06:30Z are both 01:30 local, at −240 and −300; the instants stay distinct. 01:30 on fall-back day maps to two instants, and 02:30 on spring-forward day to none. An ambiguous source hour is rejected.
- **I.** From {Mon 09, Mon 18, Wed 09, Fri 09}, with 3 posts, at most 1 per day and a 24 h gap, the plan is Mon 18, Wed 09, Fri 09, verified. Further cases: a shortfall with a 48 h gap, Sunday 22:00 to Monday 08:00 counted as a 10 h gap across the week boundary, permitted hours across midnight, and an independent verifier.
- **J.** The frontier is {A, B} and C is dominated by 2. A slot with insufficient performance is excluded.

Also covered:
- **Validation:** invalid, non-integer and negative counts; invalid hours and dates; future and retention-limit dates; invalid and fixed-offset zones; account, provenance and metric mismatches; unavailable records carrying a value; conflicting and identical duplicates; definition sets not combined; aggregates without a window or ending after the analysis date.
- **Timezones:** unknown timezone (source frame, no local evidence, no plan, the timezone insight); a UTC source in an IST display (phase 30, buckets kept whole).
- **Windows:** flat, all-zero, sparse, two peaks, midnight crossing (window 22–02 with exact positions), missing hours excluded.
- **Weekly and period comparisons:** the weekly matrix is built only from dated data; an aggregate gives no matrix and no variability; consecutive comparison requires complete profiles.
- **Normalization:** self-exclusion, earlier-only and collected-earlier baselines, zero baseline, minimum baseline size.
- **Slots and evidence:** tier boundaries; a lucky single post (raw 6.32×, adjusted ≤ 2.1, insufficient); conflicts and no joint recommendation; lower-is-better difference objectives; paid-scope separation; lifetime versus 7-day cohorts.
- **Holdout, frequency and plans:** holdout chronology and the absence of an accuracy score; frequency against the goal and irregular gaps; no previous 60-day period; every scenario's plan passes the verifier.
- **Measured data and preferences:** preference validation; the measured sample produces only "no recommendation", with no plan and no fabricated history; content from another account or provenance is refused.
- **Determinism:** identical output and insights after reversing all inputs (14 scenarios × 2 objectives); banned-claim wording checks; scenario expectations.

## Static checks
`tsc --noEmit` passed after one fix (a literal-typed default parameter), and `pnpm build` passed.

## Browser (headless Chrome over CDP against `next start`): 36 of 36 checks passed
- **Measured sample:**
  - the banner shows "no posting-time recommendation" and the old modeled 6–9 PM recommendation is gone;
  - activity shows as not collected, with no heatmap cells;
  - notes on the unverified reported sample appear;
  - no plan is produced;
  - the timezone line reads "Asia/Kolkata (UTC+05:30)";
  - the KPI strip is hidden.
- **Strong-slot scenario:**
  - the primary window 18:00–20:00 is supported by both dimensions;
  - 24 activity columns and 168 heatmap cells render;
  - every bar renders at its relative height;
  - the slot table shows adjusted index and support tier.
- **Plan:**
  - 3 posts on distinct days with all constraints satisfied;
  - setting 5 posts per week updates it;
  - weekend-only days with a 48 h gap give 1 post plus a shortfall;
  - preferences are saved per account.
- **Objectives and timezones:**
  - skip rate is shown as points below baseline;
  - switching to Asia/Dubai shows UTC+04:00 and the windows move to 16:30–18:30.
- **Other scenarios:**
  - unknown timezone shows source hours, the unverified label and no local recommendation;
  - missing hours are hatched as "Not observed";
  - a UTC source shown in IST uses 21:30 buckets;
  - the trade-off insight appears;
  - the holdout and hourly tables appear under disclosure.
- **Widths:** 320, 375, 390, 768, 1024 and 1440 px show no horizontal overflow.
- **Public routes:** `/portfolio/askwealthcrafter` and `/media-kit/askwealthcrafter` contain no publishing analytics.
- **Console:** no console errors or exceptions.

Screenshots at 1440 and 375 px were reviewed. Colour contrast and touch interaction were not measured.

## Defects found and corrected
1. **Ranking scales mixed.** Activity-only candidates were ranked by performance index, so slots with posts beat higher-activity slots without history. The ordering now uses the dimension that qualified each class.
2. **Window over the whole day.** When the upper quartile tied the baseline, a single peak turned the whole day into a window. Hours must now also exceed the median.
3. **Activity analysis cost.** Per-record timezone conversion plus repeated date parsing pushed the time to about 23 ms per creator. Per-date base instants, parsed day numbers, memoized validation and precomputed local days bring it to about 11 ms.
4. **Bar chart.** Percentage heights inside an end-aligned grid track did not resolve, so most bars did not render. The track now has an explicit height, and a browser check verifies rendered heights.
5. **Mobile timezone line.** It broke into separate flex items, leaving a stray full stop.
6. **Shortfall text** joined reasons without capitalization.
7. **Test expectations corrected:** two smoothing and window expectations of mine were wrong (renormalization, and the window starting at 22 rather than 23). The engine was correct.

## Benchmark (`pnpm bench:publishing`, final run)
Each creator is one synthetic profile, cycling through the 14 scenarios. One run covers prepare (validation) and analyze (30 days, 7-day basis, views): activity, slots, weekday groups, Pareto, holdout, frequency and plan, then insights. Figures are the median of 5 runs.

| Creators | Activity observations | Media records | Media snapshots | Plan candidates | Median | Per creator |
|---|---|---|---|---|---|---|
| 1 | 1,008 | 72 | 207 | 14 | 22.93 ms | 22.9 ms (cold caches) |
| 100 | 99,330 | 6,409 | 18,418 | 1,883 | 1,013.81 ms | 10.1 ms |
| 1,000 | 992,880 | 63,977 | 183,854 | 18,771 | 11,098.91 ms | 11.1 ms |

Complexity:
- activity validation and placement: O(A), plus one offset lookup per source date;
- hourly and weekday statistics: O(A + 168 · d log d);
- normalization: O(P²) through the C04 per-post benchmark, P ≤ 60 days of posts;
- slots: O(12 · P);
- Pareto: O(12²);
- plan: O(T · C) for T ≤ 14 posts and C ≤ 84 candidates (7 days × 12 slots);
- holdout: O(P).

About 1,000 hourly records per creator dominate the cost. This is a single-thread local synthetic measurement, the 1,000-creator maximum run was 19 s from GC variance, and it does not establish production scalability. Production should run this per creator on demand or in a background job, not as one batch.

# Verification and benchmark evidence

Environment: Windows x64, Node 24.12.0, pnpm 12.3.4 via corepack, Next 16.4.6 (Turbopack), Intel Core i5-1155G7 at 2.50 GHz. All commands ran from the standalone project.

## Automated tests
| Suite | Command | Result |
|---|---|---|
| Content | `pnpm test:content` | **23 passed**, 0 failed |
| C03 engagement regression | `pnpm test:engagement` | 24 passed |
| C02 audience regression | `pnpm test:audience` | 29 passed |
| C01 growth regression | `pnpm test:growth` | 39 passed |

Hand-calculated fixtures:
- **A.** 3,000 against 2,000 gives +1,000 and +50%.
- **B/C.** 18 s of 30 s gives 0.6. 25 s of 20 s gives 1.25, verified unclamped through the engine as 125%.
- **D.** 25% skip rate against a 40% median from 5 earlier Reels gives −15 pp, −37.5% and an improvement of +15.
- **E.** The Pareto frontier is {A, B}, with C dominated by 2. With max/min directions the frontier is again {A, B}. Flipping a direction changes the frontier. Equal vectors are both on the frontier. A missing objective is excluded with its reason.
- **F.** Spearman gives +1 and −1, null for a constant input, average ranks [1, 2.5, 2.5, 4], and 0.948683298 for the tied fixture.
- **G.** [5, 3, 2] gives HHI 0.38 and an effective count of 2.631579.
- **H.** Velocities are 233.333 and 100 views/day. A cumulative decrease is flagged and given no velocity.

Edge cases covered:
- **Durations:** invalid values (−5, 0, NaN, 99,999, string, missing source) and missing durations.
- **Units:** milliseconds converted, unknown or invalid watch-time and skip-rate units rejected, fraction converted, out-of-range skip rates rejected.
- **Missing and unsupported metrics:** zero denominators, missing and withheld skip rates, unsupported and rejected image attention metrics.
- **Timestamps:** missing publication time, invalid timestamps, publication or collection after the cutoff, collection before publication, retention, account and provenance mismatches, permalink allowlist.
- **Snapshots:** conflicting and identical duplicates, repeated cumulative snapshots not added, conflicting metadata.
- **Scope and age:** paid/organic separation and selection, unequal lifetime ages, fixed-age compatibility, a mistimed fixed-age snapshot.
- **Benchmarks:** self-exclusion (percentile 100 with n = 5), later-published and later-collected leakage, the four tier boundaries, deterministic tie-breaking.
- **Topics:** overlapping tags (4 memberships over 3 tagged posts), unclassified content and portfolio shares, bounded and exploratory patterns, frontier exclusion reasons.
- **Reuse and measured data:** C03 format reuse, the correlation interpretability threshold, and the Wealthcrafter adapter.
- **Determinism:** analysis and insights identical after reversing input for 13 scenarios × 2 bases × 3 objectives, plus scenario-specific insight expectations.

## Static checks
`tsc --noEmit` passed, and `pnpm build` passed.

## Browser (headless Chrome over CDP against `next start`): 37 of 37 checks passed
- **Measured sample:**
  - supplied rows shown (39,746 views) and the reported summary labelled as not recomputable;
  - no library or attention section is fabricated;
  - the KPI strip is hidden.
- **Synthetic scenarios:**
  - **Labelling:** the provenance banner appears and simulated permalinks are not linked.
  - **Library:**
    - the fixed-age basis is applied;
    - the watch-time ratio definition says "not a completion rate";
    - objective sorting is descending, and ascending for skip rate;
    - sorting by views and newest first works;
    - the topic filter works.
  - **Comparison:** Compare shows the personal baseline with self-exclusion text, and the Pareto frontier renders.
  - **Sections:** attention labels, duration bands and format table, patterns, portfolio and longevity, and recommended actions all render.
  - **Missing data:** the missing-duration reason and insight appear, and the missing fixed-age state shows as unavailable.
  - **Labels:** lifetime rankings are labelled as not age-matched.
  - **Insights:** the dominant-Reel insight appears.
  - **Measured return:** switching back to the measured source works.
- **Widths:** 320, 375, 390, 768, 1024 and 1440 px show no horizontal overflow.
- **Public routes:** `/portfolio/askwealthcrafter` and `/media-kit/askwealthcrafter` contain no content-analytics strings.
- **Console:** no runtime exceptions or console errors.

Screenshots at 1440 and 375 px were reviewed visually. Colour contrast and touch interaction were not measured.

## Defects found and corrected
1. **Mobile overflow at 320–390 px** (page width 698 px). The screen-reader-only table caption was positioned outside the scrolling table wrapper. Table wrappers inside the content view are now positioned, so the caption is contained; the check was rerun after rebuilding.
2. **Duplicate library column.** The ranked objective was repeated as a context column. Context columns now omit it.
3. **Noisy insights in the balanced scenario.** Duration-band (52.1% vs 52%), pattern (+9%) and contrast findings appeared from ordinary variation. Each rule now requires a gap beyond the within-group MAD, a 20% relative uplift, or a 25% gap from the median. The trade-off insight also requires each leader to be at least 20% below the other on its weaker objective.
4. **Scenario realism.** Synthetic Reels without a recorded duration also lost their watch time, which hid the "duration not recorded" state. They now keep provider watch time.
5. **Unclear scope reason.** Posts observed only in another paid scope were reported as having no observation. The reason now names the scope mismatch.
6. **Normalization cost.** Every record was serialized for duplicate detection; now only key collisions are serialized.
7. **Test fixtures** (not engine defects): three fixtures used publication dates outside the 30-day cohort window and were corrected.

## Benchmark (`pnpm bench:content`, final run)
Each creator is one synthetic profile, cycling through the 13 scenarios, with 60 media records and about 218 snapshots. One run covers prepare, analyze (30 days, 7-day basis), ranking, one benchmark, the Pareto frontier on reach × ratio, topics, tags, patterns and insights. Figures are the median of 5 runs.

| Creators | Media records | Snapshot observations | Pareto items | Pattern candidates | Median | Per creator |
|---|---|---|---|---|---|---|
| 1 | 60 | 218 | 17 | 30 | 6.32 ms | 6.32 ms |
| 100 | 6,014 | 21,563 | 1,687 | 2,618 | 321.99 ms | 3.22 ms |
| 1,000 | 60,152 | 214,088 | 16,694 | 26,077 | 2,952.58 ms | 2.95 ms |

Run-to-run variance on this laptop was large. One intermediate run measured 9.7 s for 1,000 creators; repeated runs were 2.9–3.0 s.

Complexity:
- validation O(R);
- per-basis item construction O(M log M);
- benchmarks O(P) each;
- contrasts O(n² log n), bounded by the cohort's Reels;
- Pareto O(n²k), capped at 500;
- patterns O(5 · P) grouping plus a median sort per group, with at most 24 reported.

The insight step runs a benchmark for each Reel, O(R · P), which is acceptable for 60-day cohorts. In React, preparation is memoized per source and analysis per period, basis and scope; rankings, patterns, frontiers and benchmarks are memoized on their inputs. This is a single-thread local synthetic measurement and does not establish production scalability.

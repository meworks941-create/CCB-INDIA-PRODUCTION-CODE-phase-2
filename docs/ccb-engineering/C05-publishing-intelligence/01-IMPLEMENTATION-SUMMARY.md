# C05 / CR06 Advanced Creator Publishing Intelligence: implementation

Status: implemented and locally verified. Not accepted; external review is pending.

## Original implementation reviewed
The Posting tab in `intelligence-workspace.tsx` showed:
- four hardcoded cards: "Recommended window 6–9 PM", "Weekly cadence 3–4 posts", "Posting consistency Modeled" and "Audience timezone IST";
- a weekly heatmap drawn from `weeklyHeatmap`, a seeded 7 × 8 matrix of three-hour buckets with values 1–6;
- the fixed suggestion "Try Tuesday–Thursday, 6–9 PM".

None of it came from activity observations, publication timestamps or performance.

The local source contains **no hourly online-followers records** and no timestamped publication history. The three content rows have calendar dates only. The reference 24-hour sample (maximum at source hour 07, minimum at source hour 12) is not present as records, and its timezone, collection date and window are unverified. It is not shown.

## Capabilities built (`lib/publishing-intelligence/`)
| File | Responsibility |
|---|---|
| `contracts.ts` | Activity observation contract (date-hour, weekday-hour or aggregate-hour), scheduling preferences, evidence classes and `publishingConfig` safeguards. Reuses C01 date helpers, the C02 state vocabulary and C04 objectives, bases and formats. |
| `timezone.ts` | IANA validation, per-instant UTC offset (cached), local date, weekday, hour and minute, local→UTC with ambiguous and nonexistent detection, labels. Built on platform `Intl`. |
| `activity.ts` | Runtime validation, choice of one compatible definition set, placement into the display zone without splitting buckets, hourly robust profile, relative index, circular smoothing, windows, weekday × hour matrix, weekday/weekend peaks, and consecutive-period shape comparison (C02 total variation). |
| `slots.ts` | Per-post baseline normalization (C04 `benchmark`), two-hour slot summaries, shrinkage, tiers, evidence classes, conflicts, Pareto (C04 `pareto`), recommendation, chronological holdout. |
| `frequency.ts` | Posts per completed week, gaps, active days, time since last post, previous-period count, weekly output versus per-post performance (C04 `spearman`). |
| `plan.ts` | Deterministic constrained greedy weekly plan and an independent constraint verifier. |
| `engine.ts` | `preparePublishing` validates once per source; `analyzePublishing` runs per period, basis, objective, scope and preferences. Content reuses C04 `prepareContent` and `analyzeContent`. |
| `insights.ts` | At most 6 deterministic insights. |
| `adapters.ts` | The Wealthcrafter sample: empty activity, unknown coverage, explanatory notes. |
| `scenarios.ts` | 14 deterministic simulated scenarios, each on its own account. |

Deferred, as out of scope: actual publishing or scheduling, CR13 Content Studio, CR08–CR11, Brand features, runtime AI and competitor monitoring.

## UI (Creator > Posting Intelligence)
The page is organized top to bottom:
1. **Publishing recommendation.** Source, period (shared with the other tabs) and timezone selectors. A prominent timezone line with the UTC offset. Provenance banner. Objective selector (views, reach, interactions per reach, shares, saves, watch-time ratio, skip rate) with its definition. Basis selector: first 7 days by default, first 24 hours, or lifetime with a warning. A primary or candidate window card with its evidence class, or an explicit "no recommendation".
2. **Audience activity**: 24 observed bars relative to the busiest hour, smoothed dots, window bands and hatched unobserved hours, with an accessible summary.
3. **Weekly activity**: a weekday × hour heatmap, only from dated weekday data; unobserved cells are hatched.
4. **Historical slot table**: posts, baseline n, dates, median normalized value, IQR, adjusted index, support tier, activity and evidence, plus conflict flags. Weekday and weekday × slot views under disclosure.
5. **Publishing windows**: primary, alternative and experimental, the Pareto frontier and trade-offs.
6. **Frequency and consistency** tiles, with weekly output versus per-post performance under disclosure.
7. **Suggested weekly plan**: a preferences form (posts per week, hours, minimum gap, maximum per day, format, available days) saved per account in `localStorage` key `ccb-publishing-preferences:<account>`. Shows the plan, constraint verification and any shortfall.
8. **Insights.**
9. **Details**: hourly table, holdout, data quality and notes.

The account KPI strip is hidden on this view, as on C01–C04.

## Preserved
- C01–C04 engines, UIs and tests are unchanged.
- The seed data, including `weeklyHeatmap`, is unchanged. The Creator dashboard card, the Copilot text and a professional-data experiment still reference the modeled "6–9 PM" window; they are outside this module and recorded as follow-ups.

## Files
Created:
- `lib/publishing-intelligence/`: contracts, timezone, activity, slots, frequency, plan, engine, insights, adapters and scenarios (all `.ts`)
- `components/ccb/publishing-intelligence.tsx`
- `tests/publishing.test.mjs`
- `scripts/benchmark-publishing.mjs`
- the four documents in this folder

Modified:
- `components/ccb/intelligence-workspace.tsx`: the Posting block is replaced, the KPI strip is hidden on Posting, and the modeled heatmap helper and unused imports are removed.
- `app/globals.css`: an appended `pub-*` block.
- `package.json`: `test:publishing` and `bench:publishing` added.
- `docs/ccb-engineering/MASTER-PROGRESS.md`

# C06 / CR07 Advanced Audience Quality Intelligence: implementation

Status: implemented and locally verified. Not accepted; external review is pending.

## Original implementation reviewed
- The sidebar entry "Audience Quality" was mapped to the Audience view in `intelligence-workspace.tsx`. No audience-quality analysis existed; the entry opened C02 Audience Intelligence.
- No module produced a quality, authenticity or fake-follower figure. The C02 notes already stated that CR07 was not implemented.
- The prerequisite engines were in place: C01 follower series and flows, C02 population comparisons and history, C03 account windows and post cohorts, and C04 content pools.
- The measured Wealthcrafter sample has no dated follower history, no daily follows or unfollows, and follower and reached demographics without collection dates. Growth screening is therefore unavailable on measured data, and every screening capability is demonstrated only on labelled synthetic scenarios.

## Capabilities built (`lib/audience-quality/`)
The module is a thin composition layer. It runs the C01–C04 engines once and reads their outputs; it does not reimplement them.

| File | Responsibility |
|---|---|
| `contracts.ts` | `QualityProfile`, creator `ContextEvent`, the `Indicator` contract, states and labels, dimensions, `qualityConfig` screening settings, `definitionVersion 'cr07-quality-v1'` and the fixed `authenticityStatus` text. |
| `statistics.ts` | Modified Z-score with raw MAD and a flat-baseline result, balance reconciliation and tolerance, and descriptive persistence. Re-exports C02 `totalVariation` and `jensenShannon`, C03 `concentration` and C01 `quantile`. |
| `indicator.ts` | `indicator()` builder that fills every contract field, plus formatting helpers. |
| `growth.ts` | `prepareGrowth` (C01 `analyzeGrowth` for 60 days and the selected period, C01 `normalize`) and `growthIndicators`: daily screening, persistence, growth summary and follower-flow reconciliation, with per-day context. |
| `composition.ts` | Follower, reached and engaged composition comparisons and composition stability by country and age, from C02 `findComparison`, `findCell` and history. Descriptive only. |
| `engagement.ts` | Account interaction intensity, the engaged-within-reached consistency check, top-post share, HHI and post variability, from C03. |
| `synthesis.ts` | Evidence families, dimension summaries, the overall state and at most 4 prioritized findings. No weighted score. |
| `engine.ts` | Component ownership and provenance checks, context-event validation, `prepareQualityInputs` (runs C01–C04 once), `evaluateQuality` (incremental), `analyzeQuality`, and the data-completeness indicators. |
| `adapters.ts` | `legacyQualityProfile` for the Wealthcrafter sample. Growth is `null` because no dated follower history exists. |
| `scenarios.ts` | 12 deterministic simulated scenarios, each on its own fictional account, as of `2026-12-06`. |

Not built, as out of scope: C07 Growth Forecasting, Brand-side access, persistence of creator context events, server sync and any runtime AI.

## UI (Creator > Analytics > Audience Quality)
> Superseded by the customer-facing presentation refresh ([UI-PRESENTATION](../UI-PRESENTATION/README.md)). The technical-details section described below was removed from the screen; its content is in [02-ALGORITHMS-AND-CONTRACTS](02-ALGORITHMS-AND-CONTRACTS.md).

A dedicated `Quality` tab now sits in the intelligence tabs, and the sidebar entry opens it. The page title is "Audience quality". The account KPI strip is hidden on this view, as on C01–C05.

Top to bottom:
1. **Header controls**: source (measured sample or a scenario) and period, with a provenance banner.
2. **Overall evidence assessment**: one of three states, the checks evaluated or not evaluated, and the fixed authenticity statement "Not independently assessable from available aggregate data."
3. **Dimensions**: four cards (growth consistency, audience composition, engagement distribution, data completeness and compatibility). Each counts evidence groups evaluated and unavailable. A card says "No unusual pattern in evaluated checks" only when a screening check in that dimension was evaluated. Descriptive-only dimensions say "Context only; no screening check evaluated", and the data card reports whether data is missing or incompatible.
4. **What to look at**: up to 4 findings with evidence, period, baseline, coverage and provenance. Possible explanations and limitations sit behind a disclosure.
5. **Data freshness and gaps**: collection dates, rejected components and measured-sample notes.
6. **Technical details** (collapsed): per-dimension indicator tables, daily screening values (change, median, MAD, modified Z), reconciliation, eligibility rules and creator context.

The page uses the neutral palette only (no red), shows no 0–100 score and uses progressive disclosure.

## Preserved
- C01–C05 engines, UIs and tests are unchanged. The C02 Audience view still exists under the Audience tab.
- Seed data is unchanged.

## Files
Created:
- `lib/audience-quality/`: contracts, statistics, indicator, growth, composition, engagement, synthesis, engine, adapters and scenarios (all `.ts`)
- `components/ccb/audience-quality.tsx`
- `tests/quality.test.mjs`
- `scripts/benchmark-quality.mjs`
- the four documents in this folder

Modified:
- `components/ccb/intelligence-workspace.tsx`: imports `AudienceQuality`; adds `'Quality'` to `IntelligenceView` and the tab list; maps the sidebar `'Audience Quality'` to `'Quality'`; Quality title and page description; KPI strip hidden on Quality; renders `<AudienceQuality>` with the shared period.
- `app/globals.css`: an appended `qa-*` block.
- `package.json`: `test:quality` and `bench:quality` added.
- `docs/ccb-engineering/MASTER-PROGRESS.md`

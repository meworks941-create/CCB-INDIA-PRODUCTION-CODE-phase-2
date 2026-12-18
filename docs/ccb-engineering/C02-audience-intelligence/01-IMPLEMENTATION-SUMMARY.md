# C02 / CR03 Advanced Creator Audience Intelligence: implementation

Status: implemented and locally verified. Not accepted. External acceptance is pending.

## Original functionality reviewed
The Creator Analytics view (`intelligence-workspace.tsx`, Audience tab) rendered the seeded arrays `followerDemographics` and `reachedDemographics` from `lib/ccb-data.ts` directly in JSX. It showed age bars, a gender donut, country and city lists, and an engaged-audience "unavailable" message. It also had hardcoded comparison text ("India leads reached, Bangladesh leads followers"). Counts were summed inline. There was no reporting window, no denominator semantics, no validation, no comparison mathematics, no history and no target markets. Audit finding FUN-003 / F-010 rated it "Partially implemented, period compatibility unclear".

The local sample has no collection date, reporting window, population totals or completeness guarantee. Follower cities and all engaged demographics are absent.

## What was built
A framework-independent engine in `lib/audience/`, plus one presentation component that replaces the old Audience tab body.

| Layer | File | Responsibility |
|---|---|---|
| Contracts and configuration | `contracts.ts` | Population, dimension, timeframe, availability, completeness and state vocabularies. `AudienceDataset` contract. Display and stability policy (`audienceConfig`). ISO 3166-1 country identity and age-band identity. |
| Statistics | `statistics.ts` | Pure functions for proportions, top-k, HHI, inverse HHI, Shannon entropy and diversity, normalized entropy, Jensen–Shannon, total variation, representation and coverage. |
| Normalization | `normalization.ts` | Runtime validation of untrusted datasets. Binding to account and provenance. Stable category IDs, duplicate and conflict handling, total checks. |
| Distribution | `distribution.ts` | Reported-category versus full-population shares, coverage, residual, concentration and diversity of known categories, window description. |
| Comparison | `comparison.ts` | Validates compatibility and timing. Compares populations and history, producing segment differences and distances. |
| Engine | `engine.ts` | Groups datasets by population and breakdown. Applies retention. Orders history and builds all population comparisons and target-market views. |
| Insights | `insights.ts` | Deterministic, prioritized, explainable insights (at most 6). |
| Adapter | `adapters.ts` | Converts the undated legacy sample without inventing metadata. |
| Scenarios | `scenarios.ts` | 12 deterministic simulated scenarios, each on its own synthetic account. |
| UI | `components/ccb/audience-intelligence.tsx` | The Audience Intelligence workspace. |

Capabilities: follower, reached and engaged demographic intelligence, geographic concentration and diversity, age and gender distributions, population comparison, segment representation, composition change over time, opportunities, target markets, data completeness and availability, and explainable recommendations. Joint breakdowns (for example age × gender) are supported only when supplied explicitly. They are never inferred from marginals.

Not implemented, by scope: CR07 Audience Quality or fake-follower detection, Brand matching, campaign targeting, engagement or posting intelligence, and Phase 2 AI.

## UI (Creator > Audience Intelligence)
The page is laid out in this order:
1. **Overview.** Source selector (measured sample or a labeled demo), breakdown selector, provenance banner, population tabs that show each population's availability state, and four tiles: leading segment, top-3 concentration, Shannon effective categories and data basis or coverage.
2. **Leading segments.** Bars labeled with their denominator. Provider Unknown and Other buckets are muted. The unreported residual is hatched and labeled "not a demographic group". Withheld categories are listed. Below the bars, a composition-over-time block appears.
3. **Audience comparison.** A pair selector and side-by-side bars with percentage-point differences. Ratios appear only under the stability policy. An unavailable comparison shows its reason.
4. **Opportunities and insights.** Cards with metrics, explanation, action, and limitations under progressive disclosure.
5. **Target markets.** Lightweight per-account local configuration of up to 5 ISO countries, stored in `localStorage` under `ccb-audience-targets:<account>`.
6. **Data freshness and quality.** Statistical details on demand, plus a table of the availability, reporting window, completeness, total, coverage and provenance of every breakdown.

The six-tile account KPI strip is hidden on the Audience view only, to avoid card overload. All other views are unchanged.

## Preserved functionality
- C01 Growth engine and UI are unmodified. The audience engine reuses `dayNumber`, `isoDay` and `retention` from `lib/growth/contracts.ts`.
- Seed data in `lib/ccb-data.ts` is unchanged. The measured sample is wrapped by an adapter, not rewritten.
- Other Analytics tabs, the Creator dashboard Audience Overview card, Brand pages and public portfolio or media-kit routes are unchanged.
- The "Audience Quality" sidebar page still opens the Audience view, as before. CR07 remains unimplemented.
- `AnalyticsWorkspace` in `workspace-pages.tsx` is unreachable legacy code. The router sends analytics pages to `IntelligenceWorkspace`. It was left untouched.

## Files
Created:
- `lib/audience/` (all nine files: contracts, statistics, normalization, distribution, comparison, engine, insights, adapters, scenarios)
- `components/ccb/audience-intelligence.tsx`
- `tests/audience.test.mjs`
- `scripts/benchmark-audience.mjs`
- the four documents in this folder

Modified:
- `components/ccb/intelligence-workspace.tsx`: the Audience block was replaced by `<AudienceIntelligence />`, the KPI strip is hidden on the Audience view, and unused imports and state were removed.
- `app/globals.css`: an appended `aud-*` block using existing palette variables.
- `package.json`: added the `test:audience` and `bench:audience` scripts.
- `docs/ccb-engineering/MASTER-PROGRESS.md`

# Customer-facing presentation refresh (C01–C06)

Status: implemented and verified locally. This is a frontend presentation change only. No engine, calculation, metric contract, validation rule, safeguard or test changed.

The UI sections of the C01–C06 implementation summaries describe the earlier diagnostic layout and are superseded by this document. Methodology, formulas, eligibility rules and validation rules were removed from the screens. They remain documented in each module's `02-ALGORITHMS-AND-CONTRACTS.md` (C01: `02-ALGORITHM-DESIGN.md` and `03-METRIC-DATA-CONTRACTS.md`).

## Page pattern
Every module now follows one structure:
1. **Headline.** One plain sentence on what is happening, plus "Why it matters" and "What to do next". The Data, Period and module-specific selectors sit in the same card.
2. **Metrics.** Three to five business-relevant numbers with short notes.
3. **Visualizations.** Charts and bars, paired side by side where width allows.
4. **Insights.** Cards with a title, a plain explanation, up to three facts, an action, and an optional "Why we think this".
5. **Explainers.** One collapsed "How this is calculated" per relevant section, in plain language.
6. **Footnote.** One privacy line, plus an example-data line when example data is shown.

When data is missing, each section shows a single empty state that says what is needed. Placeholder values are never shown. When a whole module lacks data, one empty state lists everything required.

## Shared kit
- `components/ccb/insight-kit.tsx`: `DataSelect`, `PeriodSelect`, `Headline`, `Metrics`, `Section`, `EmptyState`, `Explainer`, `Insights` and `InsightCard`, `Bars`, `Legend`, `NextStep`, `Footnote`, and formatting helpers. It is presentation only.
- `app/globals.css`: the `ix-*` block (body text 13–14 px, notes 12 px, nothing below 11 px) and a rewritten `qa-*` block.
- Module CSS modules: `audience-intelligence`, `engagement-intelligence`, `content-intelligence` and `publishing-intelligence` (`.module.css`).

## Removed from customer-facing pages
- Raw formulas, for example the modified Z, interactions ÷ reach, exp(H) and 1 / HHI.
- Statistical jargon: MAD, IQR, HHI, Shannon, Jensen–Shannon, total variation, quantiles, shrinkage, Pareto, Spearman, "pp" and "median".
- Internal terms: provenance, fixture, scenario, deterministic, eligible, superseded, evidence class, tier and basis.
- Debug sections: "Statistical details", "Technical details", "Data availability and provenance", "Data freshness and quality", "Eligibility rules", per-record tables, availability matrices and rejected or duplicate counts.
- Measured-sample callouts and every "Wealthcrafter", "sample", "prototype" and "Demo ·" label. The creator's data is "Your account"; examples are labelled through the Data selector and an "Example data" tag. Generated "Demo post N" titles display as "Example post N".
- On the six module views: the prototype KPI strip, the "Verified snapshot metrics · modeled history…" line and the "prototype data only" sync line. The Account, Conversions and Benchmarks views are unchanged.

## Preserved capabilities
| Module | Controls and features kept |
|---|---|
| Growth | Data, period, follower trend, daily change chart, period comparison, insights |
| Audience | Data, breakdown, followers/reached/engaged switch, distribution, change over time, population comparison, insights, target markets (same validation and `ccb-audience-targets:<account>` key) |
| Quality | Data, period, overall state (three approved labels), authenticity statement, four checked areas, daily change chart with unusual days, findings (at most 4) |
| Engagement | Data, period, paid scope, rate definition, measurement age, account summary, previous-period comparison, interaction breakdown, concentration, typical post, single-post comparison, formats, insights |
| Content | Data, period, results age, scope, goal, ranked posts with filters and sort, post comparison, two-goal chart, topics, patterns, formats, Reel attention and length, accumulation, recommendations |
| Posting | Data, period, timezone with UTC offset, goal, measurement age, recommendation or "none yet", 24-hour activity (unobserved hours hatched), heatmap, windows and trade-offs, frequency, slot performance, weekly plan with preferences (same `ccb-publishing-preferences:<account>` key), insights |

Additions in this pass:
- Content: a format picker on the two-goal chart, using the existing `frontier` call.
- Posting: a local chart-sizing wrapper instead of recharts' `ResponsiveContainer`.

## Verification
- **Tests:** quality 20, publishing 27, content 23, engagement 24, audience 29, growth 39. All pass. TypeScript and the production build pass.
- **Headless Chrome against `next start`:** 744 of 744 checks across 78 data views (each module × "Your account" and every example):
  - a headline exists;
  - no jargon, internal terms or formulas;
  - no authenticity claims;
  - example data is labelled;
  - no technical sections;
  - no text below 11 px;
  - at most one empty state per section;
  - the Quality labels and authenticity statement are present.
- **Responsive:** no horizontal overflow at 320, 375, 390, 768, 1024 and 1440 px for every module, with both the creator's account and a populated example.
- **Other checks:** Quality states for the spike, stable, composition and mixed-data examples; no red styling; explainers collapsed by default; public portfolio and media-kit routes expose no private analytics; no console errors.
- **Screenshots:** in `screenshots/`, named `<module>-own-1440`, `<module>-example-1440` and `<module>-example-375` (plus `pub-missing-768` and `qa-stable-375`).

## Known limitations
- When you switch analytics tabs, the sidebar highlight stays on the entry used to open the workspace. This behaviour predates this change and was not modified.
- On narrow screens, format tables scroll horizontally inside their own container; the page itself does not overflow.

# Algorithm correctness report

## Confirmed / high-confidence findings

1. Campaign commitment semantics are materially improved by the inspected correction. The same `isCommitted` predicate is used in finance and health. The seeded campaign calculation independently yields ₹0 commitment for two under-review applications.
2. Stage-weighted `estimatedSpend` is a modeled estimate, not expenditure. It uses 100%, 70% or 0% of rate by status. It excludes accepted/negotiating agreements until production and therefore is not an invoice/cash ledger.
3. Campaign completion is operational. The prior delivery-as-achievement proxy has been removed from health presentation; campaign marketing outcomes remain unavailable without linked performance metrics.
4. Brand discovery contains two score implementations. The card score uses threshold additions while the intelligence score uses weighted normalized factors. This creates inconsistent creator ordering/explanations.
5. The matching score clamps each displayed bar to 100%, uses fixed source-based coverage values (78%/62%), and covers a small subset of requested fields. It does not dynamically count missing information.
6. Forecast scenarios use fixed ±28% factors without learned variance or sample-derived confidence. Sum of individual median views is a scenario estimate only.
7. Ad summary formulas are conventional; table-level CTR/ROAS expressions include direct divisions in some rows and can produce invalid values for zero denominators.
8. `chartSeries` produces 90 daily points and date selectors include 90 days. This is generated mock series, not verified account history.

## Edge-case checklist

| Concern | Evidence / impact |
| --- | --- |
| Zero denominator | Some metrics guard totals; individual ad rows divide by impressions/spend directly |
| Negative inputs | Numeric fields use HTML min constraints, which are not complete domain validation |
| Missing values | Several metrics coerce absent data to zero or text fallback; missingness can be visually obscured |
| Small samples | Rate percentile and content medians are calculated from small mock cohorts without uncertainty bounds |
| Period compatibility | Account snapshots, post records and generated daily series have different periods |
| Outliers | A few top content values can distort mean-based estimates; medians are used in some but not all paths |
| Precision | Several percentages and costs use fixed decimal formatting regardless of sample quality |
| Formula consistency | Creator card match differs from Brand match; invoice and deal paid values may diverge |

## C13 focused correctness evidence

C13 calculations are exercised by independent controlled fixtures in `tests/collaborations.test.mjs`: overlapping availability blocks are union-subtracted once; foreign-owner commitments are excluded; half-open intervals, invalid intervals, proposed conflicts and deadline checks are distinguished; declared capacity is checked against known confirmed/tentative work with exact utilization/remaining/overload expectations; deadlines are stably ordered; required versus optional deliverables and publication gates are separate; and dependency graphs cover missing/cross-scope edges, cycles, stable order, a 500-node chain, and a 1,000-edge fan-out. Verification corrected three issues: after-deadline conflicts no longer depend on configured availability; blocked priority state is scoped to collaboration plus deliverable IDs; and graph adjacency/extents are built once rather than repeatedly copied/sorted. Focused C13 tests pass 21/21 and the full suite passes 271/271. Actual creator observations and browser interaction remain unavailable. The C13 README and ALG-20–ALG-26 contain formulas and module-level limitations.

## Maturity rubric

Of the 19 inventoried algorithms in `19-ALGORITHM-INVENTORY.csv`: Level 0: 1; Level 1: 14; Level 2: 4; Level 3: 0; Level 4: 0; Level 5: 0. Levels indicate implementation maturity only. Inputs are overwhelmingly simulated or a small authorized sample. Detailed classifications are in the algorithm CSV.

# B03 verification and engineering review

## Test runs

- Eight grouped B03 tests passed. Full suite: 410 passed, zero failed or skipped, including the 402 takeover tests. TypeScript passed.
- Isolated Chromium: 42 B03 actions/assertions passed at 1440 and 375 px. B02 passed all 44 checks and B01 passed all 25 checks. B03 exercised both entry points, Creator-to-Brand switching, empty/invalid briefs, editing, category/language requirements, worked example, group navigation, unknown price, no eligible matches, existing save/compare, Escape in the profile drawer, current section revocation and unpublication. No document overflow, unexpected outbound HTTP or browser JS errors were recorded.
- [Desktop brief and recommendations](verification/desktop-1440.png) · [Mobile confirmation results](verification/mobile-confirmation-375.png)
- No lint task is configured. The production build was not retried owing to the known Geist retrieval issue. Git metadata is unavailable for an authoritative baseline diff.

Run from project: `node --test tests/brand-matching.test.mjs`, `node --test tests/*.test.mjs`, `node_modules/.bin/tsc --noEmit`. Browser scripts use the established local dev server and isolated Chrome profiles.

## Controlled numerical and behavioral outcomes

| Fixtures | Observed outcome |
|---|---|
| F01–F08 | Canonical aliases collapse; 2 of 3 requested skills gives 2/3 regardless of extra skills. INR 10,000 passes a mandatory INR 10,000 per-Reel cap, 10,001 fails even with full skill fit. Missing/negotiable quote or other currency/basis goes to confirmation. |
| F09–F13 | 60% India plus 15% US gives 75%. Missing city labels and mixed geographic dimensions cannot inflate coverage. [0.6,0.4] versus [0.5,0.5] gives 0.9 alignment. Geography 0.6 and age 0.4 give intersection bounds [0,0.4]. |
| F14–F23 | 8,000 / 10,000 seven-day Reel views gives 0.8; exceeding a target caps at 1. Qualified engagement zero stays zero. Wrong account/definition, invalid denominator, stale or mismatched window yields unknown. Repeated evidence contributes once. Two Reel samples are insufficient. Median of [4000,5000,6000,7000,100000] is 6000. Midrank of 4 in [2,4,4,8] is 0.5 with the test minimum relaxed; the deployment minimum of 10 rejects that cohort. Net growth −4 meets −5, fails +5. |
| F24–F29 | Full supplied seven-factor fixture gives 67.25% observed, lower and upper, with 100% coverage. Removing demographics gives 85% coverage, 59.75% known contribution, 70.2941176% observed and bounds 59.75–74.75%. All missing gives zero coverage, unavailable observed fit and [0,1] bounds. Only profile applicable at 0.8 gives 80% fit. Insufficient coverage and unresolved mandatory conditions have separate groups. |
| F30–F37 | Reversing inputs gives identical results, including ties. Modifying inaccessible values and adding private diagnostic fields gives byte-equivalent projected result data. Removing consent reduces coverage. Unpublication, conflicting profiles and foreign handles are excluded. Overlapping confirmed conflict fails; fully covered confirmed capacity passes; absent capacity is unknown. |
| F38–F44 | All 28 perturbations execute using campaign-normalized weights. Top-three sets ABC and BCD give Jaccard 0.5. Ideal grades 3,2,1 give NDCG 1; reverse order scores lower. Two positives in three slots gives precision 2/3. Zero positives gives precision 0, unavailable recall and NDCG. Identical public evidence yields identical explanations. |
| F45–F48 | The engine processed all 25 authorized controlled rows (24 fictional and one published). Canonical briefs round-trip including dates, range order and audience threshold. Repeated campaign edits reuse the prepared array/cohort by design; the benchmark measures this path. Browser and full-suite regressions passed. |

The dose of evidence matters: removing an unflattering but shared observation may raise the observed-only percentage while reducing coverage and the lower bound. Only the recommended group displays observed compatibility. The separate worked example in the UI yields 70.25% from seven synthetic factor readings, including an attained signed-growth threshold. Its growth utility differs from the prescribed direct-score arithmetic fixture.

## Offline comparison

Six fictional profiles, two hand-authored campaign scenarios, fixed topical grades specified in the script independently from the scoring formula. Every candidate has a grade in each scenario. Labels, display data and calculations are reproducible. These controlled examples test mechanics. Real-world accuracy needs independent judgments.

| Scenario / baseline | Precision@3 | Recall@3 | NDCG@3 |
|---|---:|---:|---:|
| Finance · B03 | 1.000 | 1.000 | 1.000 |
| Finance · category only | .667 | .667 | .958 |
| Finance · followers | .333 | .333 | .084 |
| Finance · B02 category query | .667 | .667 | .664 |
| Travel · B03 | 1.000 | 1.000 | .843 |
| Travel · category only | .667 | .667 | .790 |
| Travel · followers | .667 | .667 | .373 |
| Travel · B02 category query | .667 | .667 | .790 |

Across 28 single-weight perturbations per scenario, travel retained the same order. In finance, engagement −20% replaced one top-three member (Jaccard .5); candidate E rose two places. Profile +20% moved a lower-ranked candidate one place while retaining the top three. Observed-only ranking also admitted E in finance. This is a concrete reason to display coverage and to calibrate the current weights before using matching for operational decisions.

## Performance and complexity

Local Win32 x64, Node 24.12.0, Intel Core i5-1155G7 @ 2.50 GHz. Three warmups plus nine timed runs per size, median milliseconds. Unique synthetic identities cycle over 24 sample profiles, with one exact duplicate, one invalid handle, a missing engagement value every fourth candidate, a missing Reel observation every third, a follower gate and an engagement percentile cohort. Controlled values enter after projection in the benchmark only. Each run rebuilds the data once, then edits the brief against the same prepared rows/cohort.

| Phase (ms) | 100 | 1,000 | 10,000 |
|---|---:|---:|---:|
| B02 authorized candidate retrieval | .099 | .331 | 3.748 |
| B02 index + B03 features | 1.152 | 12.238 | 120.760 |
| Compatible percentile cohort | .018 | .310 | 1.528 |
| Mandatory gates | .024 | .210 | 1.772 |
| Preference evaluation | .083 | .782 | 7.592 |
| Score and classification | .063 | .623 | 4.500 |
| Full ordering | .023 | .348 | 4.326 |
| Explanations for eight rows | .018 | .021 | .032 |
| Warm edited brief, entire matching run | .177 | 2.405 | 21.386 |

Phase medians describe different intervals and need not add exactly. B02 previously measured 94.616 ms for preparation with a different workload. Neither benchmark includes production transport, authorization queries, raw provider ingestion or browser rendering. Nine timed runs do not establish service-level tail latency. No isolated peak-memory measurement or 100k load result is claimed.

For N discoverable candidates, T profile text/tag volume and H compatible engagement values, preparing features costs O(N+T) after current disclosure; stable cohort construction is O(H log H). Qualification and factor evaluation scan the brief per creator. For bounded attribute counts/distribution sizes this is O(NF), with up to O(log H) per percentile lookup. In general each attribute evaluation also visits requested labels and each audience rule visits its released partition. Scoring is O(NF), ranking O(N log N), storage O(T + H + NF). Explaining P displayed rows costs O(PF log F). Sensitivity performs 28 full scoring/ranking passes plus one alternative ordering. A bounded heap could reduce top-K ordering to O(N log K), but the four result groups and stable pagination use the complete result set. No index rebuild or analytics recomputation occurs on ordinary brief edits.

## Artifacts

[Tests](../../../tests/brand-matching.test.mjs) · [Controlled evaluation](../../../scripts/evaluate-brand-matching.mjs) · [Benchmark](../../../scripts/benchmark-brand-matching.mjs) · [Chromium scenario](../../../scripts/verify-brand-matching-browser.mjs) · [Design and production plan](README.md).


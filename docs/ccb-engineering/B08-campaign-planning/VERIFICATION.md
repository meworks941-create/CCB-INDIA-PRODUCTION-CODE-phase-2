# B08 verification and benchmark report

The original local baseline passed 460 tests. The final full suite passed 468 of 468, including all eight B08 tests. There were zero failures, skips, cancellations or TODOs. TypeScript completed with exit code 0. The repository has no configured lint script. The client was exercised through its development server. A production build was not verified in this increment. The [implementation report](README.md) covers all 20 capabilities, research, solver design, production data contracts and the B09 handoff.

## Numerical and behavioral fixtures

- **F01–F09 · Commercial inputs.** INR 10,000 per Reel times two gives INR 20,000. INR 25,000 + 30,000 + 40,000 gives INR 95,000, INR 5,000 remaining and 95% utilization. Tests exercise mixed currencies, missing prices, incompatible units, independent unit and creator caps and mutually exclusive packages. An INR 12,500 indivisible quote requires the matching Brand, campaign and requirements revision.
- **F10–F19 · Feasibility.** In the three-package trap the ratio baseline chose A at utility 90. Exact search chose B + C at 140 for exactly INR 100,000. Reducing that ceiling by one minor unit made the two-slot problem infeasible. Other cases exercise exact and range cardinality, date capacity, format quantity, mandatory fail/unknown, excluded creators, locked options and lock conflicts. A separate two-package shortfall was exactly INR 0.01.
- **F20–F30 · Search proofs.** An independent subset oracle checked 160 seeded eight-package problems with four mutually exclusive creator groups, including ties, locks, exclusions, infeasible budgets and different remaining obligations. Exact search matched the selected IDs and feasibility classification throughout. Tests also exercised zero/one-state limits, input permutation, smaller candidate scope and tie-breaking. Each status describes its own scope. A failed construction supplies no infeasibility proof.
- **F31–F39 · Historical and efficiency semantics.** Four compatible per-Reel view observations of 100, 110, 120 and 10,000 gave a median of 115 and a two-Reel typical scenario of 230. A cost of INR 10,000 for 50,000 gross views gave INR 0.20 per view and INR 200 per thousand views. Missing and zero denominators produced unavailable efficiency. Cost shares of 70%, 20% and 10% gave concentration 0.54 and effective count 1.851852. The result model exposes gross view scenarios and delivery counts. It has no calculated audience overlap, joint demographic or unique-reach measure.
- **F40–F44 · Alternatives and stress.** Among cost/utility pairs (60,100), (70,95), (80,140), the middle pair was dominated. Reverification of every published alternative and every feasible sensitivity result passed under its displayed objective and budget. Runs left the input unchanged. Extra budget in the exact example preserved or increased maximum utility.
- **F45–F52 · Scope and privacy.** Foreign owners, changed requirements, changed budget, expired history, withdrawn disclosure and removed publication were tested. Changing a private C18 field and an unshared metric left the returned offers unchanged. The B05 adapter uses only current released detail. The live market has no authorized typed quote/capacity feed.
- **F53–F60 · Integrity and integration.** Deliberately corrupted cost, objective, duplicate creator references, missing required formats, foreign context and stale revisions failed independent verification. The tests cover same-campaign shortlist intersection, feasible bounded search over 10,000 packages, owner-scoped saved choices and rejection of withdrawn locks. Chromium exercised planner access, navigation, keyboard controls, responsive widths, cross-Brand isolation, restoration, changed requirements, consent withdrawal and unpublication. The 460 earlier automated tests remained green.

## Worked allocation

The fictional campaign requires exactly two creators and two Reels per creator with a ceiling of INR 100,000. The best supported suitability allocation selects Birch and Cedar, spends INR 100,000 and reaches 14,000 summed basis points, or 70% average. Its gross view scenarios are 60,000 / 120,000 / 140,000. A common 10% price increase would take the total to INR 110,000.

The conservative objective selects Aster and Dahlia for INR 93,000 and 82,000 low-scenario gross views. Their typical and high scenarios are 145,000 and 165,000. The cheapest qualifying pair is Birch and Dahlia at INR 83,000, with INR 17,000 remaining. It stays within budget under the stated stress. The suitability comparison retains three cost/utility pairs among the generated plans — INR 83,000 / 11,800, INR 93,000 / 13,800 and INR 100,000 / 14,000.

At a 90% ceiling, suitability selects Birch and Dahlia for 11,800 points. At 110%, it selects Aster and Birch for 16,000. At one slot it selects Aster for 9,000. In the conservative run the additional 10% leaves the optimum at 82,000. All amounts represent proposed terms.

## Performance

Measurements used Node v24.12.0 on Windows on an Intel Core i5-1155G7 at 2.50 GHz. Seed 716, one warm-up and five measured repetitions per workload. The directory and historical/matching inputs were rebuilt for each repetition. Budget-edit reruns reused prepared options. Times below are medians in milliseconds. The JSON Lines output records the maximum of the five repetitions next to each median, plus constraint counts, states, prunes, costs, utility and solver status. Sample maxima are descriptive. Process memory and production latency percentiles were not measured reliably. [Raw benchmark results](benchmark.jsonl)

| Directory size | Qualified | Directory preparation | Package generation | Solve | Verify | Alternatives | Sensitivity | Warm budget edit |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 7 | 0.14 | 0.36 | 0.11 | 0.01 | 0.12 | 0.27 | 0.07 |
| 24 | 20 | 0.36 | 0.51 | 0.74 | 0.01 | 0.91 | 1.73 | 0.64 |
| 100 | 83 | 1.00 | 1.04 | 0.23 | 0.01 | 0.33 | 0.94 | 0.17 |
| 1,000 | 839 | 10.48 | 11.31 | 1.64 | 0.06 | 2.73 | 6.35 | 3.57 |
| 10,000 | 8,390 | 85.86 | 110.10 | 30.01 | 1.19 | 33.44 | 81.98 | 24.22 |

Every 11th row lacked a price and a further subset had an incompatible currency. These workloads use three slots and two Reels per creator. Counts in the raw data include one exclusivity rule per eligible creator plus budget, lower and upper cardinality and format requirements. Larger runs returned FEASIBLE. At 10,000, the plan cost 605,000 minor units, achieved 30,000 suitability points and explored 25,170 exchanges. Constraint preparation took 7.94 ms and the ratio baseline took 6.02 ms. The maximum observed solve was 43.26 ms. Directory results omit worker transfer, React rendering and browser startup.

Separate multiple-choice workloads used two packages per creator and one, two or three mandatory Reels. For 6 creators the independently enumerated optimum, baseline and exact search all achieved 116. For 22 creators the ratio baseline reached 246 and the bounded search returned a verified 294 after 40,000 states. For 64 creators the baseline reached 423 and local exchange returned a verified 496. Median solve times were 0.06, 7.87 and 0.37 ms respectively. No reference optimum was available for the latter two workloads.

## Browser evidence

B08 passed **46 Chromium checks** using the running local Next.js app, an isolated profile and a real planning worker. The 1440 px and 375 px flows checked document overflow, keyboard activation, candidate scope, conflicting locks, alternatives, sensitivity, preference persistence and Brand isolation. A controlled published profile lost its disclosed skill when sharing was withdrawn and disappeared from the pool on unpublication. Reloading a changed requirements revision invalidated the saved settings. The harness compared campaign, application and deal records before and after generation. It also checked for JavaScript errors and unexpected external HTTP requests. [Desktop screenshot](verification/planner-desktop.png) · [Mobile screenshot](verification/planner-mobile.png)

B06 passed **61 checks**, including saving, list membership, review navigation, account isolation and confirmed removal. B07 passed **31 checks**, including publish, edit, a one-step revision advance, closing applications and removing the closed listing from Creator discovery. The B07 check exercised the actual Creator opportunity card and detail drawer and verified both suppress the private budget. The older components still rendered the Brand ceiling before this correction. Both regression runs used local fixtures. [B06 desktop](../B06-creator-shortlisting/verification/desktop-1440.png) · [B06 mobile](../B06-creator-shortlisting/verification/mobile-375.png) · [B07 desktop](../B07-campaign-management/verification/campaign-opportunities-desktop.png) · [B07 mobile](../B07-campaign-management/verification/campaign-opportunities-mobile.png)

## Reproduction

Run these commands in the project directory with the repository dependencies installed. Browser scripts require an active local server at the configured Brand dashboard URL and an available Chromium executable.

```powershell
node --test tests/campaign-planning.test.mjs
node --test "tests/*.test.mjs"
node node_modules/typescript/bin/tsc --noEmit
node scripts/benchmark-planning.mjs
node scripts/verify-planning-browser.mjs
node scripts/verify-brand-shortlists-browser.mjs
node scripts/verify-campaign-management-browser.mjs
```

The implementation was reviewed for ownership, mathematical equivalence, dominance direction, current evidence, bounded work, financial overflows, deterministic ties and stale worker responses. The fixtures and browser checks verify local behavior. Backend tenant isolation, externally authenticated commercial terms, independent system acceptance and future-outcome calibration require separate evidence.

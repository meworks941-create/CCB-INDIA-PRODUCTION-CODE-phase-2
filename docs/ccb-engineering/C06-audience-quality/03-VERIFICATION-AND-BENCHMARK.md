# Verification and benchmark evidence
Environment: Windows x64, Node 24.12.0, pnpm 12.3.4 via corepack, Next 16.4.6 (Turbopack), Intel Core i5-1155G7 at 2.50 GHz. All commands ran from the standalone project.

## Automated tests
| Suite | Command | Result |
|---|---|---|
| Audience quality | `pnpm test:quality` | **20 passed**, 0 failed |
| C05 publishing regression | `pnpm test:publishing` | 27 passed |
| C04 content regression | `pnpm test:content` | 23 passed |
| C03 engagement regression | `pnpm test:engagement` | 24 passed |
| C02 audience regression | `pnpm test:audience` | 29 passed |
| C01 growth regression | `pnpm test:growth` | 39 passed |

Regression total: 142 tests, all passing.

Hand-calculated fixtures:
- **A/B.** x = 10 against [1, 2, 3, 4, 5]: median 3, raw MAD 1, M = 4.72142825. The mirrored case gives −4.72142825. A baseline of 3 values below the minimum of 10 is insufficient.
- **C.** x = 12 against [5, 5, 5, 5, 5]: flat baseline, deviation 7, outside, no z field. x = 5 gives deviation 0, not outside. x = 1 against [0, 0, 0, 0, 1, 2] is inside the range and not flagged.
- **D/E.** Opening 1000, closing 1050, follows 80, unfollows 30: residual 0. Closing 1055: residual 5, above the tolerance max(2, 1.1) = 2. A missing balance gives no reconciliation.
- **F.** TV([0.8, 0.2], [0.2, 0.8]) = 0.6 and JS distance 0.527325, reused from C02. The composition scenario is notable, descriptive and never flags.
- **G.** Concentration of [800, 100, 100]: top share 0.8, HHI 0.66, effective posts 1.5151515, reused from C03.
- **H.** Persistence of 10 intervals with 3 flags: fraction 0.3. With nulls, [T, null, T, T, null, F] gives 4 evaluated, 3 flagged, longest run 2. All-null gives fraction null.
- **I.** A profile with no data gives "insufficient", no investigate findings and no reassuring wording.
- **J.** Top share and HHI share one family, counted once in summaries and findings. Descriptive availability alone gives `screened` 0.

Also covered:
- **Leakage:** the evaluated day and later days never enter a baseline.
- **Sparse data:** insufficient baselines, missing days and sparse history are not screened and not counted as normal.
- **Reconciliation edge cases:** legitimate negative change, missing gross flows.
- **Validation:** invalid input, conflicting duplicates, account and provenance mismatches.
- **Demographics:** incompatible and overlapping windows, unsupported denominators.
- **No accusations:** known paid context and a viral spike are context; low engagement and geographic differences carry no penalty.
- **Edge cases:** zero-MAD constant growth gives a labelled flat-baseline deviation; repeated versus isolated observations.
- **Measured sample:** Wealthcrafter gives insufficient evidence, growth screening unavailable, no dated days, the India and Bangladesh country comparison incompatible (no collection date), no screened growth or composition family, and no authenticity figure.
- **Determinism and incremental evaluation:** identical output after reordering inputs for all 12 scenarios, every contract field present, and prepared inputs reused across evaluations.

Scenario outcomes (30-day period):

| Scenario | Overall | Findings |
|---|---|---|
| Stable organic growth | no unusual | none |
| One isolated growth spike | investigate | investigate |
| Repeated unusual growth observations | investigate | investigate |
| Growth spike with a high-performing post | investigate, with the post shown as context | investigate |
| Constant growth with zero MAD | investigate (flat-baseline deviation) | investigate |
| Follower-flow reconciliation discrepancy | investigate | investigate |
| Different follower and reached compositions | no unusual | context |
| Concentrated engagement | no unusual | context |
| Low engagement with stable observations | no unusual | none |
| Incomplete data | insufficient | limitation |
| Incompatible demographic reporting windows | no unusual (growth screened; composition incompatible) | none |
| Mixed-provenance rejection | insufficient | 2 limitations |

## Static checks
`tsc --noEmit` passed after two fixes (a generic constraint on `take`, and `paidScope` read from `engagement`). `pnpm build` passed.

## Browser (headless Chrome over CDP against `next start`): 31 of 31 checks passed
- **Navigation:** the sidebar "Audience Quality" opens the dedicated view titled "Audience quality" with the Quality tab selected; the C02 Audience view is not shown.
- **Measured sample:** "Insufficient evidence to assess", the authenticity statement, the measured notes and the data-gaps section. No banned authenticity wording. Four dimension cards, none saying "no unusual" without an evaluated check, and the data card says "Some data is missing or incompatible". At most 4 findings. Technical details collapsed. No KPI strip.
- **Scenarios:** the isolated spike shows the simulated banner, the investigate state and the growth finding with a disclosure; expanded details show modified Z, raw MAD, the reconciliation formula and the eligibility rules. The composition difference is context only. Low engagement gives the no-unusual state. Incomplete data and mixed provenance give insufficient evidence. Creator context appears with its provenance. No red warning styling. No banned wording across scenarios.
- **Layout:** no horizontal overflow at 320, 375, 390, 768, 1024 and 1440 px.
- **Privacy:** `/portfolio/askwealthcrafter` and `/media-kit/askwealthcrafter` expose no audience-quality evidence.
- **Runtime:** no exceptions or console errors.

Screenshots at 1440 and 375 px were reviewed; both layouts are clean.

## Benchmark (`pnpm bench:quality`)
Each synthetic creator cycles through the 12 scenarios, with account suffixes keeping every creator distinct. The period is 30 days. Prepare runs the C01–C04 engines once; evaluate composes the quality indicators. Values are medians of 5 timed runs after one warm-up.

| Creators | Input observations | Indicators | Prepare | Evaluate | End to end | Evaluate per creator |
|---|---|---|---|---|---|---|
| 1 | 675 | 23 | 10.10 ms | 2.12 ms | 12.21 ms | 2.12 ms |
| 100 | 62,268 | 2,164 | 757.64 ms | 168.46 ms | 926.10 ms | 1.69 ms |
| 1,000 | 620,718 | 21,589 | 8,205.36 ms | 1,771.07 ms | 9,976.43 ms | 1.77 ms |

The first version measured about 3.06 ms evaluate per creator. Precomputing each post's local day once, instead of per screened day, brought it to about 1.7 ms. Prepare cost is dominated by the reused C01–C04 engines.

## Defects found and corrected
- **Reassuring state without core screening.** Mixed-provenance data briefly produced "no unusual patterns" from the engaged-subset check alone. The overall state now requires the core growth screening.
- **Family state from descriptive members.** A family with checks is now summarized by its checks only.
- **Dimension card wording.** Descriptive or coverage availability showed "No unusual pattern in evaluated evidence" on the measured sample. Cards now reassure only when a screening check in the dimension was evaluated, and the data card reports missing or incompatible data. Covered by a unit assertion and a browser check.
- **Composition finding priority.** Followers vs engaged was chosen ahead of followers vs reached; followers vs reached now comes first.
- **Spike wording.** Increases and decreases are now described in separate "higher" and "lower" sentences.
- **TypeScript:** generic constraint on `take`; `paidScope` read from `engagement`.
- **Performance:** post local days precomputed.
- **Test and script issues only:** an over-strict regex rejected the legitimate disclaimer; browser-script case sensitivity, PowerShell backtick loss, and `offsetHeight` measured inside closed `<details>` (replaced with `checkVisibility`).

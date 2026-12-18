# C08 and C18 verification

- C08 constraint suite: 12 new tests. C18 suite: 23 new tests covering all B1–B23 fixtures, a combined C08/C09 workflow, privacy, mixed evidence and preference restoration.
- Full automated suite: 374 passed, 0 failed. This preserves all 339 prior tests and assertions. The focused run with C13 and existing planner regressions passed 71 tests.
- TypeScript and both browser harness syntax checks passed. The package has no lint script.
- C08 Chromium: 17 checks. Covered the eligible content browser, keyboard activation, filtering, disabled references, empty result, reload, content eligibility change, removal and a locked placement surviving replanning.
- C18 Chromium: 37 checks. Covered the account empty state, all eight example groups, measured values, optional targets and reload, explicit plan and experiment review, cancellation, linked destinations, later observed improvement, creator-to-Brand switching, and search isolation.
- Both browser harnesses used a fresh Chromium profile against the local Next development server. They checked for page errors, outbound requests and document overflow at 1440 and 375 px.
- C14 Brand and media kit projections and owner isolation were exercised in the domain fixture. No diagnostic score is registered for sharing. Picker, progress and account layout screenshots were inspected. Independent production security verification remains pending.
- Production build unattempted. The previously documented Geist font retrieval limitation remains outstanding. Usable Git metadata is unavailable.

## C08 fixture outcomes

| Fixture | Observed result |
| --- | --- |
| A1 | Prerequisite 09:00–10:00, dependent 10:00–10:30. |
| A2–A3 | Cycle, missing, foreign, duplicate, cancelled and self prerequisites explain blocked work. |
| A4 | Intervals adjacent to 10:00–11:00 overlap by zero. 10:30–11:30 overlaps by 30 minutes. |
| A5–A6 | 240 minus 150 leaves 90 daily minutes. After placing 60, the 45-minute task remains unplaced. A 90-minute task cannot fit the 60-minute weekly balance. |
| A7 | The 14:00–16:00 commitment stays intact and the 90-minute task starts at 16:00. Identical source commitments count once. |
| A8–A10 | A completed prerequisite does not consume a second reservation. Changed availability preserves an invalid lock for review and blocks its dependent. Unknown capacity yields an unverified plan. |
| A11 | Only a currently eligible owner-scoped reference can be selected or resolved. Deleted fixture references and browser-restored inaccessible references fail closed. |
| A12 | Valid dependency and capacity placements pass the independent verifier. Unplaceable work remains separate. A released task waits until 10:30 and a New York daylight-saving boundary preserves elapsed workload. |

## C18 numerical outcomes

| Fixture | Observed result |
| --- | --- |
| B1–B4 | 3.4% versus 5.2% yields 1.8 points and 34.615% relative shortfall. Lower-is-better 16 versus 10 yields +6 and 60%. Range [3, 6] gives +2 above and +1 below. Relative shortfall is unavailable for zero and signed references. |
| B5 | [4, 5, 6, 7, 100] gives median 6 and IQR 2. |
| B6–B7 | Six of seven deteriorating transitions (85.714%), final streak five, 2.4 units net decline (41.379%). A single drop followed by recovery produces no persistent classification. |
| B8–B10 | 70/20/10 gives H = 0.54, effective count 1.851852 and dominant share 70%. Equal quarters give 0.25 and 4. An intentional single niche gives 1 and 1 without an automatic finding. |
| B11–B12 | Weighted rate 5.5%, mean and median individual rate 7.5%. Missing reach removes its numerator and leaves one of two applicable pairs. |
| B13 | 30% explicit interest minus 10% compatible allocation gives 20 percentage points. Unrelated dimensions give no gap. |
| B14 | Seven of 12 confirmed due commitments, 58.333% fulfilled, five outstanding. |
| B15 | Three of ten reviewed deliverables required revision, 30% incidence and seven distinct revision events. |
| B16 | Four of five applicable KPIs assessed, 80% coverage, one of four short, 25% shortfall incidence. |
| B17 | Overall 9 to 6, net −3, within-group 0, composition −3. |
| B18 | 40% shortfall adjusts to 11.429% with two posts and 26.667% with ten posts at k = 5. |
| B19–B20 | Priority 77 with full coverage. Missing persistence yields 80% coverage and priority 62. Inapplicable persistence gives full applicable coverage and priority 77.5. |
| B21 | 3.4% to 4.2% is an observed +0.8 percentage points and +23.529% relative. |
| B22–B23 | Expired evidence stops supporting the finding and leaves metadata only. No dated eligible inputs produce no unsupported weakness. |

The mixed C18 fixture adds 2,400 observations, including 600 foreign-account rows and repeated source units, plus invalid timestamps and denominators. Reversing input preserves results. The end-to-end fixture uses the same evaluation model as the UI, confirms valid C08 placements, saves a C09 experiment only after approval, restores links and reports subsequent measurement separately.

## Browser evidence

- [C08 desktop picker](../C08-growth-planner/verification/c08-picker-desktop.png)
- [C08 mobile picker](../C08-growth-planner/verification/c08-picker-mobile.png)
- [C18 account desktop](verification/c18-account-desktop.png)
- [C18 account mobile](verification/c18-account-mobile.png)
- [C18 example desktop](verification/c18-example-desktop.png)
- [C18 example mobile](verification/c18-example-mobile.png)

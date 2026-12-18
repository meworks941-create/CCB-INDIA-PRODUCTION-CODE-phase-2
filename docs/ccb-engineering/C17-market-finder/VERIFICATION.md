# C17 verification

## Automated and browser checks

- Focused C17 suite: 19 passed, 0 failed. Run `node --test tests/market-finder.test.mjs`.
- Full suite: 339 passed, 0 failed, including the 320 pre-C17 tests. Run `node --test tests/*.test.mjs`.
- TypeScript: `node_modules/.bin/tsc.cmd --noEmit` passed. The package defines no lint script. `node --check scripts/verify-market-finder-browser.mjs` passed.
- Chromium: 31 focused checks passed against local Next development using the existing CDP and fresh-profile verification approach. The run verified the measured-account empty state, grouped example and explanations, filters and sort, saved state, review and cancellation, explicit confirmation, C09 account scoping, linked experiment navigation, reload and Brand navigation/search isolation. The harness asserted no uncaught browser errors and no outbound HTTP requests.
- Both the account and controlled views fit at 1440 and 375 px with no document overflow. Screenshots were visually reviewed.
- No production build was attempted. The prior Geist/Google Fonts fetch limitation remains outstanding. Usable Git metadata is unavailable and an authoritative baseline diff cannot be established.

## Numerical fixture results

| Fixture | Verified result |
| --- | --- |
| 1. Share | 10% to 15% produces +5 percentage points and +50% relative. Count change is unavailable without counts. |
| 2. Count | 1,000 of 10,000 to 900 of 6,000 produces +5 share points, −100 accounts and −10% relative count. |
| 3. Representation | 20% reached divided by 10% followers produces 2.0×. Incompatible measurement definitions make it unavailable. |
| 4. Robust statistics | [4, 5, 6, 7, 100] returns median 6 and IQR 2. [3, 5] returns median 4 and insufficient values for reported IQR. |
| 5. Lift | 6% versus 4% returns +2 percentage points and +50% relative. A zero baseline withholds relative lift and a measured zero retains a signed decrease. |
| 6. Regularization | At k = 5, 2 posts at +80% gives 2/7 and +22.857% adjusted. 12 posts at +45% gives 12/17 and +31.765% adjusted. The two-post case remains exploratory. |
| 7. Sensitivity | At k = 2 the adjusted lifts are +40.000% and +38.571%. At k = 10 they are +13.333% and +24.545%. Stronger shrinkage reverses their adjusted-lift order. The UI grades the sparse result below supported evidence regardless of this raw ordering. |
| 8. Gap | 30% compatible explicit interest minus 5/50 posts gives +20 points. A different dimension, format or classification definition prevents the gap. |
| 9. Ranking | Weighted numerator 0.53, known weight 0.75, known signal 0.706667, coverage 75% and priority 53. |
| 10. Missing factors | Known-factor signal 1, coverage 25% and priority 25 with one known factor out of four equal weights. The 60% gate fails. |
| 11. Commercial | Five Food listings of twenty eligible CCB postings produce 25%. Duplicates, private, expired, unrelated and fictional listings are excluded. A controlled earlier snapshot gives +4 listings. |
| 12. Joint population | A city share of 30% and age share of 40% yield no combined group. The test adds an actual joint dataset to exercise the supported case separately. |
| 13. Repeated measurements | Ten distinct collection snapshots for one post still give one content sampling unit at the selected age. |
| 14. Missing evidence | No eligible dated sources produce no ranking. The actual creator view renders the missing-data explanation. |

The mixed test adds 2,200 post observation/metadata pairs, with 550 foreign account pairs, duplicate records and 130 unsupported-provider observations. It returns 1,715 distinct eligible posts deterministically after reversing input order. The content trend fixture produces comparable period medians of 2, 4 and 6 and the explicit language fixture gives the measured +50% lift only when the post-language association exists.

Tests also verified provider withdrawal, partial demographic denominators, future observations, missing capability, stale revalidation, owner-bound restoration, corrupted state recovery, and omission from C14 Brand and media kit projections. The browser exercise uses a clean profile and the controlled account only for synthetic observations and example experiments.

## Visual evidence

- [Account view at 1440 px](verification/c17-own-desktop.png)
- [Account view at 375 px](verification/c17-own-mobile.png)
- [Example view at 1440 px](verification/c17-example-desktop.png)
- [Example view at 375 px](verification/c17-example-mobile.png)

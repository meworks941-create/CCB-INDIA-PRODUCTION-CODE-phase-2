# F02 authenticated restoration · 17 December 2026

> [Final internal acceptance evidence and dependencies](closure.md) updates the historical runs below. See the final classification columns for the 937-test checkpoint.

> [Current integration, permission reconciliation and live evidence](measurements.md) covers the 930-test checkpoint. The earlier runs below remain historical.

Internal verification only. See closure.md for the current decision and verification boundaries. P17 has not started. The work uses the Creator–Brand application and project xwywyiinrwjelzcwwgyb. There is no authoritative repository history for attribution to a particular past commit.

## Evidence guide

* [Original functionality and current scope](functionality.csv) preserves all 72 F01 rows including their historical status and external prerequisites. The added classification applies to the demonstrated scope, including prior F01 tests. It is not a new acceptance decision for every branch. Of 70 historically retained entries, FUN-011 pricing recommendations were subsequently excluded. Manual quotes remain. FUN-033 and FUN-034 advertising remain deferred. C10, direct publishing, Google sign-in and real financial execution remain outside this verification.
* [Role-specific register](pages.csv) reconciles Creator 51, Brand 40 and Agent 41 destinations. Identical page names can route to different experiences. Index 0–3 means Creator 01–04, 4–6 Brand 01–03 and 7–9 Agent 01–03. Each row includes observed counts for desktop and mobile. Separate views are available for [Creator](creator.csv), [Brand](brand.csv) and [Agent](agent.csv). An observation means authenticated navigation, heading, load completion, selected error checks and viewport fit. Counts include the shell where it is inside main. They do not certify every nested calculation.
* [Nested control index](nested-controls.csv) is a TypeScript syntax inventory of 750 candidate controls from page modules. Component reuse, conditionals and demo-only branches mean a control may not appear in a given session. Compare with [F01 control inventory](../../F01-feature-completion/control-index.csv), [prior acceptance](../../F01-feature-completion/ACCEPTANCE.md), [historical handoff](../../F01-feature-completion/HANDOFF.md) and the [engineering source index](sources.csv). This is not a one-to-one runtime trace of all 750.
* [Live data and engine evidence](analytics.md) and [privacy and functional checks](verification.md) distinguish real reads from rollback exercises and controlled fixtures.

## Internal visual comparison

These links resolve locally from this workspace. They are private test captures. The connections and comparison screenshots reflect the observed states at capture time.

| Experience | Before | After |
|---|---|---|
| Creator on mobile | [Large connection and diagnostics panel](../../../../.tmp/ig-restoration/before/1-Overview-375.png) | [Compact status with six measurements](../../../../.tmp/ig-restoration/after/1-Overview-375.png) |
| Creator on desktop | [Previous overview](../../../../.tmp/ig-restoration/before/1-Overview-1440.png) | [Trend, controls and KPIs](../../../../.tmp/ig-restoration/after/1-Overview-1440.png) |
| Consent | [Previous metric checkboxes](../../../../.tmp/ig-restoration/before/1-Sharing-375.png) | [Sharing preferences first](../../../../.tmp/ig-restoration/after/1-Sharing-375.png) |
| Brand settings | [Before](../../../../.tmp/ig-restoration/before/4-Settings-1440.png) | [Privacy and account controls](../../../../.tmp/ig-restoration/after/4-Settings-1440.png) |
| Agent settings | [Before](../../../../.tmp/ig-restoration/before/7-Settings-1440.png) | [Privacy and account controls](../../../../.tmp/ig-restoration/after/7-Settings-1440.png) |

[The 30-day mobile comparison](../../../../.tmp/ig-restoration/1-period-375.png) shows both periods and the change on one screen. Additional evidence includes [touch comparison](../../../../.tmp/ig-restoration/1-touch.png), [desktop point inspection](../../../../.tmp/ig-restoration/1-compare.png) and [Brand decision state](../../../../.tmp/ig-restoration/after/4-Connections-375.png).

## Regression findings and corrections

| Observed issue | Cause at the authenticated boundary | Correction |
|---|---|---|
| Sparse Creator overview despite measured totals | The authenticated branch bypassed original visual components and the provider adapter supplied period summaries without compatible daily observations | Keep demo data separate. Use authorized daily values, previous-period series, population distributions, format and metric rankings, hourly activity, sortable lifetime posts and original recommendations. |
| Posts hidden on short windows or stale after updates | Old pages ended traversal early. Account incremental lookback also limited lifetime media refresh. | Traverse provider cursors independently of age. Refresh each retained post while preserving the worker cap. Content and posting start at 60 days. |
| A rejected follower activity request could suppress reach | Combined calls crossed the follower series history limit | Isolate reach from follower activity, cap the latter and preserve nulls. |
| Hard to find permissions | The editor preceded the preferences in source order. CSS already moved the preferences to the top visually, as the earlier screenshot shows. Settings lacked direct links. | Show switches first, link permissions, blocking and visibility, separate connected and unconnected previews and explain paused commercial use. Connected Brand owners can request follower-count permission. Creators can reject, approve or revoke it in Sharing. Browser testing found a non-submitting save control and verified its correction. |
| Commercial Collaborations stayed in a loading state | Concurrent panels shared React keys. Focus changes also restarted requests for a disabled commercial projection. | Distinguish sibling keys. Skip that projection refresh while disclosure is disabled. All six commercial accounts passed on retest. This combined correction does not isolate which factor caused each prior stall. |
| Desktop values broke across lines | A legacy 46px inset consumed the space under each icon | Remove that inset, size values to the card and use three columns at intermediate widths. Tested down to 320px. |
| Commercial progress difficult to compare | Agreement rows alone offered no common visual comparison | Add a metric selector and progress bars linking to agreement details, shared by Brand and Agent. Keep money and attributed outcomes separate. |

## Earlier scope and verification

The historical scope column records 43 operational and 7 restored entries within the stated current and inherited scope, 19 externally limited entries, and three owner restrictions. This classification does not count untested nested states as passing. The release gate stays closed even with an approved preference. The first 375px viewport now shows six actual measurements where the before capture showed a banner and a large diagnostics panel. Additional fixture-free charts are below the fold.

The earlier run passed 920 of 920 tests, including all 910 baseline cases, eight analytics cases and two decision-policy cases. Standalone TypeScript and the optimized Next build passed, including generation of 17 static pages. The final F01 isolation check covered 940 files including 876 static and screenshot files. Current evidence reflects internal operation, not certification for external processing.

## Recovery

The full private [final checkpoint and verification procedure](closure.md#regression-and-recovery) supersedes the partial copies below.

Source copies and SHA-256 manifests are in the local private directory `.tmp/ig-recovery/` under `analytics-before`, `analytics-and-roles` `f02-live-verified` and `f02-period-verified`. The preceding measurement subset is `f02-measurements-930`. They contain selected implementation files, not credentials, a database dump or the entire workspace. Do not replay the installed incremental SQL or restore an earlier tree over newer changes. Private browser evidence is under `.tmp/ig-restoration/`. The 18 before screenshots cover Overview, Settings and Sharing or discovery for the representative of each role. The 264 after screenshots cover every destination at 1440 and 375 on one representative per role. Additional chart captures include hover, touch and comparison states. Screenshots contain internal account information and must remain private.

Run `node scripts/f02-evidence-check.mjs` to check the saved route, viewport, screenshot dimensions, expansion, preference and interactive evidence. [Surface totals](surface-totals.json) contain aggregate counts only. The register can be regenerated with `node scripts/f02-register.mjs` after running the browser harnesses from the project root. Preserve the private JSON inputs first. The route runner skips passes unless given an explicit `--page=...` argument. Always use an isolated loopback build, the approved internal identities and the protected server environment. See verification notes for remaining checks.

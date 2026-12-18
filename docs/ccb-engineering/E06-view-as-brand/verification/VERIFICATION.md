# E06 verification

## Results

- Full workspace regression passed **583/583**, including **580 baseline tests** and **3 focused E06 tests**.
- Chromium passed **42 checks** at 1440 px and 375 px in development. The same **42 checks** passed against the optimized build, with screenshots from that run.
- Non-incremental TypeScript and optimized webpack build passed. The build used permitted downloads for the existing Geist fonts.
- The optimized workspace, Brand access, public portfolio and media-kit routes returned HTTP 200. The development-only demo Admin and legacy Admin redirect returned the expected HTTP 404 on the optimized server.
- The website's **189 passing tests** are the previously verified baseline.

## Scenario evidence

- **1–8 · Identity.** Focused tests allow the current owner and deny foreign profile IDs, Brand role, mismatched actor, inactive account, unsupported context and expired session. Browser switches workspaces and logs out while the preview is open. The hypothetical result has no actor or organization credential.
- **9–16 · Parity.** Compare structured actual and preview profile output for unconnected and accepted E02 relationships. Chromium compares the shared portfolio and reputation markup after removing only action controls. The tests distinguish unavailable and zero-valued data, and a published profile edit updates both paths.
- **17–28 · C14 and private data.** A measured zero-net-growth fixture checks the shared metric, an unshared follower total, and dependent B05 detail after revocation. Serialize the owner-preview projection to assert private growth, experiments, recommendations, diagnostics, messages, unpublished contacts and evaluation detail are absent. Chromium toggles the existing Selected completed collaborations field and publishes its grant, then revokes it without republishing. Actual and preview render the same result.
- **29–36 · E04 and E05.** Both paths return the same rating, count, distribution and published review cards. A pending one-star review contributes nothing. E05's controlled authorized restriction/reversal removes and restores the published review. A social profile restriction denies both profile paths. A real pair block affects the real Brand only. The generic preview neither selects nor exposes that pair.
- **37–45 · Read-only.** The browser checks disabled illustrative actions and byte-equivalent local storage and commercial records before/after mode switches and a click. Focused tests invoke real Brand connection, messaging, invitation, report and review boundaries from the Creator session and verify denial. No hypothetical identity or preview domain event is produced.
- **46–56 · Lifecycle and regression.** Mode changes and existing editor navigation use the shared profile projection. Tests and browser workflows cover grant and restriction invalidation, unpublished/empty and missing measurements, account switch and reload, original Brand profile entry points and the existing workspace suite. The separate production website's 189 passing tests remain historical.

## Chromium workflows

- Enter from My Portfolio, switch both modes, exit, return and use the existing C14 sharing navigation.
- Capture the actual eligible Brand drawer and corresponding Creator preview in both modes. Compare the document and reputation markup rather than image similarity.
- Grant and revoke the C14 selected-completed-collaborations metric from the real owner editor. This C13-derived count has canonical local evidence. The isolated C01 fixture covers dated Instagram-derived metrics and dependent outputs.
- Update the same-origin policy using audited E05 model fixtures. Compare removed review details in both views, restore the rating and hide the profile during an active social restriction.
- Confirm mode switches and disabled controls do not persist Brand or business operations. Check logout and reload remove the active preview.

Screenshots — [desktop](connected-1440.png) · [mobile](connected-375.png).

## Benchmarks

[Domain measurements](benchmark.json) use 100, 1,000 and 10,000 relevant synthetic canonical profiles, collaboration/evidence rows, review receipts and moderation inputs with 5% of the review rows assigned to the selected Creator. The benchmark measures seven observations following two warmups, reports median and nearest-rank p95, and covers lookup preparation, direct profile retrieval, both actual and preview modes, C14, E04 summary, E05 checks, mode switching and revoke/regenerate.

The 10,000-record run prepared its profile and reputation indexes in **22.12 ms median** and **25.89 ms p95**. Actual read and preview construction took **1.31–1.61 ms median** across the two modes. Immediate revocation and regeneration took **1.26 ms median**. The environment was Windows x64, Node 24.12.0 and Intel Core i5-1155G7. Shared C14 permission evaluation and relevant selection dominate each projection. Prepared reputation summaries and effective restriction checks use indexed lookups. C14 selected-collaboration projection performs one bounded scan of the source list when selected IDs exist and keeps only matching records. Mode changes do not write persistent state.

[Chromium samples](browser-modes.json) measure eight selection-dispatch and forced-layout spans per width on the controlled shared profile. The optimized run measured 1440 px at 1.25 ms median and 1.90 ms p95 and 375 px at 1.20 ms median and 1.90 ms p95. Samples include UI update and layout work on the test host, with no network or production database measurement.

## Reproduction

Run `node --test tests/view-as-brand.test.mjs`, `node --test tests/*.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit --incremental false` and `node scripts/benchmark-view-as-brand.mjs`. Point `CCB_BRAND_DASHBOARD_URL` to the local development or optimized server, then run `node scripts/verify-view-as-brand-browser.mjs`. Each Chromium run uses a fresh browser profile.

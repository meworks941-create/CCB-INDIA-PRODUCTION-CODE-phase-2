# E07 verification

## Workspace and build

The full workspace run passed **661 of 661 tests**, with zero failures, skips, cancellations or todos. This includes all 583 prior tests and 78 E07 tests. The E07-only run passed all 78. Standalone TypeScript and Next route-type generation passed. The controlled optimized webpack build compiled in 19.9 seconds and completed TypeScript, prerendering and trace collection. It retrieved the project's existing Google Fonts during compilation.

Local development policy validation passed. Commercial release validation exited with the expected owner-approval error. The 189 website tests are a previously verified baseline from E01. Work and execution for E07 stayed in the Creator–Brand application.

| Optimized fixture URL | Result |
|---|---|
| `/`, `/brand-access` | HTTP 200 |
| `/portfolio/askwealthcrafter`, `/media-kit/askwealthcrafter` | HTTP 200, with current disclosure and access evaluated in the client |
| `/demo-admin`, `/zadmin/trust-access` | HTTP 404, as expected outside development |

## Scenario evidence

| Coverage | Evidence and scope |
|---|---|
| Registry and deployment configuration | 49 parameterized tests vary each of the 28 Creator and 21 Brand rows. Each checks all of its registered surface mappings, the workspace summary, denial before operation dispatch and allowed Pro dispatch. Eight invalid-policy tests cover missing, extra, cross-workspace, protected, mistyped and dependency-invalid entries. Source-to-component references are in the allocation matrix. |
| Release isolation | A separate process loads the ordinary production configuration. Commercial features report policy unavailable. The commercial validation command rejects deployment while approval is pending. |
| Owner and subscription state | Eleven boundary cases cover inclusive start, exclusive end, pending/Free, active, scheduled cancellation, suspension, revocation, expiry and unknown. Invalid plans, periods and owner mismatches deny access. A multi-employee fixture composes real E01 membership rules with two organization subscriptions and revocation. |
| Guarded commands | The B07 test changes one Brand Boolean, creates a real draft through the guarded service and rejects cross-owner and stale commands. C15 tests call generation and export after expiry and with a foreign owner. Existing C15 tests cover numerical calculation, sharing and sanitation. |
| A · Creator workflow | Direct Reports access is locked on the controlled Free plan. A Pro activation opens the actual C15 report workspace. Expiration clears its subtree. Safety report history and accepted work remain available. |
| B · Brand workflow | Controlled Free denies the campaign page and global create action. Pro opens the campaign summary and composer. Subscription management resolves organization-owned state. |
| C · One-entry change | The variant changes only Brand `FUN-025.free`. Campaign navigation and the direct Campaigns page unlock. A real draft can be saved under the variant after Pro expires. The controlled configuration denies the same submission. |
| D · Expiration | An open report crosses its actual end instant. The fixture records one expiration event. Browser history cannot restore the report. In a separate check, a prepared campaign form is submitted after the fixture state changes and before the UI receives its change notification. The persisted record count proves whether the command ran. |
| E · Existing agreements | Chromium starts a real B11 agreement after Creator expiry. Brand Content Approvals can read its agreement. A domain integration test exercises agreed work, Creator submission and exact-version review, then checks that the original agreement snapshot is intact. |
| F · Privacy and moderation | Current C14 revocation removes the shared measurement on the next projection. A directional E02 block and E05 social restriction each independently close the published profile for Pro. E01–E06 regression tests exercise their original resource-level predicates. |
| G · Owner isolation | Switching from the paid FinEdge organization to UrbanLeaf returns Free. Switching back restores the correct Pro state. Owner-scoped commands reject foreign and revoked principals. |
| H · Preview | The owner selects hypothetical Free and Pro using the E06 read path. Equivalent actual Brand and preview contexts agree on the presence of the eligible metric. Preview actions stay disabled, and Pro cannot recover revoked sharing. |
| Events and retained data | Transition replay returns the same revision and stable event IDs. Conflicting updates throw before success. Local events contain no payment confirmation. Mutation and historical-copy tests preserve canonical records and require current authorization. |

The 49 per-allocation tests exercise the shared dispatch, route-index and summary contracts. Consumer-specific integration tests and Chromium runs cover the high-risk cases listed above. Only these observed workflows are claimed as browser evidence.

## Chromium and rendering

Across desktop (1440 px) and mobile (375 px), the controlled development build passed 70 checks, the one-entry development variant passed 68 and the optimized controlled build passed 70. Those 208 assertions repeat the workflows across builds and widths. The two extra checks in each controlled run cover removal of the open campaign composer after expiry, once per width. All three runs passed the overflow, JavaScript-error and external-request assertions. The variant persisted the draft after expiry with `brandFeatures['FUN-025'].free` enabled.

Some earlier development attempts timed out during navigation or waiting for a control. The harness now waits for the selected workspace to reach local persistence before reloading it. The totals above count only complete runs. [Controlled development samples](dev/verification/render.json)

Each width has seven measured fixture activations. The optimized median was 12.1 ms on desktop and 17.5 ms on mobile. The observed p95 was 73.7 ms and 66.0 ms respectively. With seven samples per width, the reported p95 is the slowest observation. [Optimized samples](optimized/verification/render.json) · [One-entry variant samples](variant/verification/render.json)

## Benchmark

Node v24.12.0 measured 100, 1,000 and 10,000 fictional owners, with three warm-ups and 25 measured repetitions. Setup is measured separately. At 10,000 owners, index preparation took 6.16 ms median and 11.46 ms p95. A batch of 10,000 single-feature decisions took 5.67 ms median and 9.57 ms p95. One hundred workspace projections took 2.79 ms median and 4.08 ms p95. The artifact also contains configuration validation, plan resolution, lookup, repeated guarded work, batch authorization and lifecycle timings. [Full benchmark results](benchmark.json)

Decision and current-owner lookup are O(1) with an indexed owner source. Initializing the catalog and projecting a workspace cost O(F + D) and O(F), respectively, for F features and D dependency edges. An owner index costs O(N) time and memory. A batch of N independent decisions costs O(N). The local adapter reads one current head and stages a bounded event batch per committed revision. These benchmarks measure local JavaScript work. Browser interaction timing also includes React, scheduling and test-driver round trips.

## Reproduction

Run from `C:/ccb-india-main/project` using the installed dependencies.

```powershell
node scripts/validate-entitlements.mjs
node --test tests/entitlements.test.mjs
node --test tests/*.test.mjs
node node_modules/next/dist/bin/next typegen
node node_modules/typescript/bin/tsc --noEmit --incremental false
node scripts/benchmark-entitlements.mjs
```

For the controlled dev run, set `NEXT_PUBLIC_CCB_E07_FIXTURE=controlled`, then start `next dev --webpack` on loopback. In a second shell set `CCB_BRAND_DASHBOARD_URL` to that server and `CCB_E07_RUN=dev`, and run `node scripts/verify-entitlements-browser.mjs`. For the one-entry comparison, start another dev server with `NEXT_PUBLIC_CCB_E07_FIXTURE=variant` and run the same script with `CCB_E07_RUN=variant`. For optimized verification, build with the controlled fixture, serve it with `next start` and use `CCB_E07_RUN=optimized`. The harness uses an isolated Chromium profile, checks desktop and mobile viewport widths, and fails on uncaught browser errors or external HTTP requests.

Screenshots show the Creator subscription page and the final privacy-limited profile preview. [Desktop subscription](optimized/verification/creator-pro-1440.png) · [Mobile subscription](optimized/verification/creator-pro-375.png) · [Desktop profile preview](optimized/verification/preview-1440.png) · [Mobile profile preview](optimized/verification/preview-375.png)

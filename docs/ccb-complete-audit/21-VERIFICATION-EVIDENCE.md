# Verification evidence

## Environment

- Project path: `C:\ccb-india-main\project`.
- Node: v24.12.0.
- Corepack: 0.34.5.
- Pinned pnpm: 12.3.4.
- Installation: `corepack.cmd pnpm install --frozen-lockfile`, passed, 377 packages. Sandbox network restriction required approved escalation.

## Checks

- TypeScript: `corepack.cmd pnpm exec tsc --noEmit`, exit 0, no output.
- Build: `corepack.cmd pnpm build`, passed after network-enabled font retrieval. Next reports static routes `/`, `/ _not-found`, dynamic `/portfolio/[handle]`, `/media-kit/[handle]` (actual output omits the space in not-found route).
- Dev: `corepack.cmd pnpm dev --hostname 127.0.0.1`, server ready at `http://127.0.0.1:3000`.
- HTTP: development logs recorded GET `/portfolio/anil` 200, `/media-kit/anil` 200, `/` 200. Home body title is `CCB India | Creator & Brand Intelligence` and contains Creator and Brand text.
- Finance seed calculation: `campaign-1`, “Money habits that stick”, budget ₹85,000, two application rows both `Under review`, confirmed commitment ₹0 and uncommitted budget ₹85,000 under the current status allowlist.
- Browser: unavailable. The Computer Use tool reported it had been stopped by physical Escape and instructed no further UI actions. The separate browser host also reported unavailable. Therefore role switching, view rendering, responsive breakpoints and form behavior remain unverified.
- At the original audit baseline, no test files were identified and no unified test/lint scripts were configured. Later feature increments added module-level tests; C13 evidence is recorded below. There is still no unified lint script.

## Warnings / limitations

Dev mode repeatedly failed to reach Google Fonts and fell back. Production build succeeded when external font retrieval was allowed. No API integration, production data, account login, or actual Meta permissions were tested. HTTP 200 confirms server response, not successful client hydration or complete interaction.

## C13 incremental verification (2026-12-09)

- Focused C13: `node --test tests/collaborations.test.mjs` — 21 passed, 0 failed.
- Full application suite: `node --test tests/*.test.mjs` — 271 passed, 0 failed; 250 existing tests plus the 21 C13 tests.
- TypeScript: `node node_modules/typescript/bin/tsc --noEmit --pretty false` — exit code 0, no diagnostics.
- Development HTTP: the running local Next.js server served `http://localhost:3000` with HTTP 200. C13 source compiled. This does not establish client hydration or interactive Creator/Brand workflow success.
- Production build: one attempt, `node node_modules/next/dist/bin/next build`, failed while the restricted environment could not retrieve the existing Geist and Geist Mono Google Fonts referenced by `app/layout.tsx`. No repeated retry or global font configuration change was made.
- Browser verification: not completed. The computer-use browser host reported unavailable; the only open Chrome window was minimized. Creator/Brand switching, forms, persistence reload, responsive layout and screenshots remain unverified.
- The direct Node test command emits `MODULE_TYPELESS_PACKAGE_JSON` warnings for the project's existing TypeScript ESM imports. The global package module format was not modified.
- No benchmark was rerun. C13 graph validation includes a 500-node controlled chain test.

## C14 portfolio verification (2026-12-09)

Focused C14 suite 17/17. Full suite 288/288. TypeScript exit zero. Headless Chromium 31/31 on localhost, including 375 px and 1440 px. Chromium generated a six-page PDF and all pages were visually inspected. Production build failed on the existing offline Google Fonts retrieval. See [commands, limits and screenshots](../ccb-engineering/C14-portfolio/VERIFICATION.md).

## B10 invitations, negotiations and agreements (2026-12-10)

- B10 focused: `node --test tests/negotiation.test.mjs` — 12/12 pass (eleven B10 domain cases plus one C13 10,000-interval stress case). B10+C13 focused: 33/33 pass.
- Full suite: `node --test tests/*.test.mjs` — 487/487 pass, preserving the 475-test B10 takeover baseline; no previous assertions were removed or weakened.
- TypeScript: `node node_modules/typescript/bin/tsc --noEmit` — exit 0, no diagnostics.
- B10 headless Chromium: `node scripts/verify-negotiation-browser.mjs` — 58 checks pass across 1440 px and 375 px. Covers B02 discovery invite, missing required commercial input, Creator accept/decline and availability-confirmation gating, B09 existing collaboration handoff, exact offer/counteroffer and revision history, dual acceptance, budget-blocked agreement, B01 summary, reload, owner switching, C14 unpublication, keyboard focus/labels, document overflow, browser errors and unexpected outbound HTTP.
- Current B01–B09 browser regressions: 410 checks pass (B01 25, B02 46, B03 42, B04 52, B05 58, B06 61, B07 31, B08 46, B09 49). B02's previous test selected Rahul, who is pre-saved in the seeded FinEdge account; the fixture now uses initially-unsaved Sana and asserts unsaved → saved and persistence, preserving the behavior check.
- Benchmarks: `npm.cmd run bench:negotiations` completed 36 measurements at 100/1,000/10,000 records. Preparation, warm repetitions, medians and p95 are in [B10 benchmark evidence](../ccb-engineering/B10-invitations-negotiations-agreements/verification/BENCHMARKS.md); correctness checks assert unique agreement totals and replacement headroom before timing.
- Screenshots: [desktop](../ccb-engineering/B10-invitations-negotiations-agreements/verification/negotiations-desktop.png) and [mobile](../ccb-engineering/B10-invitations-negotiations-agreements/verification/negotiations-mobile.png). Browser harness reported no JavaScript exceptions, console errors or unexpected outbound requests.
- No project lint script is configured. The existing Google Fonts production-build failure was not retried. Local browser storage/role projections are not server authorization or concurrency evidence. The full 58-fixture coverage, limitations, numerical results and environment are in [B10 verification](../ccb-engineering/B10-invitations-negotiations-agreements/verification/VERIFICATION.md).

## B11 execution and content approvals (2026-12-10)

- 493 automated cases pass, preserving the 487 baseline. B11 adds six focused cases. The combined B11, B10, C13 and C15 run passed 43 cases. TypeScript exited with no diagnostics.
- B11 passed 86 Chromium checks at 1440 and 375 px. B01–B10 passed 468 combined regression checks. The Creator C15 browser regression passed 31 checks and printed three pages.
- The B11 benchmark completed 36 timed warm operations and three preparations at 100, 1,000 and 10,000 records. [Measured timings](../ccb-engineering/B11-campaign-execution/verification/BENCHMARKS.md)
- The full fixture ledger distinguishes browser workflow results from domain checks for stale review, permission revocation and qualified observations. [Verification and screenshots](../ccb-engineering/B11-campaign-execution/verification/VERIFICATION.md)

## E01 shared platform extension

E01 passed 544 workspace tests (493 baseline plus 51 focused), 189 website tests, workspace TypeScript and 248 Chromium checks in the Creator, Brand and demo Admin workspaces. [Verification evidence](../ccb-engineering/E01-trust-access/verification/VERIFICATION.md). [E01 implementation](../ccb-engineering/E01-trust-access/README.md)


### E02 local implementation

E02 has 21 focused tests, 565 passing workspace tests and six desktop/mobile Chromium workflows. See the scenario mapping, screenshots and repeated benchmark measurements. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

E03 evidence includes the automated suite, desktop and mobile Chromium workflows, optimized build, synthetic retrieval measurements and scenario mapping. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

E04 includes mathematical fixtures, controlled browser workflows, full regression tests, release verification and domain scalability measurements. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

E05 verification covers case authorization, enforcement, E04 recalculation, commercial preservation and E01 approval, with desktop and mobile evidence. [Engineering package](../ccb-engineering/E05-moderation/README.md)


### E06 local implementation

E06 compares structured actual and preview projections, reading only authorized data after C14 revocation and E05 restriction. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

# E05 verification

## Results

- Workspace regression passed **580/580**, including all **576 baseline tests**. Focused E05 tests passed **4/4**.
- TypeScript passed. The optimized webpack build passed with the existing Geist and Geist Mono assets available to the build.
- Development Chromium passed **78 checks** at **1440 px** and **375 px**. The optimized-build participant smoke passed **22 checks** across both widths.
- The workspace, Brand access, portfolio and media-kit returned **HTTP 200** on the optimized server. Demo Admin returned **200** in development and the expected **404** on the optimized server. The legacy Admin redirect also returned **404** on the optimized server.
- The separate website's **189 tests** are its previously verified baseline.

The selected-message test used two private messages and returned exactly one case excerpt. The unrelated message did not appear in the queue, case details or evidence panel. Open and reverse decisions preserved the original evidence and business records. For the one-review fixture, E04 moved from count 1, sum 5, average 5.0 and a 100% five-star share to count 0, sum 0, no established average and zero bins. Reversal restored the original values without modifying the source review.

## Scenario mapping

- **1–16.** Creator and Brand submit through canonical profile and collaboration paths. The adapter test resolves exact E03 message and E04 published review references, rejects unrelated evidence, preserves Unicode and supports historical selection after blocking. Model fixtures reject invalid kind, mismatched proof, invalid category, whitespace and oversized content. Chromium enters oversize text and submits literal markup.
- **17–26.** Model tests verify original receipt retry, conflicting reuse, duplicate open incident, distinct incidents and unchanged success-event cardinality. Adapter tests reject attachment manipulation and retrieve one exact message after bilateral history became unavailable. The authorized evidence record contains the selected source and no other message.
- **27–36.** The safe reporter projection excludes internal notes and evidence. Participant and reviewer lookup tests verify owner/tenant, actor and session scope. Chromium checks independent cases on account switching and a blocked pair remains absent from ordinary profile access. Notification-eligible status events contain no evidence or reporter identity.
- **37–52.** Reviewer-only queue, selected detail, assignment, information request and response, notes, dismiss, resolve, reopen and withdrawal are tested. Tests verify stale and invalid transitions, authorized logout behavior, deterministic ordering and pagination. Chromium exercises an information request and response through both workspaces.
- **53–65.** Multiple reports alone impose no restriction. Tests cover warnings, explicit moderation, social decisions, independent restrictions and single-action reversal. Stale send and connection mutations reject with a live policy check. Existing E01 approval and relationship state remain independent. Expiry is outside the local policy, which uses manual reversal.
- **66–76.** A canonical published E04 review is restricted and reversed. Exact count, sum, mean, five bins, text preservation and isolation are checked. Only published evidence qualifies for review enforcement. E04 double-blind confidentiality is separately exercised by its preserved regression tests. B05 measured algorithms use no moderation rating input.
- **77–88.** Commercial fixture bytes stay unchanged through submission, decisions and reversal. Verify audit attribution, selected evidence read, stale reviewer rejection and stable event IDs. Chromium runs E01 request approval through the same Trust & Access workspace. The separate website test count carries forward.

## Chromium and routes

The development harness covers the eight requested workflows using real participant and demo reviewer controls, controlled E02/E03 records, a bilateral E04 review generated from B11 completion, and an existing B10/B11 collaboration. It inspects a single message from a two-message conversation, records a request and response, applies and reverses E04 and social restrictions, checks existing agreements, changes accounts and approves a Brand request through E01. The domain suite probes stale reviewer and messaging operations directly. The optimized harness covers participant reporting, reputation and messaging entry points, account isolation, and the expected production-build Admin route boundary. Demo Admin remains development-only, so reviewer workflows run against the development server.

Screenshots ? [desktop reporter history](reporter-1440.png), [mobile reporter history](reporter-375.png), [desktop case-scoped evidence](reviewer-evidence-1440.png), [mobile case-scoped evidence](reviewer-evidence-375.png), [optimized desktop](release-reporter-1440.png) and [optimized mobile](release-reporter-375.png).

## Benchmark methods

[Domain measurements](benchmark.json) cover 100, 1,000, 10,000 and 100,000 reports. The fixture mixes many unrelated organizations, repeated targets, one or three pieces of evidence, four case statuses, applied and released restrictions and separate valid review histories. Timings use seven samples after two warmups and report median and nearest-rank p95. The isolated 100,000-report fixture has approximately 170,000 derived events and is never loaded into browser storage.

Preparation is linear in the journal length, plus construction of hash indexes. The first queue order costs O(N log N) and is cached between changes to case membership. Filter evaluation is O(N), with at most ten summaries returned. Case, idempotency and active restriction lookups use expected O(1) map access. Status counts are maintained when state changes. Evidence returns at most three selected rows, and audit history slices the requested page. Reputation recalculation scans eligible reviews once, independently from the queue. Whole-journal serialization and validated hydration dominate larger local writes. Measurements describe this process and browser only.

On Windows x64 with Node 24.12.0 and an Intel i5-1155G7, cold replay for 100,000 reports and 170,241 derived events took 2,208.69 ms median and 2,849.02 ms p95. The warm filtered queue took 5.65 ms median and active restriction lookup took 0.0003444 ms. E04 recalculation across 100,000 reviews took 73.69 ms median. Local journal serialization and parsing are reported separately in the JSON.

[Development browser storage](browser-storage.json) and [optimized browser storage](release-browser-storage.json) report twelve measured writes, reads and JSON parses after three warmups. These small records reflect the browser verification cases and avoid storing the large synthetic benchmark in the browser.

## Reproduction

Run `node --test tests/moderation.test.mjs`, `node --test tests/*.test.mjs` and `node node_modules/typescript/bin/tsc --noEmit --incremental false`. Run `node scripts/benchmark-moderation.mjs` to reproduce domain timings. Set `CCB_BRAND_DASHBOARD_URL` to the local development server and run `node scripts/verify-moderation-browser.mjs`. Set `CCB_E05_RELEASE=1` for the optimized-build participant flow. The harness uses a separate fictional browser profile.

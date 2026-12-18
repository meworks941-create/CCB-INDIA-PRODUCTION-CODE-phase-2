# C08 growth planner and weekly plan

## Targeted correction evidence for C18

The original goal calculations and suggestion ranking remain in use. The weekly workspace now sends ranked candidates to the C08 constraint scheduler, including candidates without a placement. C13 owns working intervals, exceptions, buffers, commitments and workload limits.

| Original finding | Resolution | Evidence |
| --- | --- | --- |
| Dependency ordering | Topological scheduling checks owner and plan, rejects invalid prerequisites, blocks cycles and distinguishes actual completion from a proposed finish. | A1–A3, A8 and A12 |
| Time conflicts | C13 supplies available intervals after commitments and exceptions. Adjacency is allowed. Newly invalid locked times stay visible for review. | A4, A7, A9 and A12 |
| Workload limits | Daily and weekly budgets deduct unique reserved workload. Verified placement requires exact hours and any needed workload limits. | A5–A7, A10 and daylight-saving regression |
| Incomplete schedules and replanning | Changes preserve completed and locked work and explain unplaced tasks. A second pass checks proposed placements. | A9–A12 and Chromium |
| Eligible content selection | Owner-scoped choices display availability and support format/search filters, saved references, revalidation and removal. | A11 and Chromium |

At the checkpoint, 48 tests passed across 12 new C08 constraint cases, 15 existing planner cases and 21 C13 regressions. TypeScript and 17 Chromium checks passed, including reload, content eligibility changes, locked time and 1440 px and 375 px layouts. No historical assertion required adjustment. [Desktop picker](verification/c08-picker-desktop.png) · [Mobile picker](verification/c08-picker-mobile.png)

Graph indexing is expected O(V + E), with O(V log V) priority ordering and a seven-day free-interval search. The scheduler reserves time and capacity incrementally. Independent validation sorts placements and checks overlap and applicable budgets. Missing placement is not a proof of global infeasibility. C13 converts local dates to instants and apportions overnight workload.

## Original implementation

The demonstration implementation is available in Reports → Growth & experiments. It supports follower goals with validated whole-number targets and future dates, editing while active, a preserved baseline, progress, required weekly pace, feasibility and a bounded 30-day outlook when dated history is sufficient. The account's supplied 1,794-follower snapshot is undated. It can serve as the displayed starting count; current progress, required pace and urgency are suppressed until a dated observation is available. Fictional accounts reuse C07 examples and are kept separate by account.

Completed status requires a compatible dated count at or above the target on or before the deadline. A stored completion date remains completed after a later decline. The demonstration data has no mechanism for new measured Instagram observations, so live completion and late-arrival workflows remain unverified.

## Weekly planning

Weekly plans are generated on demand using the creator's current goal and, when available, C07 weekly momentum. A slower recent median can trigger a personalized review. Other candidates are general planning or baseline-building activities. Ranking uses the specified 35/30/20/15 relevance, opportunity, evidence and effort weights. Candidate ordering is deterministic, followed by effort and identifier. Dates span the remaining days of the local week. Completed actions survive an explicit plan update, and checkboxes can be reopened.

The evidence adapters use C04's fixed-age content cohort and actionable format patterns, C03's comparable save/share-per-reach cohort changes, and C05's supported-both local-time recommendation and covered publishing frequency. Each adapter checks the account and suppresses ineligible data. The demonstration selector exposes separate C03, C04 and C05 fictional accounts; they are not mixed with the follower examples or the measured account. The bundled C04 example does not clear the format strength threshold, so it produces no format recommendation. A controlled fixture verifies the eligible adapter path.

The measured-account path now constructs the same C03–C05 legacy profiles used by the analytics views, runs their engines and passes eligible findings into plan generation. The supplied profile has no dated media observations, posting times or hourly audience activity, so these engines correctly produce no eligible personalized actions for this account. The C03 period comparison also supports a profile-review candidate when compatible visits per reached account decline. This is descriptive and does not establish a conversion funnel. More action families, full creator preferences, conflict and dependency handling, and comprehensive evidence and browser scenarios remain incomplete. The frequency candidate requires an explicitly declared target; a C05 default alone is not treated as the creator's goal. Growth momentum is excluded when the latest observation is older than two days.

## Persistence and validation

Goals and plans are stored in the existing versioned field within the professional demonstration state, which the app saves to browser localStorage. Existing goals and personal actions remain available in the Earlier goals and personal actions section. Invalid planner records, duplicate goal or plan keys, invalid weekly dates and unknown or duplicate action identifiers are filtered on read. Saving is browser-local, and errors use the existing workspace notification.

When the planner is open in multiple tabs, it listens for workspace storage events and reads the latest saved planner before a modification. A sequential two-tab completion change was observed in Chrome. The shared workspace still serializes the entire demo state and simultaneous updates are not transactional; stale writes can conflict, including with unrelated workspace state. Cross-device synchronization, authenticated ownership and server-side access control are unavailable. Provider-derived baselines and completion history need a production retention review. Example account labels are not authorization.

## Verification

The previous baseline was 196 tests. The current suite has 200 passing tests, including 15 planner tests. TypeScript and the production build pass. The project has no lint script or configured integration-test command. The isolated headless Chrome run passed 20 checks, covering creation, editing, completion, reopening, refresh, source separation, engagement and timing examples, an insufficient-content example, keyboard activation of an action, repeated plan updates preserving completion, sequential two-tab propagation, six viewport widths and console errors. It used a temporary browser profile. Content recommendations with a positive eligible fixture, keyboard-only goal creation, simultaneous tab writes, malformed browser storage recovery and week rollover were not verified in the browser.

The measured-account adapter plus plan generation was timed after five warmups on Windows x64 with Node 24.12.0. The median of 50 runs was 0.334 ms, maximum 1.776 ms. This excludes rendering, storage and network. The tested browser flow generated no outbound requests.

## Acceptance checklist

- Goal creation, editing, follower progress, expiry and safe handling of the undated snapshot: implemented; completion against newly collected measured data is unavailable.
- Follower pace, thresholds, 30-day projection bound and growth urgency: implemented for eligible dated history; only follower stock goals have a canonical compatible baseline in the supplied account.
- Content format, engagement, profile-activity, posting timing and consistency candidates: implemented with compatible input gates. Controlled fixtures exercise the eligible content and profile paths. The current measured account does not supply eligible dated observations.
- Ranking and scheduling: deterministic bounded ranking, duplicate-group suppression and available days implemented. Fine-grained dependency and conflict policies and explicit creator capacity constraints remain incomplete.
- Demo persistence, refresh, repeated updates, malformed planner records and week keys: implemented, with partial pure-function coverage and one sequential two-tab check. Simultaneous updates and complete malformed JSON recovery are not verified.
- UI and responsive display: shared insight kit and palette reused; 320–1440 px overflow checks and screenshot inspection completed. Complete keyboard-only navigation and screen-reader verification remain outstanding.
- Regression and build: 200 tests, TypeScript and production build passed. There is no configured lint or separate integration suite.
- Privacy and production authorization: no new credentials or provider calls; account identifiers in the frontend are not production authorization. Authenticated identity, RLS, server enforcement and production concurrency remain deferred.

Recommendation: C08 remains in progress. Full creator preference and conflict handling and the unverified browser scenarios are implementation and verification gaps, rather than infrastructure blockers. The missing measured history limits personalized suggestions in this demonstration but does not prevent testing those paths with controlled fixtures.

Desktop and mobile screenshots were visually inspected. Action text was increased after the first mobile inspection. [Desktop](screenshots/planner-1440.png) · [Mobile](screenshots/planner-375.png).

Production integration remains deferred: authenticated creator identity, Supabase persistence, migrations, RLS, server-side authorization, transaction-safe idempotency and concurrency, live Instagram validation and production security testing. The existing 60-day analytics retention policy is preserved. No new dependencies or external services were added.

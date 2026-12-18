# B07 Verification

**Browser follow-up during B08.** 31 local Chromium checks passed, with captures at 1440 and 375 px. This run supersedes the earlier startup limitation recorded below. [Verification evidence](../B08-campaign-planning/VERIFICATION.md#browser-evidence)

## Automated checks

| Check | Result |
|---|---|
| B07 focused domain suite | 16/16 passing. |
| Full existing automated suite | 460/460 passing, including all 444 tests in the takeover baseline and 16 B07 tests. |
| TypeScript | `node_modules/.bin/tsc.cmd --noEmit` passed. |
| Lint | No repository lint script is configured in `package.json`. |
| Campaign benchmark | 100, 1,000 and 10,000 record scenarios completed; measured values are recorded in the [B07 implementation overview](README.md#complexity-and-measured-benchmark). |
| Chromium B07 browser flow | Attempted; Chromium failed before the first interaction because the GPU persistent cache could not be opened while another process held it. Zero browser assertions passed; no screenshot was generated. |
| B06 Chromium verification | Still pending; the previously documented same local browser limitation remains. |
| Production build | Not rerun. The existing Google Fonts network fetch failure is already known. The development server log during prior verification recorded `GET /` as 200 while Geist font fetches fell back, but this is not browser interaction evidence. |

Run commands from `project/`:

```powershell
node --test tests/campaign-management.test.mjs
node --test tests/*.test.mjs
.\node_modules\.bin\tsc.cmd --noEmit
node scripts/benchmark-campaign-management.mjs
```

The Node test loader reports its existing `MODULE_TYPELESS_PACKAGE_JSON` warning for TypeScript modules; tests complete successfully. No extra runtime dependency was added.

## Numerical and behavior fixtures

- Exact money fixture: `12345 + 55 = 12400` minor units (`INR 124.00`); `USD 9.00` remains a separate total. No FX conversion is performed.
- Publication rejects a USD campaign because the current Creator application flow supports INR only.
- Deliverable fixture: 3 planned creator slots × 2 Reels per creator = 6 planned Reels. Four campaign-shortlist memberships do not alter slots or delivery totals.
- Timezone fixture: `2026-12-09T18:30:00Z` resolves to `2026-12-10` in `Asia/Kolkata`. Invalid instant and timezone produce unavailable (`null`); `2026-02-29` is rejected as an invalid date.
- Revision fixture: a title edit increments campaign revision from 1 to 2 while `requirementsRevision` remains 1; changing a normalized requirement increments it to 2.
- Lifecycle fixture: repeated Open transition is unchanged and idempotent; Draft→Open is readiness-gated; Open→Active succeeds; completion before end date fails; completion on the end date succeeds; completion/cancellation with active dependencies fails.
- Dependency fixture: application-linked material budget or requirement changes are rejected, while a title-only edit preserves the campaign ID and application snapshot.
- Privacy fixture: the Creator projection has no `ownerBrandId`, `totalBudget`, `maximumPerCreator`, `perDeliverableRate` or legacy `budget`. Draft and expired listing are unavailable.
- Ownership fixture: foreign Brand mutations and summaries are excluded; duplicate/conflicting campaign IDs fail closed.
- Atomicity fixture: invalid cross-field save returns the original collection and does not partially mutate the prior campaign object.

## Browser and visual evidence

The B07 Playwright/Chromium harness was invoked to exercise campaign creation, publication, edit/closure and the Creator privacy projection. It failed during Chrome startup with the GPU cache sharing/lock error documented in the task handoff. It did not reach the page, so no responsive, keyboard, persistence/reload or print assertion was verified, and there are no screenshots to review. The local development server had previously logged a root request with status 200 and reported Google Fonts fetch failure/fallback; that server log is not evidence for those browser workflows.

The same local Chromium limitation left B06 browser verification pending. This report does not upgrade its status.

## Engineering self-review

- Domain ownership, normalization, validation, lifecycle, projection and summary logic are separate from React UI state.
- Existing `Campaign`, `Application`, B03 `OpportunityCriteria`, and B06 `CreatorShortlist` contracts are reused; no duplicate campaign, scoring, application or shortlist system was added.
- Public projection is constructed from an allowlist. Brand-owned budget caps and tenant keys are not passed to Creator views.
- Currency totals are partitioned, dates use named-zone calendar semantics, and missing source availability remains distinct from a measured zero.
- Indexed maps and sets avoid nested campaign/application/shortlist scans in the main summary path. The benchmark is synthetic, single-run local evidence, not a production capacity guarantee.
- Invalid operations return without changing canonical arrays. Local storage remains non-transactional and is not a production security boundary.
- No C08 growth planner files were changed. B01–B06 regression tests and the entire suite passed.
- No usable Git metadata is available in the workspace, so no authoritative baseline source diff can be asserted.

## Acceptance state

B07 is implemented and locally verified by automated tests, TypeScript and the benchmark. Browser verification remains incomplete, independent review has not occurred, formal acceptance is not claimed, and production readiness is not claimed. B08 and later increments have not started.

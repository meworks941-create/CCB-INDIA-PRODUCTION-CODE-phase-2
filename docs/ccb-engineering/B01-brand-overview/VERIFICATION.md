# B01 verification

## Results

- **Focused B01 tests:** 15 passed, 0 failed.
- **Full automated suite:** 389 passed, 0 failed (the 374-test takeover baseline remains included, plus 15 B01 tests).
- **TypeScript:** `node_modules/.bin/tsc --noEmit` passed.
- **Chromium:** 25 checks passed using the existing C14-style isolated CDP harness at 1440 px and 375 px. No horizontal overflow, browser JavaScript errors or outbound HTTP requests were observed.
- **Development HTTP:** the existing local Next development server returned HTTP 200.
- **Production build:** not retried. The previously documented Google Fonts fetch barrier remains; no new build failure was introduced or investigated.

The app is a local demonstration workspace. The Brand sample datasets below are controlled existing demo records, not live provider or production tenant data.

## A01–A05 coverage

| Capability | Verification evidence |
|---|---|
| A01 Canonical status aggregation | Exact duplicate IDs count once; conflicting IDs, duplicate creator/campaign relationships, foreign brands, orphans, invalid statuses and incompatible draft/completed campaign stages fail closed. Saved creator IDs and shortlisted applications form one deduplicated, directory-validated set. |
| A02 Deadline classification | Active campaign and confirmed-scope C13 dates distinguish overdue, due today and future dates. Submitted, approved, completed, cancelled and terminal-lifecycle work does not create overdue alerts. Invalid dates and unconfirmed scopes are ignored. |
| A03 Deterministic priority | Fixture confirms overdue → due today → approaching within seven days → review; date, action class and stable ID break ties. Campaign and application action buttons navigate to existing pages. |
| A04 Activity aggregation | Valid application and C13 history records sort by actual instants. Equivalent stage/C13 submit and review events deduplicate. Bad timestamps, unknown events, modified-at values and free-text notes do not appear as activity. |
| A05 Brand-scoped projection | Cross-checks campaign, application, Brand, creator and C13 ownership IDs; rejects ambiguous C13 links. Projection privacy fixture excludes contact, payment, collaboration notes, deliverable descriptions and private event text. Empty supplied sources show zero; missing sources show unavailable. |

## Controlled numerical fixtures

All date fixtures use `2026-12-09` as the Asia/Kolkata business date.

- **A01 canonical states:** 1 active campaign; 4 received applications; 1 unique shortlisted creator; 1 application awaiting decision; 1 accepted; 1 rejected; 0 ongoing collaborations because the accepted record's C13 scope is not confirmed. Two duplicate/conflicting creator-to-campaign rows and foreign/orphan/draft records do not inflate counts.
- **A01 confirmed collaboration:** the same accepted application remains at 0 ongoing when C13 is `awaiting-agreement`; it becomes 1 when its strictly linked workflow is `confirmed`.
- **A02 date fixture:** 2 overdue commitments (one active campaign and one pending C13 deliverable); 4 future deadlines (two active campaign dates and two outstanding scoped deliverables); a due-today campaign and deliverable are classified separately. A submitted-late, approved-late, cancelled-late and completed-lifecycle item create no overdue warning.
- **A03 ordering fixture:** seven actions sort as 3 overdue (two deliverables, then campaign), 1 due-today campaign, 1 approaching campaign, and 2 review decisions. Reversing input row order yields the same projection.
- **A04 event fixture:** 3 activity items remain from the sample: collaboration transition at `2026-12-08T11:00:00Z`, review at `2026-12-08T10:00:00Z`, and submission at `2026-12-07T09:00:00Z`. Duplicate app/C13 events collapse to one each.
- **A05 empty fixture:** 10 summary values are numeric zero with all supplied sources available; campaigns, attention actions and recent activity are empty.

## Existing Brand demo projection

For **FinEdge India**, the controlled local records produce: 2 active campaigns, 2 shortlisted creators, 3 received applications, 2 awaiting a decision, 1 accepted, 0 rejected, 0 ongoing collaborations, 0 pending content reviews, 2 upcoming deadlines and 0 overdue commitments. Three Brand campaigns are shown; no activity is fabricated because the seed records have no timestamped history.

For **UrbanLeaf Studio**, the same source produces: 2 active campaigns, 1 shortlisted creator, 1 received application, 1 awaiting a decision, 0 accepted, 0 rejected, 0 ongoing collaborations, 0 pending content reviews, 2 upcoming deadlines and 0 overdue commitments. The browser also switched between both Brand workspaces and verified that each projection remained scoped.

## Chromium evidence

- [Desktop Brand overview at 1440 px](verification/b01-brand-desktop-1440.png)
- [Mobile Brand overview at 375 px](verification/b01-brand-mobile-375.png)
- [Mobile empty Brand state at 375 px](verification/b01-brand-empty-375.png)
- Browser harness: [verify-brand-dashboard-browser.mjs](../../../scripts/verify-brand-dashboard-browser.mjs)

Checks exercised Brand switching, metric values, campaign and application navigation, empty-state behavior, zero counts, recent-activity emptiness and overflow at desktop and mobile widths. A temporary isolated Chrome profile was used; the empty-state fixture did not modify the user's browser data.

## Engineering assessment and limits

The A01–A05 implementation is a typed, ephemeral read model with indexed aggregation, stable sorting and no duplicate aggregate persistence. Deterministic sort complexity and retained-source requirements are documented in [DATA-ARCHITECTURE.md](./DATA-ARCHITECTURE.md). No dependencies, schema migrations, runtime AI calls, media storage or changes to C08 were introduced.

The local demo uses the Brand display name as a tenant key and localStorage as a demo store. This is not production authorization. Production deployment requires an authenticated immutable Brand tenant ID, server-side ownership/RLS checks, durable canonical business records and indexed tenant-scoped queries. No real Brand provider/account data is connected. B01 remains locally implemented only and is not formally accepted.

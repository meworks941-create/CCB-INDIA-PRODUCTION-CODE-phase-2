# B01 — Brand Overview & Dashboard

**Status:** Implemented in the local demo; independent review pending. This is not formal acceptance.

B01 replaces the Brand Overview's misleading spend and synthetic creator-card focus with a compact operational projection over the existing shared campaign, application, saved-shortlist and explicitly linked C13 collaboration records. It contains no forecast, match score, simulated campaign outcome or new application lifecycle.

## Inventory mapping

The Brand inventory has no direct overview functionality ID. The audit CSV contains `FUN-*`, not `BR-*`; B01 is an integration increment with no invented identifier. The existing Brand overview inventory row and the related data-flow references are documented in [Brand functionality inventory](../../ccb-complete-audit/03-BRAND-FUNCTIONALITY-INVENTORY.md) and [Brand roadmap](../BRAND-ROADMAP.md).

## Implementation

- [Projection and A01–A05 read model](../../../lib/brand-dashboard.ts)
- [Brand dashboard consumer](../../../components/ccb/workspace-pages.tsx)
- [Application shell integration](../../../components/ccb/ccb-app.tsx)
- [Focused algorithm and integration tests](../../../tests/brand-dashboard.test.mjs)
- [Responsive browser verification](../../../scripts/verify-brand-dashboard-browser.mjs)
- [Data architecture and production boundary](./DATA-ARCHITECTURE.md)
- [Verification results and screenshots](./VERIFICATION.md)

The projection is memoized at the shell boundary and exposes only Brand-authorized summary fields. It strictly links campaigns to applications and C13 workflows using record IDs plus Brand and creator ownership. Internal content IDs, deal titles, notes, contact details, payment terms, private analytics and unlinked legacy deals never enter the projection. C13 obligations are actionable only when a scoped, application-linked workflow is valid and its scope is confirmed.

## Dashboard behavior

- Counts active campaigns, unique saved or application-shortlisted creators, received applications, Brand decisions, accepted/rejected applications, ongoing collaborations, content reviews, upcoming dates and overdue commitments.
- Excludes invitations from received applications; excludes draft campaign applications and incompatible active stages on completed campaigns.
- Treats a merely accepted application as an unconfirmed collaboration until its linked C13 workflow reaches a confirmed lifecycle. In-progress application stages remain usable when no C13 record is linked.
- Uses Asia/Kolkata as the Brand demo's date-only business timezone. The current app has no persisted Brand timezone setting.
- Sorts attention items by overdue, due today, approaching (within seven calendar days), then review. Ties sort by date, item class (deliverable, campaign, content review, application decision), and stable source ID.
- Builds activity only from timestamped application-stage history and recognized C13 workflow events. It does not turn current state or `updatedAt` into an event and never displays free-text event notes.
- Routes campaign, application and collaboration actions to their existing workflows.
- Displays verified zero counts when a source was supplied and contains no eligible rows; unavailable sources render as unavailable. A new empty Brand receives no synthetic activity.
- Preserves the approved palette through the shared theme tokens: deep navy `#111A34`, purple `#6945ED`, blue `#438BEE`, off-white `#F7F8FC` and white `#FFFFFF`.

## Verification and engineering

See [VERIFICATION.md](./VERIFICATION.md) for exact test totals, numerical controlled fixtures, Chromium checks and screenshots. The read model uses per-projection indexes and has linear time and space in campaigns, applications, workflows, deliverables and history. No dependency, database, analytics retention change, media storage or production migration was introduced.

The local demo uses a display-name workspace key because it has no authenticated Brand tenant identity. Production authorization must replace it with an immutable authenticated tenant ID and server-side ownership enforcement before production use.

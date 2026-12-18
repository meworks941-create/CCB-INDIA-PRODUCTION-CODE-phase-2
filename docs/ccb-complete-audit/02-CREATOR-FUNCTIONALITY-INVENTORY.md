# Creator functionality inventory

Primary evidence: `components/ccb/sidebar.tsx`, `ccb-app.tsx`, `creator-dashboard.tsx`, `intelligence-workspace.tsx`, `creator-business-workspace.tsx`, `creator-portfolio.tsx`, `public-creator-portfolio.tsx`, `action-dialogs.tsx`, and `lib/professional-data.ts`.

| Area | Existing behavior and integration | Assessment |
| --- | --- | --- |
| Overview | Dashboard summarizes seeded account and business context. Navigation and shortcuts call shared page navigation. | Static/sample blend; runtime interaction pending |
| Growth analytics | Growth, views, reach and trend panels use authorized sample metrics plus generated series. | Partially implemented; daily series is simulated |
| Audience intelligence | Demographic and geography visualizations use seeded snapshot arrays. | Functional display; source period compatibility unclear |
| Engagement/content analytics | Summary cards, content performance and Recharts charts use mock/verified sample values. | Partially implemented; metric definitions vary by dataset |
| Posting intelligence | Heatmap and timing suggestions use fixed demo schedule data. | Rule/demo simulation |
| Audience quality | Audience quality panel derives presentation from static sample composition. | Partially implemented; cannot validate audience authenticity |
| Goals | `GrowthGoal` types and professional demo state support goal records and progress UI. | Functional simulation; projections require stronger period rules |
| Experiments | `ContentExperiment` stores hypothesis, metric, target sample, associated titles, baseline and conclusion. | Functional simulation; sample statistics limited |
| Content Studio | Composer creates/edits drafts, scheduled/published state. Media preview is temporary; no binary upload is implemented. | Functional simulation |
| Calendar/drafts/published | Shared `ContentItem` records render by status/date and update via app callbacks. | Static integration evidence; browser workflow pending |
| Opportunities/applications | Shared `Campaign`/`Application` records connect Creator application status to Brand lists. | Cross-workspace simulation |
| Collaborations (C13 / CR17) | Creator-owned internal accepted-application and manually entered external records; explicit scope, deliverable/submission/revision lifecycle, deadline priority, progress, and entries derived into the existing Creator calendar. | Functional local demonstration; 20 focused C13 cases pass; no real customer records, server authorization, or transactional backend |
| Pricing | Creator rate card plus pricing assistant factors quantity, complexity, expenses, hours, rights, exclusivity and add-ons. | Deterministic estimate; arbitrary modifiers are not validated benchmarks |
| Quotations/invoices | Typed records support quotation and invoice summaries and editing flows in business workspace. | Partially implemented; acceptance/payment lifecycle needs verification |
| Payments/earnings | Deal `paid`, invoices and expenses feed local financial summaries. | Simulated; duplicate/partial payment invariants unverified |
| Goals/weekly actions | `WeeklyAction` and goals are in professional state and UI. | Local simulation; recommendation specificity unverified |
| Availability (C13 / CR18) and passport | Creator-declared recurring/date-specific availability, timezone, unavailable intervals, buffers, scheduled/tentative commitments, conflict preview, workload capacity and deadlines feed A01-A04. Passport remains based on its earlier demo records. | C13 functional demonstration with controlled fixtures; no external calendar or production authorization. Passport remains separate and data-limited. |
| Reports | CR32 generates owner-scoped campaign reports with C13 delivery, eligible C04 evidence, targets, descriptive comparisons, local consent and PDF preview. | Verified in the local demo. Live campaign evidence and independent review pending |
| Portfolio and Media Kit (C14 / CR29 and CR31) | Validated draft and published projection, selected owned content and anonymized C13 summaries, media-kit settings, and browser Print / Save as PDF. Existing routes use current disclosure and browser-local storage. | 31 focused Chromium checks passed and six PDF pages inspected. Cross-device sharing requires production infrastructure. |
| Enquiries and Portfolio Analytics (C14 / CR30) | The opt-in contact section can accept local enquiries. The analytics editor discloses only selected canonical eligible values. Existing private traffic counters remain labeled simulated. | Canonical source fixtures and private-default behavior verified. No actual visitor tracking or eligible dated Wealthcrafter measurements. |
| Action Center and Account Settings (C16 / CR34 + CR36) | Owner-bound actions from C08/C09/C11-C15 are deduplicated, reconciled and prioritized in the creator Action Center. Source/status/category filters, acknowledgment, snooze, eligible dismissal, C13 timezone preferences, notification settings and C14 privacy/profile editor navigation reuse existing domain owners. | Implemented in the local demo; 14 focused tests, 320 full-suite tests, TypeScript and 28 Chromium checks pass. Independent review pending; browser-local persistence and no live notification/provider channels. See `../ccb-engineering/C16-action-center/README.md`. |
| Potential Market Finder (C17 / CR-NEW01) | Private creator evidence review, opportunity groups, saved references and C09 experiment confirmation. Uses canonical C02 and C04 data and gated C12 listing evidence. | Implemented in the local demo. 19 focused tests, 339 full-suite tests and 31 Chromium checks passed. Measured-account evidence and verified demand remain unavailable. Independent review is pending. See `../ccb-engineering/C17-market-finder/README.md`. |

Detailed machine-readable status and finding/task links: `17-IMPLEMENTATION-TRACKER.csv` and `18-FUNCTIONALITY-INVENTORY.csv`. No authorized sample origin export is bundled, so metric provenance beyond in-code labels cannot be independently established.

## C08 corrections and C18 implementation update

The local Weekly Action Planner validates dependency order, interval availability and capacity before accepting a placement. Its content browser filters and revalidates creator-owned references. Areas to Improve adds the private diagnostic workspace and reviewed C08/C09 follow-ups. The 25 retained creator features have local implementation coverage. Independent review is pending. See [C08 corrections](../ccb-engineering/C08-growth-planner/README.md) and [C18 diagnostics](../ccb-engineering/C18-private-improvements/README.md).


### E02 local implementation

Creators can discover eligible Brand organizations, send and manage requests, block a Brand and keep access to agreed campaign obligations. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

Creators can message eligible connected Brand organizations through the Messages workspace or an accepted connection. Inbox and personal unread state persist locally. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

Creators review a Brand through an eligible completed B11 collaboration and see their submitted activity, published received reviews and authorized Brand reputation. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

Creators report canonical profiles, conversations, messages, reviews and collaboration conduct and track their own cases under Safety reports. [Engineering package](../ccb-engineering/E05-moderation/README.md)


### E06 local implementation

The Creator portfolio provides View as Brand in both relationship modes and navigates back to the existing C14 sharing editor. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

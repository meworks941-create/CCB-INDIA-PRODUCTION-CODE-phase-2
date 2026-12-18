# P16 — Authenticated persistence cleanup

13 December 2026 · Internal workspace. [Combined results](../P15-P16-VERIFICATION.md) and [open functionality](../P15-P16-CLOSURE.md).

## Trace and disposition

scripts/p16-inventory.mjs records 17 page / route entry points, all current [coverage rows](../P02-identity-provisioning/workspace-coverage.csv), direct storage line numbers and an approximate import graph in [inventory.json](inventory.json). The scan covers 401 TypeScript and TSX files under app, components and lib. Of 27 direct storage files, 21 are reachable through shared source imports. An imported module can contain several alternate views. Import reachability alone does not establish a storage call. These are the relevant branches.

| Path or group | Authenticated disposition |
| --- | --- |
| app/page.tsx, verified-workspace, identity-workspace | Verified account and canonical membership select the page. No hardcoded participant fallback. The active header opens the DA06 inbox. |
| app/agent-access, brand-access, demo-admin, zadmin/trust-access, public portfolio and media kit | Local entries are gated by isolatedFixtures, requiring nonproduction mode, an explicit isolated switch and loopback host. The operational, financial, verification and moderation routes use restricted reads independently. |
| components/ccb/ccb-app, agent-access-fixture, public-creator-portfolio, trust-access/applicant | Isolated participant switching, fixture inquiries and registration are preserved outside the authenticated branch. |
| lib/notifications/local and local-sources | Neither is an authenticated inbox dependency. Canonical actions replace the old unavailable notification panel. No browser notification history was copied. |
| lib/billing/browser, campaign-payments/local, financial-admin/local, entitlements/local | Fixture journals and grants remain for tests. Authenticated pages use P12–14 projections, controlled provider boundaries and real feature checks. |
| lib/connections/local, messaging/local, moderation/local and storage, reputation/local, trust-access/browser and admin-browser | The shared files retain historical code. Authenticated consumers use P02–08 accounts, professional relationships, messages, evidence and decisions. |
| components/ccb/connections, creator-portfolio, areas-to-improve, campaign-reports, growth-planner and market-finder | Fixture restore and save paths stay isolated. AuthorizedConnections, AuthenticatedPortfolio, InstagramWorkspace, PrivateInsights and ReportEvidence read approved owners and use canonical commands. Advanced features without complete adapters remain in the closure register. |
| campaign-planning and publishing-intelligence | The canonical planner loads planInputs and writes savePlan. The authenticated parent requires an eligible selected campaign. Live posting preferences bypass browser restore and writes. No publishing operation is active. |
| workspace-pages and authenticated-workspace-pages | Authenticated overview uses current commercial data. Removed the fabricated empty projection on error. Loading and unavailable are explicit. Negotiation metrics use canonical inputs. The old session selection belongs to the isolated evaluation view. Campaign creation in the owner header opens the existing composer. |
| audience-intelligence | Country comparison selections remain an explicitly browser-labelled per-account display preference of at most five country codes. They are not saved professional profile, market or campaign records. Search, filter, pagination, dialogs, unsaved drafts and pending UI flags are transient. |

No local adapter file or validated algorithm was deleted. Zero canonical tables or business records were removed by cleanup. No second queue was introduced. EventSource subscriptions for consumers in one workspace now share a single stream. The historical consent, payment and publishing test fixtures remain available to their existing tests. Prior incomplete business modules retain honest unavailable states.

## Retention

The P15 cleanup handler previews up to 100 records per input. It reports expired projections, expired feature cache, observations outside the provisional 60-day window, ended attempts and finished sync runs. Ended and finished counts are inventory only. There is no approved age for destroying those records. The age-only P09 ingestion delete is disabled. The analytics input window, cache invalidation on new evidence, explicit owner erasure and token revocation stay separate. The P09 fixture asserts aged observations survive ingestion after 04500 and explicit erasure still works. No source event, receipt, attempt, moderation, contractual, audit or accounting history is purged. Approval, holds, replay horizons, generation checks and restoration tests must precede a destructive worker.

## Change inventory

The following is the implementation inventory for this increment. No reliable source-control comparison was available. No deleted files or new package dependencies. Optimized .next/static changed from 58 files / 3,928,414 bytes at the saved checkpoint to 59 files / 3,952,699 bytes after the final build. No pre-increment source-size snapshot was available.

- app/notifications/actions.ts, app/social/live/route.ts, app/brand-verification/page.tsx, app/demo-admin/finance/page.tsx, app/demo-admin/moderation/page.tsx, app/demo-admin/operations/page.tsx
- components/ccb/identity-workspace.tsx, verified-workspace.tsx, authenticated-workspace-pages.tsx, authenticated-campaigns.tsx, canonical-notifications.tsx, use-social-refresh.ts, instagram-workspace.tsx, workspace-pages.tsx
- components/trust-access/admin-notices.tsx and operational-jobs.tsx
- lib/notifications/canonical.ts and lib/instagram/provider.ts, transport.ts, worker.ts
- database/increments/20261213004500_p15_notifications.sql and 20261213004600_p16_deadlines.sql
- scripts/p09-browser.mjs, p09-fixture.mjs, p12-browser.mjs, p15-audit.mjs, p15-browser.mjs, p15-check.mjs, p15-ingestion.mjs, p15-internal.mjs, p15-live.mjs, p15-operator.mjs, p15-pair.mjs, p15-races.mjs, p15-timers.mjs, p15-worker.mjs, p16-deadlines.mjs and p16-inventory.mjs
- tests/p15-p16.test.mjs
- docs/ccb-engineering/P15-notifications-workers (README, RUNBOOK, policies, timings, audit, plans, worker evidence and verification screenshots), P16-demo-cleanup (README and inventory), P15-P16-VERIFICATION.md, P15-P16-CLOSURE.md, MASTER-PROGRESS.md, PRODUCTION-INTEGRATION-ROADMAP.md and P02-identity-provisioning/workspace-coverage.csv

The restricted worker credential stays in the ignored private runtime directory. No credentials appear in this inventory.


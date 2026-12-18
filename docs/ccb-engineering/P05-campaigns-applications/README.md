# P05 campaign and application integration

The hosted internal journeys use the existing Brand 01 and Agent 01 lifecycle campaigns. Creator 01 and Creator 02 applied respectively. Keep these completed records and the separate Brand 02 and Agent 02 race fixtures. Use read-only browser verification to recheck persistence.

| Workflow | Current evidence |
| --- | --- |
| Campaign authoring | Original B07 six-step composer, authenticated Brand and Agent, INR minor units, immutable campaign and requirement versions, owner-only edit and lifecycle transitions. Both owners published through Chromium. |
| Opportunity discovery | Authenticated Creator listings use allowlisted fields, current participant visibility, blocks, campaign-local deadline and indexed pagination. C12 evaluates profile category and available evidence. Demographics and provider metrics remain unavailable. |
| Save and apply | Current Creator, exact campaign and profile revisions, bounded fee, unique application, frozen submission revisions, operation receipt and outbox. C12 cards and detail dialog support missing-evidence acknowledgement. |
| Application review | Owner or Creator feed with scoped stage history. Whole-batch decisions lock the campaign and validate each expected application revision. Selection checks slots, exact declared fees and confirmation. Selection alone creates no accepted agreement. |
| Invitations | Owner invite and withdrawal, Creator response, stale revision and uniqueness checks. Acceptance opens negotiation eligibility only. |
| Shortlists | Saved Creator references, list naming and membership remain private to each organization. Current discoverability and blocks apply. |
| Planning | B08 uses current profiles, submitted fees and saved campaign choices. B09 comparisons use current visible applicants with submitted fees. Missing analytics stay unavailable. |
| Overview | The shared commercial dashboard loads scoped counts and exact commitments. Campaign cards expose revision history. |

## Verification

See the [combined verification](../P05-P08-VERIFICATION.md) for current regression results, database inventory and limitations. The hosted rollback check verifies immutable requirements after a title edit, frozen records after application, scoped reads, foreign-owner denial, replay, atomic batch failure, stale stage denial and co-committed events. The hosted tests assume verified subjects inside the rollback transaction. Browser checks use actual Auth and the restricted application logins.

The completed four-account Chromium run reported 32 checks. Its Brand session reused the campaign from the previous successful 13-check authoring session. The Agent session created its campaign on the completed run. Screenshots cover 1440 px and 375 px. These counts overlap and are not additive. [Screenshots](verification/) · [Warm database timings and workflow results](campaign-check.json)

## Changed sources

- `database/increments/20261212002000_p05_campaigns.sql`, `20261212002100_p05_opportunities.sql`, `20261212002200_p05_application_review.sql`
- `app/commercial/actions.ts`, `lib/campaigns/canonical-input.ts`, `lib/campaigns/opportunity-view.ts`, `lib/campaigns/validation.ts`, `lib/opportunity-factors.ts`, `lib/opportunity-intelligence.ts`
- `components/ccb/authenticated-workspace-pages.tsx`, `authenticated-campaigns.tsx`, `authenticated-opportunities.tsx`, `authenticated-applications.tsx`, `campaign-composer.tsx`, `creator-business-workspace.tsx`
- `scripts/p05-p08-install.mjs`, `scripts/p05-campaign-check.mjs`, `scripts/p05-campaign-browser.mjs`, `tests/p05-campaigns.test.mjs`

Run scripts from the project root with Node and `--env-file=.env.local`. Installation tests function signatures under a transaction lock and verifies the internal deployment gates. It skips already installed increments. No baseline installer or external delivery is required. [Ten-account checks](workspace-check.json) and [concurrency evidence](races.json) cover additional workflows. These are internal sample measurements. Disposable-local SQL suites still require Docker.


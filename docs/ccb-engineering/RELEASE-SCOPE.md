# Owner-approved application release scope

The release switches live in `lib/release-scope.ts`. Instagram publishing, Google sign-in and advertising are disabled in the current release. These are code-controlled release decisions and cannot be changed through subscription settings.

## Instagram

Content Studio, Drafts and Content Calendar remain available. Users can save and edit dated plans, preview media locally, and use Posting Intelligence recommendations. Existing content statuses and history remain in storage. Planning edits preserve the status of an existing record and create new records as drafts.

The publishing history page is excluded from workspace navigation and search. A direct workspace link to that page opens Overview. The app does not instantiate the browser publishing adapter with the switch off. Publishing confirmation, reconciliation and publication writes are unavailable. The legacy composer and application controls also reject publishing actions. This app has no Instagram publishing HTTP handler or background publisher.

Campaign submissions, review, approvals and external publication references continue through the existing collaboration workflows. The Instagram account authorization boundary is unchanged. The publishing simulator, provider contracts, algorithms, tests and prior engineering documentation remain available for future integration. A future server adapter must enforce the release switch at its execution boundary and verify provider permissions and ownership before any external operation.

## Authentication

The existing in-project email and password interfaces remain available. Google sign-in was already absent from the in-project sign-in and registration surfaces. No Google OAuth handler was found in this workspace. The disabled release switch records the approved decision for any future in-project integration.

## Advertising

The Meta Ads and partnership advertising surfaces are excluded from workspace entry points and the subscription projection. Runtime entitlement enforcement denies the advertising features even if a plan allocates them. Existing advertising source, demo records and development plan definitions remain available for future activation.

## Verification

| Check | Result |
| --- | --- |
| Workspace automated suite | 773 passed, including all 771 baseline tests and two release-scope tests |
| TypeScript | Passed |
| Optimized Next.js build | Passed with network access to the existing Geist font assets |
| Chromium | 38 checks passed, including Creator and Brand planning, deferred deep links, 404 responses for checked publish and Google routes, email/password forms, and desktop and mobile layouts |

Chromium uncovered an existing Creator calendar crash caused by reading the date helper before its initialization. Moving the declaration restored the planning workflow without changing date calculations.

Use `node --test tests/*.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit --incremental false`, and `node node_modules/next/dist/bin/next build` from `project`. Set `CCB_BRAND_DASHBOARD_URL` to the local development server and run `node scripts/verify-release-scope-browser.mjs` for the release scope checks in Chromium. The browser harness uses existing local fixtures and a disposable profile.

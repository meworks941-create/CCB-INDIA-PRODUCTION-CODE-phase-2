# F05 Migration 68 verification evidence

**Private review bundle · generated 20 December 2026**

## Screenshot categories

Authenticated browser screenshots were captured from the existing authorized Brand and Agency preview workspaces against the local production build. They show genuine workspace identity, creator directory and route layout. They contain no authorized analytics because sharing clearance and fresh consent remain off. They are not proof of a live Migration 68 grant. The Creator 02 profile shows an identity card and its permitted relationship actions.

Isolated screenshots are marked **ISOLATED TEST DATA** in the image. They use disposable PostgreSQL fixtures and synthetic measurements to exercise the profile card, engagement rate, daily chart, audience chart, metric selection, owner sharing settings and separate recipient confirmations. Their values are test evidence and do not describe Creators in the authenticated workspaces.

Use [the screenshot gallery](../gallery.html) to compare Brand and Agency desktop and mobile views, color themes and isolated profile interactions.

## Verification run

- 1,045 tests passed, including the existing 1,036 test baseline plus nine F68 tests.
- Windows Next.js production build and TypeScript check passed.
- Clean offline Linux production build and TypeScript check passed.
- PostgreSQL 17 isolated contract replay passed guards and 12 migration checks with synthetic data.
- App-level isolated Brand and Agency tests passed performance-only, audience-only and both, unconnected viewing, stale confirmation, concurrent confirmation, withdrawal while paused, saved Creator identity-only behavior, filtering and no-store responses.
- 62 isolated Chromium checks passed across desktop and mobile layouts and light and dark modes. Tests covered four preference states, analytics selection, trends, daily charts, audience display, consent review and refresh restoration.
- Authenticated Brand and Agency browser checks passed. Each Creator discovery and direct profile route restored after a reload. Recommended profiles rendered. Searches, connection filtering, unapproved-metric absence and rejected owner-only requests were checked.
- Authenticated response inspections covered HTML, RSC and JSON. No consent records, hidden selections, internal function outputs or unapproved measurement fields were found.

## Evidence limits

The authenticated workspaces are real accounts, but the screenshots are from a local application build. These captures verify the profile/card presentation and identity-only state. They do not verify Meta approval, a cleared permitted-use purpose, active recipient grants, released analytics for the actual Creator 02, or remote Preview configuration. File 05 and file 06 activation has not been run. Analytics and consent behavior is verified only with labelled synthetic isolated data until the owner completes clearance and authorizes activation.

During one local development startup, the existing F04 background worker also ran from the configured `CCB_F04_WORKER_DATABASE_URL` against the authorized Supabase project. Logs recorded retention sweeps for India and Great Britain and accepted 10 trend items for each region. I stopped the worker and did not issue a rollback. No F05 migration, analytics grant, Creator consent or disclosure flag was changed.

A final refresh of the user's local development tab followed deletion of the stale generated `.next/dev` cache. The obsolete paused banner disappeared. The current direct profile request returned HTTP 403 because that development session could not complete verified profile access. This is recorded as a local authorization or connectivity failure. It is not successful authenticated profile evidence and it does not justify showing cached private measurements.

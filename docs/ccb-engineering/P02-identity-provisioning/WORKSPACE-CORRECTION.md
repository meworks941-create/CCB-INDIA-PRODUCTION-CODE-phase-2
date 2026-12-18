# P02 authenticated workspace correction

The P02 database foundation and the existing account bindings preceded this correction. The root route verified Supabase Auth and canonical membership, then mounted `IdentityWorkspace` with a three-item allowlist containing Overview, Connections and Settings. The complete `CcbApp` frontend was mounted only by the isolated demo entry. The three-page shell replaced the approved dashboard, top bar, sidebar and commercial navigation for every live participant. [Before at 1440 px](verification/1440-agent-overview.png) · [Before at 375 px](verification/375-agent-overview.png)

## Application behavior

- `app/page.tsx` passes `page` to `VerifiedWorkspace` and supports the earlier `view` links. The server resolves the participant and workspace first, then selects an allowed page from that workspace's released route registry. URLs can specify `/?participant=<authorized-uuid>&page=<page>`. Foreign IDs, mismatched roles and revoked or ineligible workspaces still go through the existing database boundary.
- `IdentityWorkspace` composes the shared `WorkspaceFrame`, sidebar, account popover and page components. `CcbApp` also renders that frame and the same account popover. Both commercial participants render the existing `BrandOverview` component with the current role label. The Creator overview retains the analytics, business pulse and content/audience layout. The authenticated desktop search also exposes released destinations that normally sit inside domain tabs.
- `AuthenticatedWorkspacePages` composes the released pages, verified professional directory, canonical settings, profile previews, access and subscription summaries, and pending views. Brand and Agent share commercial tabs and page structures. Agent also gets Discover Brands. The directory uses only the existing bounded `discover_professionals` projection. RLS and the RPC decide which participants are visible. No private audience or account projections are used for discovery.
- Pages that require future integrations retain destinations and relevant headings, tabs, cards or table structures. Their authenticated views use explicit unavailable states and disabled operations. The full existing domain components and algorithms remain in the isolated demonstration branch. Several detailed fixture-backed module forms and dialogs still require their live adapters and remain unavailable inside authenticated sessions. The coverage matrix records this distinction for every increment.
- `app/profile/actions.ts` keeps the owner-checked save path and returns to canonical Settings with save status. The authenticated shell never mounts the demo session or its local mutation hooks. Real sign-out uses the P01 server action. The correction makes no database or provisioning changes. The verification used a same-value Agent profile submission to exercise the existing write path.

## Coverage

[Functionality matrix for C01–C18, B01–B11 and E01–E12](workspace-coverage.csv). The only intentionally skipped Creator increment is C10. Direct publishing and advertising follow the release configuration. Public scoped sharing, provider calls, commerce and Admin workloads remain behind their existing boundaries. Authorized professional profile previews and interactive discovery are live. Other analytics, workflows, delivery, messaging and commerce await the relevant database integration.

## Verification evidence

The final full workspace test suite passed **793 tests**. TypeScript, optimized compilation and route generation passed. The authenticated Chromium sweep passed **407 checks** over all ten accounts and rendered 184 non-overview page/viewport combinations. The matched commercial check compared **62 Brand and Agent page pairs**. The 26 shared sidebar destinations match the previously approved order. Agent-only Brand discovery appears on the independent Agent workspace. The authenticated sweep verified foreign workspace IDs, mismatched roles, deferred direct routes, absence of fixture session controls and stable browser storage. It also exercised mobile sidebar navigation and a same-value Agent profile save through the authenticated form. The final overview and isolation sweep passed **73 additional checks**. The separately isolated account-entry regression passed **70 checks**.

The final read-only security script passed scoped directory and cross-owner private profile checks. It scanned 477 optimized build artifacts and 160 evidence files at the time of the run without finding configured secrets or test passwords. The original session and database authorization contracts remained in force.

| Workspace | Desktop | Mobile |
| --- | --- | --- |
| Creator 01 | [1440 px](full-workspace/verification/1440-creator-overview.png) | [375 px](full-workspace/verification/375-creator-overview.png) |
| Brand 01 | [1440 px](full-workspace/verification/1440-brand-overview.png) | [375 px](full-workspace/verification/375-brand-overview.png) |
| Agent 01 | [1440 px](full-workspace/verification/1440-agent-overview.png) | [375 px](full-workspace/verification/375-agent-overview.png) |

[All paired screenshots](full-workspace/verification/) ? [Authenticated coverage and Brand?Agent structure comparison](full-workspace-browser.json) ? [Final all-account overview sweep](final-overviews.json) ? [Private-profile and artifact checks](final-check.json)

## Changed implementation files

- Routes and context under `app/page.tsx`, `app/profile/actions.ts` and `lib/foundation/workspace.server.ts`, `workspace-context.ts`, `workspace-navigation.ts`, `workspace-modules.ts`.
- Shared frontend under `components/ccb/ccb-app.tsx`, `workspace-frame.tsx`, `workspace-tabs.tsx`, `account-entry.tsx`, `sidebar.tsx`, `creator-dashboard.tsx`, `workspace-pages.tsx`, `creator-business-workspace.tsx`, `brand-intelligence-workspace.tsx` and `workspace-unavailable.tsx`.
- Authenticated components under `components/ccb/verified-workspace.tsx`, `identity-workspace.tsx` and `authenticated-workspace-pages.tsx`. Styles in `app/globals.css`.
- Regression suite in `tests/authenticated-workspace.test.mjs` and Chromium sweep in `scripts/p02-full-workspace-browser.mjs`. This correction, coverage matrix and authenticated screenshots are in the P02 evidence directory.

## Acceptance rule for P03 and later

Each integration must exercise its authenticated UI with the applicable real accounts. Verify that the existing route, navigation, tabs, layout and safe controls remain present before and after integration. For shared commercial surfaces compare Brand and Agent at 1440 px and 375 px. Fixture workflows can supply separate regression coverage. Live data, operations and security decisions require authorized canonical sources, with missing data represented as unavailable.

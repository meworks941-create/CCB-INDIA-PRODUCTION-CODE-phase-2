# System architecture

## Runtime and dependencies

Next.js 16.4.6 App Router, React 19, TypeScript 5.7.3, Tailwind CSS 4/PostCSS, Recharts 3, Lucide icons, Base UI, `qrcode.react`, and Vercel Analytics (production-only render). Package manager is pinned as `pnpm@12.3.4`. Node v24.12.0 was used. The project has a pnpm lockfile and no independent Git repository. There are no API route files or server-side business services in the app tree.

## Structure

```mermaid
flowchart TD
  RouteRoot[app/page.tsx] --> CcbApp[components/ccb/ccb-app.tsx]
  CcbApp --> Sidebar[sidebar.tsx]
  CcbApp --> Dash[creator-dashboard.tsx]
  CcbApp --> Pages[workspace-pages.tsx]
  Pages --> CreatorBiz[creator-business-workspace.tsx]
  Pages --> BrandIntel[brand-intelligence-workspace.tsx]
  Pages --> Intelligence[intelligence-workspace.tsx]
  Pages --> Dialogs[action-dialogs.tsx]
  CcbApp --> Storage[localStorage demo snapshot]
  Pages --> Data[lib/ccb-data.ts]
  CreatorBiz --> ProData[lib/professional-data.ts]
  CcbApp --> Portfolio[lib/portfolio-data.ts]
  Portfolio --> PublicRoutes[portfolio and media-kit dynamic routes]
```

`app/page.tsx` renders the client application. Public route patterns are `/`, `/portfolio/[handle]`, and `/media-kit/[handle]`, with framework not-found handling. Shared layout and metadata are in `app/layout.tsx`. Most functionality is inside large client components, with state and callbacks passed through props.

| Route | Purpose | Main component | Access expectation | Verification |
| --- | --- | --- | --- | --- |
| `/` | Main Creator/Brand intelligence demo | `CcbApp` | No authentication; simulated workspace | HTTP 200 |
| `/portfolio/[handle]` | Public Creator portfolio | `PublicCreatorPortfolio` via route page | Public published sample | `/portfolio/anil` HTTP 200 |
| `/media-kit/[handle]` | Public Creator media kit | `PublicCreatorPortfolio` media-kit mode | Public published sample | `/media-kit/anil` HTTP 200 |
| Framework not-found | Unknown route handling | Next.js generated boundary | Public | Not separately exercised |

## State and persistence

`CcbApp` owns `DemoState`, initializes from `initialState`, hydrates/saves the demo snapshot in browser storage, and routes view selection internally with a page name rather than URL routes. Shared datasets are declared in `lib/ccb-data.ts`, `lib/professional-data.ts`, and `lib/portfolio-data.ts`. Some subcomponents keep local presentation state. This supports same-browser demo workflows, but is not authentication, authorization, multi-user state, or durable business persistence.

C13 collaboration workflow and availability metadata extend the existing professional state. `lib/collaborations/workflow.ts` owns collaboration/deliverable transitions and domain rules; `scheduling.ts` owns availability, conflicts and capacity; `calendar.ts` derives calendar items from confirmed C13 records; and `persistence.ts` validates optional workflow metadata during restore. Creator workspace components call these modules; the Brand workspace is not given private C13 interval/reason fields. State remains localStorage-backed and C13 actor checks are not server authorization. See `ccb-engineering/C13-collaborations/README.md` for contracts and verification.

## Authentication, authorization, errors

`DemoLogin` simulates role/workspace entry. The Creator and Brand workspaces are selectable demo contexts, not identity-verified roles. Public handle routes resolve seeded portfolio data. No server authorization boundary exists for private datasets. Error handling is primarily inline validation and toast/status text.

## Build and test infrastructure

Scripts are `dev`, `build`, and `start`. There is no `typecheck`, lint, or test script in `package.json`. Manual `pnpm exec tsc --noEmit` passed. `pnpm build` passed with network access for Google Fonts. No automated test files are in this application directory. Dynamic import of `workspace-pages` is an existing code-splitting optimization. Charts use Recharts.

## Strengths and limitations

Strengths include typed central demo models, explicit simulation language, a central workspace shell, reusable charts and a separate public portfolio/media-kit renderer. Limitations include broad client-side orchestration, long components, many hardcoded seed records and calculations embedded in JSX, weak boundaries between demo and authorized data, browser-only persistence, and no backend contracts. Existing deployment artifacts are not configured as a production service in this folder. No deployment was attempted.

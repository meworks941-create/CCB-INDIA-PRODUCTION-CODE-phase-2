# E07 implementation inventory

This inventory identifies the files used or changed for the increment from the saved workspace and implementation review. Usable Git history was unavailable for a baseline diff.

- **Policy and lifecycle** — `lib/entitlements/{catalog,engine,lifecycle,local,disclosure,contracts,operations,mutations}.ts`.
- **Workspace shell and management** — `components/ccb/{subscription,ccb-app,sidebar,command-palette,organization-networking}.tsx` and `components/trust-access/applicant.tsx`.
- **Creator and Brand consumers** — `components/ccb/{creator-dashboard,creator-business-workspace,creator-portfolio,campaign-reports,collaboration-workspace,growth-planner,brand-intelligence-workspace,campaign-planning,workspace-pages}.tsx`.
- **Profile, relationships and disclosure** — `components/ccb/{connections,view-as-brand,public-creator-portfolio}.tsx`, `lib/connections/{projection,preview-browser,local}.ts` and `lib/portfolio-consumers.ts`.
- **Build and validation** — `package.json`, `next.config.mjs`, `tsconfig.json` and `.gitignore`. Local fixture builds use distinct output directories. The TypeScript include list covers the route declarations Next generates for each build.
- **Verification and documentation tools** — `tests/entitlements.test.mjs`, `scripts/{benchmark-entitlements,document-entitlements,validate-entitlements,verify-entitlements-browser}.mjs`. The browser runner uses the existing Brand Chromium harness with an optional command timeout for local route compilation.
- **Evidence and inventories** — this E07 directory, `MASTER-PROGRESS.md`, `SHARED-EXTENSION-ROADMAP.md` and the functionality, algorithm, integration, implementation and security records in `docs/ccb-complete-audit`.

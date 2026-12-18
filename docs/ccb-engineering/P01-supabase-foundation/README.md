# P01 Supabase authentication and secure data access

Verified on 12 December 2026 against internal project `xwywyiinrwjelzcwwgyb`. The combined installer had already been applied. The only persistent database provisioning during P01 was the restricted reader login and its membership in the existing workspace capability. Corrective migrations applied: zero. P02 provisioning is pending.

## Installation record

The supplied archive SHA-256 is `c5c15932e5dc7b9f82767a5a567c9d5e5757fd0d111c6b92865259b8ead34524`. All 42 file checksums matched. The installer SHA-256 is `34e274f99d2a22cda50eca542cba28ec7f602c2dd106dd0a816624b4d26b2e09`. The source migrations have versions 20261212000100, 20261212000200, 20261212000300, 20261212000400, 20261212000500, 20261212000600, 20261212000700, 20261212000800, 20261212000900 and 20261212001000. The live CLI history returned zero versions. Treat the combined installer as the deployment baseline and use new versions for subsequent corrections. Replaying the ten source migrations would duplicate installation.

The supplied structural checker found 186 tables, 1,826 initial CREATE TABLE columns, 417 foreign-key clauses and zero static findings. Live read-only verification matched every expected table name. The catalog contained 1,834 columns including later alterations, 1,139 constraints, 717 indexes, 87 functions and 673 policies. The supplied catalog/security SQL passed, including fixed search paths, RLS, privilege restrictions and disabled external release switches. The fingerprint hashes canonicalized rows for relations, columns, constraints, functions, policies and indexes. [Live catalog and fingerprint](catalog.json)

## Authentication and authorization

Creator, Brand and Agent entry pages share the existing account design. Email/password uses the publishable key with Supabase SSR, a separate client per request and HTTP-only SameSite Lax cookies, secure in production. Next.js Proxy refreshes sessions and propagates refreshed cookies. Participant pages verify the Auth user server-side. The recovery form consumes a one-time Supabase recovery token and invalidates sessions after password replacement. Recovery token delivery is administrative. Google sign-in is disabled in the live provider settings. Auth Admin uses a separate server-only client and secret key. [Supabase SSR integration](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Server identity verification](https://supabase.com/docs/reference/javascript/auth-getuser)

The direct session-pooler client verifies the pinned project reference, purpose-specific username, database, port, provider CA and hostname. The password stays server-side. A reusable pool permits four connections per process. Acquisition is bounded to seven seconds, statements to five seconds, idle connections to fifteen seconds. Each read runs under repeatable-read in a read-only transaction. The subject comes from verified Auth identity. Role and claim settings are transaction-local. A failed rollback discards the connection. The React identity cache is request-scoped.

The repository resolves active app accounts, eligible workspace choices, current member role and the selected participant's entitlement summary. It calls `ccb_api.list_my_workspaces` and `ccb_api.get_workspace_access`. The choice list is bounded to 50. Direct selection validates a single UUID independently of that limit. Access checks run again on each request. Unbound, inactive, revoked, ineligible and foreign selections cannot open a workspace. Internal test access and simulated subscription coverage have separate fields.

| Installed capability | P01 login and purpose |
| --- | --- |
| ccb_workspace_runtime | ccb_p01_reader can assume this capability inside the read transaction |
| ccb_identity_runtime | Reserved for later trusted identity commands |
| ccb_commercial_runtime | Reserved for validated commercial commands |
| ccb_analytics_runtime | Reserved for scoped provider data |
| ccb_event_runtime | Reserved for event processing |
| ccb_finance_runtime | Reserved for financial services |
| ccb_moderation_runtime | Reserved for protected moderation |

All seven capabilities are NOLOGIN. The reader has NOINHERIT, no bypass-RLS or role administration, and one direct capability membership. P01 uses specific repository operations. Shared command metadata carries account, participant, operation UUID, expected revision and payload digest. Subsequent writers must lock/recheck current authorization, persist idempotency and the attributed audit event atomically, and enforce applicable state, consent, block, moderation, entitlement and release rules. Serialization/deadlock classification permits retry only for an idempotent operation. P01 introduces no domain mutations through the reader.

## Application integration boundary

The live workspace displays canonical membership and access information. Domain tools still backed by browser storage remain in the isolated demonstration. Their integration belongs to the corresponding later increments. The prior email/password fixture, browser-local account switcher, review workspace, portfolio and media-kit fixture views require a development process, `CCB_LOCAL_FIXTURES=isolated`, and a loopback host. Use a separate local browser profile for fixture development. Hosted Auth or database errors never select fixture mode. The existing Agent/Brand UI, networking rules and TypeScript algorithms remain in the fixture implementation. Public profile pages require real sharing projections before production activation.

## Verification

| Check | Result |
| --- | --- |
| Workspace regression | 786 passed, including all 775 baseline tests and 11 foundation tests |
| TypeScript, optimized Next.js build and route generation | Passed |
| Chromium on optimized app at 1440 and 375 px | 36 entry and isolation checks plus 16 authenticated session and recovery checks |
| Browser assets | Scanned all 49 optimized static assets for configured private credential values, zero matches |
| Supabase Auth | Confirmed email/password enabled, Google disabled, valid/invalid sign-in, verified users, refresh, revoked refresh denial and sign-out |
| SQL and API authorization | Both private schemas rejected by the Data API. Verified authenticated and anonymous privileges, Creator isolation, Brand/Agent ownership, revoked membership, explicit eligibility, role escalation denial, pooled subject isolation, error rollback and unbound account denial |
| Provisioning | Prepared and dry-run validated ten-account plan. Temporary Auth verification identities were removed. Permanent accounts await P02 |

Workspace fixtures were rolled back. The installed active-owner constraint rejected an initial fixture that attempted to revoke its sole owner. The final fixture retained a second owner and verified revocation of the first owner's access. No application constraint changed. Bound workspace projections were verified at the SQL/repository boundary. Chromium exercised a real authenticated, unbound user. Full browser onboarding into permanent bound profiles belongs to P02. Supplied local-only finance/worker and three-user SQL fixtures require a disposable Supabase stack and were excluded from the hosted checks. The local Docker daemon was unavailable. The ten-account SQL verification requires the P02 bindings.

## Measured performance

| Actual operation | Samples | Median ms | p95 ms |
| --- | ---: | ---: | ---: |
| Cold reader TLS connection | 6 | 337.5 | 443.7 |
| Warm pool acquisition | 6 | 0.08 | 0.27 |
| Supabase server getUser | 12 | 101.2 | 175.5 |
| Canonical account | 10 | 49.8 | 65.5 |
| Participant lookup | 10 | 60.1 | 61.7 |
| Membership validation | 10 | 61.0 | 70.1 |
| Workspace list | 10 | 68.8 | 70.9 |
| Entitlement summary | 10 | 78.5 | 87.5 |
| Full bound workspace repository read | 10 | 280.5 | 293.2 |
| Browser to protected root, authenticated unbound identity | 10 | 402.4 | 469.0 |

Database round trips above include the client-to-pooler network. EXPLAIN ANALYZE measured 7.832 ms server execution for workspace listing and 10.721 ms for entitlement lookup on the small rollback fixture. The browser measurement includes HTTP, SSR, Auth and the restricted transaction. These measurements describe the tested fixture size and location. [Plans and database samples](workspace-check.json) · [Auth measurements](auth-check.json) · [Protected route](route-latency.json) · [Screenshots](verification/)

## Environment and P02 handoff

Keep `.env.local` private. The sanitized template lists every setting. The existing four Supabase entries are configured. The owner-confirmed `CCB_NEW_PROJECT_REF` pins the target and `CCB_WORKSPACE_DATABASE_URL` contains the generated restricted login. `CCB_OLD_PROJECT_REF` is an optional extra deny check. `DATABASE_URL` is for verification/provisioning only. The public project URL and publishable key come from Supabase Connect and API keys. The secret key comes from the server-side API keys page and the owner DSN from Connect → Session pooler. Preserve password URL encoding. [Supabase session-pooler and certificate configuration](https://supabase.com/docs/guides/database/connecting-to-postgres)

P02 can use the prepared `scripts/p01-provision-accounts.mjs` on explicit account-provisioning authorization. Without `--apply` it only validates the plan. Apply mode uses Auth Admin, a private operation manifest, unique random passwords and admin-set operation identifiers. The private directory uses owner permissions on Unix or a checked ACL on Windows. Resume validates previously created identities and never overwrites an unrelated account. An interrupted run with a stale lock requires verification that the earlier process has ended before clearing its lock. After Auth provisioning, use the package's `02_BIND_TEN_DEMO_ACCOUNTS.sql` and `03_VERIFY_TEN_DEMO_ACCOUNTS.sql` on the same pinned internal target. The package reserves Creator 01–04, Brand 01–03 and Agent 01–03. Internal grants have separate expiry and confer no financial or Admin role.

## Changed-file inventory

- Environment and dependencies: `.env.local` (private), `.env.example`, `.gitignore`, `package.json`, `pnpm-lock.yaml`, `next.config.mjs`.
- Data foundation under `lib/foundation/`: `config.ts`, `postgres.ts`, `supabase-ca.crt`, `access.ts`, `reader.ts`, `browser-auth.ts`, `auth.server.ts`, `admin.server.ts`, `workspace.server.ts`, `fixture.server.ts`, `instagram.server.ts`.
- Routing: `proxy.ts`, `app/page.tsx`, `app/login/page.tsx`, `app/login/actions.ts`, `app/account-recovery/page.tsx`, `app/brand-access/page.tsx`, `app/agent-access/page.tsx`, `app/demo-admin/page.tsx`, `app/zadmin/trust-access/page.tsx`, `app/media-kit/[handle]/page.tsx`, `app/portfolio/[handle]/page.tsx`.
- Components under `components/ccb/`: `participant-login.tsx`, `verified-workspace.tsx`, `agent-access-fixture.tsx` (relocated).
- Scripts: `p01-catalog.mjs`, `p01-provision-reader.mjs`, `p01-provision-accounts.mjs`, `p01-workspace-check.mjs`, `p01-auth-check.mjs`, `p01-browser-session.mjs`, `verify-p01-browser.mjs`. Tests: `tests/p01-foundation.test.mjs`.
- Documentation: this directory, its verification evidence, the master progress log and production integration roadmap. Inventory is based on work performed. The supplied migrations were preserved.

[Instagram settings and token handoff](INSTAGRAM.md) · [Sanitized environment template](../../../.env.example)

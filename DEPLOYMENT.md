# CCB India internal deployment

Use the repository root containing `package.json`. The existing internal database must already be provisioned. Installation, tests and builds require no database credentials or migrations.

## Clean checkout

Use Node 24.x with Corepack and the pinned pnpm 12.3.4. The F04 tokenizer has been tested on ICU 77.1 and 78.3. Check the runtime with `node -p "process.versions.icu"` before changing Node images.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm test
corepack pnpm typecheck
corepack pnpm build
```

## Vercel Production and protected Preview

The production branch is main. Use `internal-preview` for the protected Preview. Check automatic deployments before pushing. Restrict access to internal deployments. Scope Preview credentials to trusted branches only. Keep Vercel system variables enabled. Production supports the sign-in pages and invitation activation. The existing internal workspace entitlement gate rejects Production, even with a valid session. Use Preview for authenticated dashboards, internal Instagram, finance and Trends. Never override those guards.

| Setting | Value |
| --- | --- |
| Framework / root | Next.js / `.` |
| Node.js | 24.x |
| Package manager | `ENABLE_EXPERIMENTAL_COREPACK=1` |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build` |
| Output directory | Framework default, no override |

For this release, set the web variables below on **Preview → internal-preview** only. Leave Production unchanged. Use the existing restricted connection strings from the trusted local environment. Leave Development for local use. Use a fresh Preview build after changes.

| Variable | Value or source |
| --- | --- |
| `CCB_ENVIRONMENT` | `production` in Production and `internal_test` in Preview |
| `CCB_NEW_PROJECT_REF` | `xwywyiinrwjelzcwwgyb` |
| `NEXT_PUBLIC_SUPABASE_URL` | HTTPS project URL for that reference |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Matching Supabase publishable key |
| `CCB_WORKSPACE_DATABASE_URL` | Restricted `ccb_p01_reader` login |
| `CCB_PROFILE_DATABASE_URL` | Restricted `ccb_p02_profile` login |
| `CCB_F04_STORAGE`, `CCB_F04_READ`, `CCB_F04_LINKS` | Each `1` in protected Preview only |
| `CCB_F04_MARKETS` | `IN,GB` in protected Preview only |

In Supabase, get the project reference under Project Settings, the URL from Connect and the publishable key from Settings / API Keys. Use raw values without surrounding quotes, spaces or newlines. Never substitute the service key or a privileged connection. The restricted role passwords come from the existing approved local secrets.

The build checks the project reference, matching URL, key format, connection targets and restricted logins without making network calls. An incomplete deployment stops before compilation. A runtime mismatch returns a non-cacheable 503 on account routes. Inspect server logs for setting names. Do not manually set VERCEL, VERCEL_ENV or DEPLOYMENT_ENV to work around deployment restrictions. A change to settings does not update an existing deployment.

Use the Supabase session pooler on port 5432 with database `postgres`, username `role.projectref` and a URL-encoded password. Direct connections on 5432 use the role alone. The public TLS certificate is bundled. `CCB_OLD_PROJECT_REF` is an optional denylist identifier only. Keep billing in simulator mode. Never copy the entire local environment into Vercel. Keep DATABASE_URL and SUPABASE_SECRET_KEY off Preview. Only the protected assigned mode below needs the restricted Instagram password and test credentials.

## Sign-in and workspace access

1. Keep `main` as the Production branch. Use the same reviewed commit on a trusted branch such as `internal-preview`. Enable Vercel Authentication for Preview and use the project's protected branch URL.
2. Check that the five Supabase variables above apply to that Preview branch and that no branch-specific value overrides them. Set `CCB_ENVIRONMENT=internal_test` for Preview. Leave `DEPLOYMENT_ENV` unset. Create a fresh Preview deployment after changing settings.
3. Open the Preview URL directly. Use `/login` for Creator, `/brand-access` for Brand or `/agent-access` for Agency. Sign in on that host. The production site's session cookie does not transfer between hostnames.
4. The app verifies the Supabase user, maps the subject to an application account and checks the selected workspace and its entitlements. Missing membership, deployment restrictions and failed queries have separate responses. A restricted message means an eligible membership was found but the runtime disallows internal access. Do not change memberships or spoof the environment.
5. For a temporary error, search function logs for `[CCB] Workspace resolution failed`. The connection stage uses `CCB_WORKSPACE_DATABASE_URL`. The profile query during dashboard loading also runs under this reader. `CCB_PROFILE_DATABASE_URL` is a separate identity workflow connection. Check the login and encoded password for 28P01, pooler host and port for timeouts, and the existing restricted role grants for 42501. Never substitute owner credentials.

## Migration 69

Scope these server variables to **Preview → internal-preview**. Restrict the branch to trusted code before exposing credentials. Sign in and use discovery and settings on the same protected branch or deployment address.

| Variable | Source |
| --- | --- |
| `CCB_F05_INTERNAL_DIRECTORY_69` | `1` for the approved internal release, `0` for a deliberate pause. The former 68 flag has no effect. |
| `CCB_F05_AUDIENCE_70A` | Leave unset or `0`. Only after separate database and disclosure approval may this server flag be set to `1` for the protected `internal-preview` branch with Migration 69 active. |
| `CCB_F05_PROTECTED_PREVIEW_HOST` | Set once to the stable branch alias from `VERCEL_BRANCH_URL`, without protocol, slash or path. Leave this value unchanged across deployments. |
| `CCB_F05_REVIEW_SECRET` | Existing stable, independent, random server secret of at least 32 characters. Mark sensitive. Changing it invalidates open forms. |

Keep Vercel Authentication and system variables enabled. Vercel supplies `VERCEL_BRANCH_URL` and `VERCEL_URL` automatically. Each Preview accepts its pinned branch alias and its own exact generated deployment hostname. If the deployment hostname is absent or malformed, only the pinned alias works. A missing or mismatched branch pin disables both. Open a direct HTTPS link and sign in on that host. A different deployment, toolbar address or cross-host Origin cannot authorize a request.

The build checks the release configuration. Requests independently check the HTTPS origin, session, membership, entitlements and SQL grant. The build cannot verify provider approval, database activation or individual consent. Keep operator credentials off Preview and leave database grants untouched.

## Assigned Instagram on Vercel and Supabase

Use Vercel Authentication and the protected Git branch internal-preview only. In Settings → Environment Variables, select Preview and that specific branch. Keep system variables enabled, including VERCEL_GIT_COMMIT_REF. Do not share test credentials with Production or untrusted branches.

- CCB_INSTAGRAM_WORKER_PASSWORD is the raw password of the existing restricted ccb_p09_worker role. Use only the password field from the approved local .ccb-private/instagram-runtime.json in a sensitive variable. Never upload the file or key. The worker uses the validated CCB_WORKSPACE_DATABASE_URL host and TLS settings, replacing the reader login with the restricted worker login.
- Use CCB_ENVIRONMENT=internal_test and the approved project settings above. Keep the existing INSTAGRAM_APP_ID, sensitive INSTAGRAM_APP_SECRET, INSTAGRAM_TEST_01_ACCOUNT_ID and sensitive INSTAGRAM_TEST_01_ACCESS_TOKEN from the matching Unified Login application. Use the same pair of names for 02–04 where assigned. Empty slots are allowed.
- Defaults are CCB_INSTAGRAM_CONNECTION_MODE=assigned, INSTAGRAM_LOGIN_MODE=unified and INSTAGRAM_API_VERSION=v27.0. Leave CCB_INSTAGRAM_WORKER_ORIGIN and CCB_INSTAGRAM_WORKER_SECRET unset. INSTAGRAM_REDIRECT_URI is unused by assigned mode.
- Deploy the reviewed revision to the protected Preview after setting variables. Sign in with the assigned Creator and select Connect Instagram. If previously connected using the local file vault or a replaced token, use Settings → Reconnect Instagram once. Check the progress and timestamp after reload. An unassigned Creator should see an assignment message.

The existing database stores a randomized authenticated reference only. Each new connection requires provider evidence and an owner-bound attempt. Disconnect revokes the database connection. It cannot remove the administrator's test variables or physically erase a retired file on another computer. Reconcile any logged legacy file cleanup on the original host.

The first page runs in the authenticated request. Next.js after continues the scoped job with a time budget between pages. The existing dashboard can resume a due checkpoint. This is request-driven, with no guarantee of periodic execution while the app is closed. Interactive OAuth still requires secure persistent token storage. Do not use a Vercel filesystem as a vault.

## Background work and Google Trends

Set `CCB_F04_INGEST=1`, `CCB_F04_SWEEP=1` and sensitive `CCB_F04_WORKER_DATABASE_URL` for the authorized Preview. Use the existing `ccb_f04_runner` login on the same session pooler. The default interval is 30 minutes and retention is 7 days. Optional settings are `CCB_F04_INTERVAL_MINUTES`, `CCB_F04_RETENTION_DAYS` and `CCB_F04_RETIRED_MARKETS`.

An authorized Trends read returns stored evidence. After the response, the Preview function can attempt one market refresh and one sweep. The database lease, provider cooldown and retry rules still apply. A later read shows new data. Instagram sync can continue after an owner request. Vercel can interrupt either job at the function deadline. Idle periods have no guaranteed ingestion, cleanup or P15 event processing. The persistent local schedulers and private event processor do not run on Preview. Never upload a vault or start a polling service during the build.

## Release verification

1. Confirm the Git revision and protected branch alias. An anonymous visit should encounter Vercel Authentication. Use separate browser profiles for the three roles. Verify reload, sign-out, workspace isolation and static assets on desktop and mobile.
2. Check an existing authorized Creator's settings and View as Brand. Compare each eligible metric to the Brand and Agency cards and profiles, including an unconnected viewer. Only messaging requires a connection. Check the full chart, consent expiry and the absence of incomplete audience data. Do not change a live grant for a smoke test.
3. Check profile management, messaging, connections, both Trends markets and assigned Instagram sync. Use a separately authorized disposable assignment for disconnect and reconnect tests. Never paste a token or a database password into a report.

## Git hygiene

Commit the sanitized template, lockfile and public CA. Keep local credentials, browser profiles, audit exports and screenshots on the trusted host. A fresh checkout excludes private verification artifacts and account manifests. Removing files from the index leaves earlier commits intact. Review historical access before changing repository visibility.

### Audience label pilot 70A

The internal test database already has 69 and 70A. Do not reinstall the design SQL. Use the two server flags only in the approved protected Preview scope. Confirm provider-use and privacy clearance, eligible internal account restrictions, pin retention and deletion rules, and a pilot end date before extending the release. Keep the pilot off in Production.

- Only the workspace runtime needs execute access to `ccb_private.f70_preferences(uuid)`, `f70_preview(uuid,text)` and `f70_insights(uuid,uuid,text)`. Only the profile writer needs `f70_save(uuid,bigint,bigint,text,bigint,text,boolean,boolean)`. Keep underlying tables and helpers private. Preserve existing 69 access and all 17 permissions.
- SQL must enforce eligibility, blocks, Instagram binding and scopes, consent, conflict, revocation, pins, expiry, current measured evidence, suppression and consistency between card and profile. The exact response is `{policy,labels,validUntil}` with policy `reported-leader-pilot-1`, at least one allowed adult age bucket or two-letter country code, and a deadline within 30 seconds of the statement clock. Return null when ineligible. Keep the full fraction reader separate.
- Verify the reviewed notice and proof on a deliberate Save with My Audience selected. A prior 69 Save cannot authorize labels. Performance-only saves and all withdrawals remain on 69. Verify fresh approval, withdrawal, expiration, eligible connected and unconnected viewers, blocked pairs and disabled states on the protected Preview after release approval.
- The database gate must remain authoritative. Pause it first and invalidate readers to stop disclosure. Return the Preview flag to `0` and rebuild. No labels are persisted by the application. No new credential or public environment variable is needed.

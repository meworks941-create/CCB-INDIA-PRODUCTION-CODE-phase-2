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

The production branch is main. Use a separate trusted branch for a protected Preview. Check automatic deployments before pushing. Restrict access to internal deployments. Scope Preview credentials to trusted branches only. Keep Vercel system variables enabled. Production supports the sign-in pages and invitation activation. The existing internal workspace entitlement gate rejects Production, even with a valid session. Use Preview for authenticated dashboards, internal Instagram, finance and Trends. Never override those guards.

| Setting | Value |
| --- | --- |
| Framework / root | Next.js / `.` |
| Node.js | 24.x |
| Package manager | `ENABLE_EXPERIMENTAL_COREPACK=1` |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build` |
| Output directory | Framework default, no override |

Set the five Supabase variables in **both Production and Preview** before building. Use the existing restricted connection strings from the trusted local environment. Leave Development for local use. Set Corepack for both targets. Redeploy each target after changes.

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

Use the Supabase session pooler on port 5432 with database `postgres`, username `role.projectref` and a URL-encoded password. Direct connections on 5432 use the role alone. The public TLS certificate is bundled. `CCB_OLD_PROJECT_REF` is an optional denylist identifier only. Keep billing in simulator mode. Never copy the entire local environment into Vercel. Keep `DATABASE_URL`, `SUPABASE_SECRET_KEY`, Meta tokens and worker logins off the Preview.

## Sign-in and workspace access

1. Keep `main` as the Production branch. Use the same reviewed commit on a trusted branch such as `internal-preview`. Enable Vercel Authentication for Preview and use the project's protected branch URL.
2. Check that the five Supabase variables above apply to that Preview branch and that no branch-specific value overrides them. Set `CCB_ENVIRONMENT=internal_test` for Preview. Leave `DEPLOYMENT_ENV` unset. Create a fresh Preview deployment after changing settings.
3. Open the Preview URL directly. Use `/login` for Creator, `/brand-access` for Brand or `/agent-access` for Agency. Sign in on that host. The production site's session cookie does not transfer between hostnames.
4. The app verifies the Supabase user, maps the subject to an application account and checks the selected workspace and its entitlements. Missing membership, deployment restrictions and failed queries have separate responses. A restricted message means an eligible membership was found but the runtime disallows internal access. Do not change memberships or spoof the environment.
5. For a temporary error, search function logs for `[CCB] Workspace resolution failed`. The connection stage uses `CCB_WORKSPACE_DATABASE_URL`. The profile query during dashboard loading also runs under this reader. `CCB_PROFILE_DATABASE_URL` is a separate identity workflow connection. Check the login and encoded password for 28P01, pooler host and port for timeouts, and the existing restricted role grants for 42501. Never substitute owner credentials.

## Persistent internal host

Vercel serves request-driven pages. It can display stored data. Keep the existing trusted Node application running with `pnpm start` on a persistent host for background work. That host needs the same internal web configuration and its existing private runtime files. No polling loops start during the build or inside Vercel functions.

- Keep Instagram account connection, token management, synchronization and disconnection on the application host with its protected `.ccb-private/instagram-runtime.json` and `.ccb-private/ig-secrets/` vault. A separate worker cannot give a Vercel request access to this filesystem. See `.env.example` for optional test account pairs. Keep the vault and its key private and backed up.
- Use the existing restricted `CCB_F04_WORKER_DATABASE_URL` (role `ccb_f04_runner`) on that host only. Preserve the approved `CCB_F04_INGEST`, `CCB_F04_SWEEP`, `CCB_F04_INTERVAL_MINUTES`, `CCB_F04_RETENTION_DAYS` and optional `CCB_F04_RETIRED_MARKETS` values. The sample defaults to inactive ingestion.
- Run the existing event processor separately with `node scripts/p15-worker.mjs --watch` and its protected events runtime. Do not start workers from an install or build command.

## Git hygiene

Commit the sanitized template, lockfile and public CA. Keep local credentials, browser profiles, audit exports and screenshots on the trusted host. A fresh checkout excludes private verification artifacts and account manifests. Removing files from the index leaves earlier commits intact. Review historical access before changing repository visibility.

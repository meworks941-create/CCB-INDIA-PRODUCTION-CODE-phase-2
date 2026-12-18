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

## Protected Vercel Preview

Use a private repository and a trusted non-production branch. Check automatic deployments before pushing. Restrict Preview access and scope credentials to trusted branches only. Keep Vercel system variables enabled. The internal Instagram, finance and Trends guards reject production. Never override those guards.

| Setting | Value |
| --- | --- |
| Framework / root | Next.js / `.` |
| Node.js | 24.x |
| Package manager | `ENABLE_EXPERIMENTAL_COREPACK=1` |
| Install command | `pnpm install --frozen-lockfile` |
| Build command | `pnpm build` |
| Output directory | Framework default, no override |

Set these in Preview before building. Redeploy after changing public variables.

| Variable | Value or source |
| --- | --- |
| `CCB_ENVIRONMENT` | `internal_test` |
| `CCB_NEW_PROJECT_REF` | `xwywyiinrwjelzcwwgyb` |
| `NEXT_PUBLIC_SUPABASE_URL` | HTTPS project URL for that reference |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Matching Supabase publishable key |
| `CCB_WORKSPACE_DATABASE_URL` | Restricted `ccb_p01_reader` login |
| `CCB_PROFILE_DATABASE_URL` | Restricted `ccb_p02_profile` login |
| `CCB_F04_STORAGE`, `CCB_F04_READ`, `CCB_F04_LINKS` | Each `1` for internal Trends access |
| `CCB_F04_MARKETS` | `IN,GB` for the existing internal markets |

Use the Supabase session pooler on port 5432 with database `postgres`, username `role.projectref` and a URL-encoded password. Direct connections on 5432 use the role alone. The public TLS certificate is bundled. `CCB_OLD_PROJECT_REF` is an optional denylist identifier only. Keep billing in simulator mode. Never copy the entire local environment into Vercel. Keep `DATABASE_URL`, `SUPABASE_SECRET_KEY`, Meta tokens and worker logins off the Preview.

## Persistent internal host

Vercel serves request-driven pages. It can display stored data. Keep the existing trusted Node application running with `pnpm start` on a persistent host for background work. That host needs the same internal web configuration and its existing private runtime files. No polling loops start during the build or inside Vercel functions.

- Keep Instagram account connection, token management, synchronization and disconnection on the application host with its protected `.ccb-private/instagram-runtime.json` and `.ccb-private/ig-secrets/` vault. A separate worker cannot give a Vercel request access to this filesystem. See `.env.example` for optional test account pairs. Keep the vault and its key private and backed up.
- Use the existing restricted `CCB_F04_WORKER_DATABASE_URL` (role `ccb_f04_runner`) on that host only. Preserve the approved `CCB_F04_INGEST`, `CCB_F04_SWEEP`, `CCB_F04_INTERVAL_MINUTES`, `CCB_F04_RETENTION_DAYS` and optional `CCB_F04_RETIRED_MARKETS` values. The sample defaults to inactive ingestion.
- Run the existing event processor separately with `node scripts/p15-worker.mjs --watch` and its protected events runtime. Do not start workers from an install or build command.

## Git hygiene

Commit the sanitized template, lockfile and public CA. Keep local credentials, browser profiles, audit exports and screenshots on the trusted host. A fresh checkout excludes private verification artifacts and account manifests. Removing files from the index leaves earlier commits intact. Review historical access before changing repository visibility.

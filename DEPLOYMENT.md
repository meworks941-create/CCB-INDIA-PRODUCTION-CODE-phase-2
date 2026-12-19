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

Use the Supabase session pooler on port 5432 with database `postgres`, username `role.projectref` and a URL-encoded password. Direct connections on 5432 use the role alone. The public TLS certificate is bundled. `CCB_OLD_PROJECT_REF` is an optional denylist identifier only. Keep billing in simulator mode. Never copy the entire local environment into Vercel. Keep DATABASE_URL and SUPABASE_SECRET_KEY off Preview. Only the protected assigned mode below needs the restricted Instagram password and test credentials.

## Sign-in and workspace access

1. Keep `main` as the Production branch. Use the same reviewed commit on a trusted branch such as `internal-preview`. Enable Vercel Authentication for Preview and use the project's protected branch URL.
2. Check that the five Supabase variables above apply to that Preview branch and that no branch-specific value overrides them. Set `CCB_ENVIRONMENT=internal_test` for Preview. Leave `DEPLOYMENT_ENV` unset. Create a fresh Preview deployment after changing settings.
3. Open the Preview URL directly. Use `/login` for Creator, `/brand-access` for Brand or `/agent-access` for Agency. Sign in on that host. The production site's session cookie does not transfer between hostnames.
4. The app verifies the Supabase user, maps the subject to an application account and checks the selected workspace and its entitlements. Missing membership, deployment restrictions and failed queries have separate responses. A restricted message means an eligible membership was found but the runtime disallows internal access. Do not change memberships or spoof the environment.
5. For a temporary error, search function logs for `[CCB] Workspace resolution failed`. The connection stage uses `CCB_WORKSPACE_DATABASE_URL`. The profile query during dashboard loading also runs under this reader. `CCB_PROFILE_DATABASE_URL` is a separate identity workflow connection. Check the login and encoded password for 28P01, pooler host and port for timeouts, and the existing restricted role grants for 42501. Never substitute owner credentials.

## Persistent internal host

Vercel serves request-driven pages. It can display stored data. Keep the existing trusted Node application running with `pnpm start` on a persistent host for background work. That host needs the same internal web configuration and its existing private runtime files. No polling loops start during the build or inside Vercel functions.

- Keep the encrypted file vault on the trusted host. Assigned Preview uses the protected server environment instead. For a separate protected web deployment, configure the Instagram worker connection below.
- Use the existing restricted `CCB_F04_WORKER_DATABASE_URL` (role `ccb_f04_runner`) on that host only. Preserve the approved `CCB_F04_INGEST`, `CCB_F04_SWEEP`, `CCB_F04_INTERVAL_MINUTES`, `CCB_F04_RETENTION_DAYS` and optional `CCB_F04_RETIRED_MARKETS` values. The sample defaults to inactive ingestion.
- Run the existing event processor separately with `node scripts/p15-worker.mjs --watch` and its protected events runtime. Do not start workers from an install or build command.

## Assigned Instagram on Vercel and Supabase

Use Vercel Authentication and the protected Git branch internal-preview only. In Settings → Environment Variables, select Preview and that specific branch. Keep system variables enabled, including VERCEL_GIT_COMMIT_REF. Do not share test credentials with Production or untrusted branches.

- CCB_INSTAGRAM_WORKER_PASSWORD is the raw password of the existing restricted ccb_p09_worker role. Use only the password field from the approved local .ccb-private/instagram-runtime.json in a sensitive variable. Never upload the file or key. The worker uses the validated CCB_WORKSPACE_DATABASE_URL host and TLS settings, replacing the reader login with the restricted worker login.
- Use CCB_ENVIRONMENT=internal_test and the approved project settings above. Keep the existing INSTAGRAM_APP_ID, sensitive INSTAGRAM_APP_SECRET, INSTAGRAM_TEST_01_ACCOUNT_ID and sensitive INSTAGRAM_TEST_01_ACCESS_TOKEN from the matching Unified Login application. Use the same pair of names for 02–04 where assigned. Empty slots are allowed.
- Defaults are CCB_INSTAGRAM_CONNECTION_MODE=assigned, INSTAGRAM_LOGIN_MODE=unified and INSTAGRAM_API_VERSION=v27.0. Leave CCB_INSTAGRAM_WORKER_ORIGIN and CCB_INSTAGRAM_WORKER_SECRET unset. INSTAGRAM_REDIRECT_URI is unused by assigned mode.
- Deploy the reviewed revision to the protected Preview after setting variables. Sign in with the assigned Creator and select Connect Instagram. If previously connected using the local file vault or a replaced token, use Settings → Reconnect Instagram once. Check the progress and timestamp after reload. An unassigned Creator should see an assignment message.

The existing database stores a randomized authenticated reference only. Each new connection requires provider evidence and an owner-bound attempt. Disconnect revokes the database connection. It cannot remove the administrator's test variables or physically erase a retired file on another computer. Reconcile any logged legacy file cleanup on the original host.

The first page runs in the authenticated request. Next.js after continues the scoped job with a time budget between pages. The existing dashboard can resume a due checkpoint. This is request-driven, with no guarantee of periodic execution while the app is closed. Interactive OAuth still requires secure persistent token storage. Do not use a Vercel filesystem as a vault.

## Existing relay mode only (separate from assigned Preview)

The web deployment cannot access the persistent host's filesystem. A separate worker process alone only consumes pending jobs. The optional server-to-server endpoint also lets the web application authorize a connection and retire vault references. No schema changes are needed.

1. Deploy the same revision to the trusted persistent Node host with its existing restricted database logins, private Instagram runtime, vault and scheduler. Keep its internal project pin, production exclusions and retention settings. Start with `pnpm start`. Expose only the worker POST path `/api/instagram/worker` over TLS to the web backend. Restrict ingress, redact request bodies and headers, and limit the body to 10 KB. Do not publish the rest of the worker host. Keep clocks synchronized.
2. Set `CCB_INSTAGRAM_WORKER_SECRET` to the same independent, randomly generated 32-byte secret encoded as 64 lowercase hex characters on the worker and trusted Preview. Inject it through each platform's secret manager. Never use an app secret, database password or vault key for this purpose. Only Preview gets `CCB_INSTAGRAM_WORKER_ORIGIN`, the worker's exact HTTPS origin with no trailing slash, path or credentials. Leave it unset on the worker. The worker endpoint is deliberately unavailable on Vercel.
3. On both services set `INSTAGRAM_APP_ID`, `INSTAGRAM_API_VERSION=v27.0` and the same explicit connection mode below. Keep `INSTAGRAM_APP_SECRET` on the persistent host only. Use the app credentials appropriate to the selected login route. Do not mix routes.
4. Optional branding link: set `NEXT_PUBLIC_CCB_PRIVACY_URL` to the approved public HTTPS policy URL before building. Check the same URL in Meta's dashboard. No standalone policy, terms, deletion URL or contact address has been invented. Use the owner's existing public documents.
5. Rebuild the protected Preview and restart the persistent service after configuration. Use a stable Preview hostname, not an ephemeral commit URL. Do not set VERCEL_ENV manually. For a single trusted persistent Next host omit both worker variables and keep the local vault.

### Choose one connection mode

- **Assigned internal testing**: `CCB_INSTAGRAM_CONNECTION_MODE=assigned` and `INSTAGRAM_LOGIN_MODE=unified` on both hosts. This is the legacy default when unset. Set the existing `INSTAGRAM_TEST_01_ACCOUNT_ID` and `INSTAGRAM_TEST_01_ACCESS_TOKEN` pair on the worker only. Repeat with 02 through 04 as needed. A slot is tied to its existing demo Creator. Each reconnect verifies provider assignment. This flow does not open a consumer OAuth dialog or let a user choose a different account. Keep the existing Unified Login configuration and its assigned-account permissions.
- **Interactive Instagram Login**: `CCB_INSTAGRAM_CONNECTION_MODE=oauth` on both hosts. Set `INSTAGRAM_REDIRECT_URI` on both to the exact stable HTTPS Preview origin plus `/instagram/callback`. Register this exact URI under the corresponding Instagram Login application in Meta. Use its Instagram app ID and secret. Do not point this at a Supabase callback or use a Facebook Login configuration ID as the Instagram client ID. Use the same hostname for sign-in and callback so that the secure session and nonce cookies return. The existing flow requests only `instagram_business_basic` and `instagram_business_manage_insights`. Ensure both are available for the selected login product and reviewer accounts before recording. No Facebook public profile, publishing, advertising or messaging scopes are added.

### Verification after provisioning

Use a designated internal Creator, confirm only one Connect action, cancel once, retry and authorize a professional account. Check the authenticated return, pending job, subsequent real observations and reload. Disconnect through Settings and ensure the worker removes the retired reference. Retry the same identity and then a different eligible identity after disconnect, checking that a different Creator cannot claim an already owned identity. Watch for a cleanup warning if the database revocation succeeded but the private host was unreachable. In that case the operator must reconcile the retired vault reference before claiming physical deletion. Do not repeat an erasure automatically.

The worker receives signed, short-lived requests. OAuth requires a current session and one-time state. The database separately checks the attempt, Creator, account ownership and connection generation at bind time. A stored authorization does not permit commercial disclosure. An internal reviewer needs legitimate access to the protected Preview and a provisioned eligible workspace. Do not disable the Production restrictions for a screencast.

## Existing relay checklist only

The observed Vercel project is **ccb-india-production-code-phase-2**. Under Settings → Build and Deployment, use the Node 24.x runtime tested here. The project currently reports 26.x. No failure was attributed to that difference. Keep the root at the repository root. Under Settings → Environment Variables, choose Preview and restrict secrets to the trusted internal-preview branch. Confirm the current stable branch alias under Deployments before registering callbacks. The alias observed in this review was https://ccb-india-production-code-phase-2-git-in-d597e2-meworks941-6944.vercel.app.

Skip this checklist for Vercel-only assigned mode. The core web setting names were present in both targets. The worker origin, worker shared secret, connection mode, login mode and API version names were absent. Only origin and secret are mandatory additions for the remote assigned path if defaults are used. No secret value was inspected in Vercel. Environment changes require a new deployment.

| Setting or resource | Source and placement |
| --- | --- |
| CCB_INSTAGRAM_WORKER_ORIGIN | Obtain the HTTPS service origin from the persistent host's networking or domain settings after serving this revision. Put the origin on protected Preview only. Never use the Vercel app itself, a local URL or a Supabase URL. |
| CCB_INSTAGRAM_WORKER_SECRET | Generate 32 random bytes with a password manager or secrets manager, encoded as 64 lowercase hex digits. Save directly to the worker's secret manager and Vercel Preview as a sensitive value. |
| INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET | Use the Meta app matching the current account route. For assigned mode use the already working local configuration. For interactive mode use the Instagram Login application settings. Set the ID on both and secret on worker only. |
| CCB_INSTAGRAM_CONNECTION_MODE, INSTAGRAM_LOGIN_MODE, INSTAGRAM_API_VERSION | Set assigned, unified and v27.0 respectively for existing slots on both hosts. For interactive mode use oauth and omit the assigned login mode. |
| INSTAGRAM_REDIRECT_URI | Interactive mode only. Append /instagram/callback to the confirmed branch origin. Register the identical URI with the Instagram Login app and set it on both services. |
| INSTAGRAM_TEST_01_ACCOUNT_ID and INSTAGRAM_TEST_01_ACCESS_TOKEN | Use the existing authorized pair on the persistent service for assigned mode and repeat for 02. Slots 03 and 04 are optional. Do not copy these into Vercel. |
| Private runtime and token files | Use the existing .ccb-private/instagram-runtime.json and entire ig-secrets directory together on a durable encrypted volume in the worker working directory. Keep access limited to the service identity. Do not regenerate the vault key. |

The persistent host needs the same internal project and restricted web settings, including CCB_ENVIRONMENT=internal_test, and no Vercel system variables. Build from the same revision, then start the normal Node server under supervision. Route only POST /api/instagram/worker through an HTTPS reverse proxy that preserves the body, Content-Length, Content-Type, X-CCB-Time and X-CCB-Signature. Disable request body logging. Keep the service up for the scheduler. Confirm the worker startup line and test a signed assigned request before recording. Do not run a second independent vault against the same credential references.

Vercel also listed names for privileged database credentials, worker credentials, app secrets and slot tokens. Review consumers before removing worker-only values from web targets. No Vercel variables were edited here. Keep Production guardrails intact. Pushing main does not activate internal dashboards on the Production hostname.

## Git hygiene

Commit the sanitized template, lockfile and public CA. Keep local credentials, browser profiles, audit exports and screenshots on the trusted host. A fresh checkout excludes private verification artifacts and account manifests. Removing files from the index leaves earlier commits intact. Review historical access before changing repository visibility.

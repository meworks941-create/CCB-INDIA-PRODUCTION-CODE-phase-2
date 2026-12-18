# P09 Instagram sync

**17 December 2026.** [Current configuration, verification and recovery](LIVE-DIAGNOSIS.md) supersede the original route, manual sync, eligibility and no-data statements below. Unified Login is the internal default. Creator 01 connected through the authenticated workspace. Both the initial import and a resumed incremental import committed real measurements with partial metric coverage.

## Historical implementation notes

13 December 2026 · Hosted on xwywyiinrwjelzcwwgyb. Internal verification only. No Meta calls.

### Deployment record

After explicit approval, the existing schema passed target, dependency and compatibility checks and a transaction rehearsal. All four reviewed increments and the restricted worker were committed together once. No base schema or account provisioning was rerun. The zero-account Instagram inventory is unchanged after the rollback fixtures. The initial ten semantic definitions and mappings became fourteen each after the scoped 04200 correction. All ten workspace identities remain available. Slots 01–04 map one-to-one to Creator 01–04. None is configured. Each has zero verified days.

See [recovery and key rotation](RECOVERY.md). The installation steps are historical for this project. Do not run them again. SHA-256 prefixes of the reviewed LF sources, in order, were 0e766ebecde8, 1d5c971a52f4, 192995922a70 and 26fedcc8fb17.

| Increment | Installed change |
| --- | --- |
| 03800 | Exact Creator ownership, one-time session proof, connection generations, service identity, disconnect and job deduplication |
| 03900 | Ten semantic definitions and provisional provider mappings, worker lease and atomic page commit, correction and retention paths |
| 04000 | Owner-only bounded read and versioned commands for Creator tools |
| 04100 | Released professional facts, verified media, specific Brand releases, commercial delivery outcomes and portfolio preview |
| 04200 | Rehearsed and applied once after the 838-test checkpoint. Internal slot guard, scoped claims, profile, history, four account totals, progress and owner preferences. Same worker permissions, function signatures, tables and RLS |

The internal helper scripts/p09-internal.mjs checks project and deployment flags before installation. Its --apply option requires separate authorization. The worker uses a dedicated no-inherit login with narrow function execution. Web readers use the P01 restricted role. Writes use the P02 subject-bound transaction. The worker does not use the project owner login for runtime jobs. Server token files are AES-256-GCM encrypted with a random nonce and reference as additional authenticated data. The key and login are outside the database under the ignored .ccb-private directory. This is a single-server internal mechanism. Before multi-host use, require managed keys, key rotation, filesystem ACL checks, an orphan-secret reconciler and log redaction at the HTTPS ingress.

## Provider contract and settings

[Meta Business Login for Instagram](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login/) describes the authorization-code exchange, granted permissions, scoped user identifier, long-lived tokens and refresh after the first 24 hours while valid. [Meta Insights](https://developers.facebook.com/docs/instagram-platform/insights/) describes professional account eligibility, thresholds on some data, empty datasets and a user-metric history ceiling of up to 90 days. [Graph version indicator](https://developers.facebook.com/docs/graph-api/changelog/v27.0) listed v27.0, though the retrieved changelog body showed v26.0. The [insights reference](https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/insights/) informs the candidate requests. The v27.0 selection is provisional until exercised with the app. No App Review or broad user access is implied.

### Internal sync instructions

Use the existing server-only project/.env.local. For each available professional tester, copy the scoped Instagram account ID and its corresponding authorized Instagram Login token from the same Meta app tester authorization. Use the ID returned for this authorized profile. A handle, password, Facebook Page ID or CCB ID cannot substitute. Add only the pairs you have.

| Authenticated Creator | Account variable | Token variable |
|---|---|---|
| ccb-demo-creator01 | INSTAGRAM_TEST_01_ACCOUNT_ID | INSTAGRAM_TEST_01_ACCESS_TOKEN |
| ccb-demo-creator02 | INSTAGRAM_TEST_02_ACCOUNT_ID | INSTAGRAM_TEST_02_ACCESS_TOKEN |
| ccb-demo-creator03 | INSTAGRAM_TEST_03_ACCOUNT_ID | INSTAGRAM_TEST_03_ACCESS_TOKEN |
| ccb-demo-creator04 | INSTAGRAM_TEST_04_ACCOUNT_ID | INSTAGRAM_TEST_04_ACCESS_TOKEN |

Restart the application server after editing. Sign into that Creator with CCB email and password. Choose **Overview → Sync Instagram Data**. No browser field can edit configuration. Zero to four complete pairs are supported. Missing, malformed, incomplete and duplicate assignments fail closed. Update a rejected token on the server, restart and retry. No new Creator ID variables are needed. Only the assigned account can be synchronized. Production environment markers disable this adapter and the database slot resolver requires the designated internal project in internal test mode.

INSTAGRAM_APP_ID is an optional pin from the Instagram app dashboard. If absent the issuer must still be proven by token inspection. INSTAGRAM_API_VERSION defaults to v27.0 for internal sync. INSTAGRAM_RETENTION_DAYS defaults to 60 and accepts 1–60. The token must prove the matching identity, valid expiry and exactly instagram_business_basic and instagram_business_manage_insights. Live verification of the inspection endpoint and identity namespace remains pending. No app secret or redirect is needed for this path. Never use NEXT_PUBLIC_ variables for these values.

For future OAuth set INSTAGRAM_APP_ID, INSTAGRAM_API_VERSION=v27.0, INSTAGRAM_APP_SECRET from the same app and INSTAGRAM_REDIRECT_URI to the exact registered HTTPS origin plus /instagram/callback. Session ID, subject, nonce cookie and random state are bound by digest. A ten-minute attempt is consumed before token exchange. No documented PKCE support was assumed. Supabase email/password sign-in stays separate. No advertising, publishing or messaging scopes are requested.

## Availability matrix

All rows use Instagram Login v27.0 with a professional Business or Creator account. Basic means instagram_business_basic. Insights adds instagram_business_manage_insights. All rows remain provider-unverified for all slots.

| Endpoint and fields | Permission | Basis and meaning | History and limitations |
| --- | --- | --- | --- |
| /me id, username, account_type | Basic | Scoped identity and metadata | Current only. Compare exact IDs as text |
| /me followers_count, media_count | Basic | Account balances in followers and posts | Observed snapshots only. No daily backfill |
| /{id}/insights reach | Insights | Day, unique accounts, provider end time | Up to 28 days per query within internal limit. No sums across days |
| /{id}/insights total_value | Insights | Requested account reach, views, interactions and profile visits in complete India-day windows | 7, 14, 30 and 60 days plus compatible previous periods inside retention. No sums of daily uniques |
| /{id}/media | Basic | Published time, product, format, caption, permitted permalink | At most 40 pages of 5. No image, video or signed URL storage |
| /{media}/insights views, reach | Insights | Lifetime repeated views and per-post accounts reached | Latest compatible lifetime set per post. No fixed-age reconstruction |
| /{media}/insights total_interactions, likes, comments, shares, saved | Insights | Lifetime actions and partial components | Component totals never substitute for the total |
| /{id}/insights follower_demographics, reached_audience_demographics, engaged_audience_demographics | Insights | Separate counts per population and age, gender, country or city | Lifetime endpoint with last_30_days request. Marginals only. Coverage unknown |
| /{id}/insights online_followers | Insights | Aggregate hourly count | Single compatible response only. Unknown source zone. No synthetic weekday |
| Flows, campaign conversions, fixed-age performance, complete distribution shares, paid split and watch-time series | Unavailable | No qualified adapter evidence | No inferred values or ROI |

Zero is a measured value. Missing, withheld and unsupported are excluded from arithmetic. Transport errors distinguish invalid, expired, temporary, rate-limited, unsupported and permission-denied responses. Dataset and page-level failure summaries do not yet preserve every missing-value reason down to each displayed cell.

## Processing and resume

The dashboard verifies the session, membership, eligibility and feature access before resolving a slot. The credential adapter validates provider evidence and rechecks the owner before binding. A deliberate retry can reauthorize a retired connection using a fresh subject-bound proof. Internal acquisition and OAuth converge on the encrypted vault, scoped queue, page retrieval, structured writes and same owner and commercial readers. HTTPS transport avoids framework URL logging and redirects. The first page runs inline. A bounded server continuation drains the same job, and the browser polls every five seconds during a running sync. A server restart retains committed observations and checkpoints. Click Sync again or invoke node --env-file=.env.local scripts/p09-sync.mjs --work to drain due jobs. The optional --bootstrap CLI alone cannot restore retired identities. A changed credential on a claimed dashboard job uses the versioned rotation path. No scheduler was installed.

One live lease retrieves one page outside the transaction. A stable job and cursor resume each phase. Profile facts can appear before the last phase. Repeated requests in a 15-minute bucket coalesce. The reader never triggers a historical crawl. A recent run switches to a two-day incremental lookback. Older media can therefore remain stale until a deeper sweep. A media page costs one list call plus up to five per-post calls. No fixed throughput or two-minute guarantee was measured. A bounded retry backs off on temporary and rate-limit failures. Token rotation checks the credential version and the live generation. The commit rechecks the subject, generation and job fence before changing observations, batch, revision, cache and checkpoint.

The worker checks for a due job when invoked, including accounts without a recent job after six hours. It is not a continuously running scheduler. A profile commit trims old measurements and strips expired media metadata, preserving contractual keys and authored records. Disconnect retires credentials and cancels work. The separate Settings erase operation removes imported evidence and growth baselines, preserves authored drafts and contractual keys and retains the ownership binding to prevent reassignment. The code does not yet provide a scheduled sweep for disconnected accounts or a certified Meta signed deletion/deauthorization callback. Resolve the retention of reference IDs, backups and deletion receipts before onboarding real users. No raw response archive is created.

## Evidence and next checks

See [combined verification](../P09-P11-VERIFICATION.md), [Creator integration](../P10-creator-intelligence/README.md), [commercial integration](../P11-commercial-intelligence/README.md) and [read-only inventory](audit.json). The restricted pipeline check in scripts/p09-page-check.mjs injected controlled provider responses into processPage, used a real temporary encrypted token and advanced from profile to daily on a fresh worker invocation. An expired-token response retired the connection and removed that token. All writes rolled back. Database acknowledgement failures propagate without a second update to the lease. Preserve both possible credential files on an ambiguous rotation and reconcile after verifying the active generation.

[Mapped pipeline](mapped-pipeline.json) uses controlled provider responses, real worker claims and page writes, followed by a separate owner-read replay of those pages. Both transactions roll back. The hosted browser check covers the unconfigured path. No synthetic Instagram data was committed to a dashboard.

The [worker and hosted fixture results](hosted.json) cover real login permissions, encrypted test-token round trip, state replay, checkpoint resumption, stale leases, expiry, corrections, conflicts, scoped erasure and grant changes. Connection and revocation fixtures were rolled back. An isolated browser draft was removed after verification. Its immutable audit receipt was retained. Do not run disposable destructive suites against this project. Remaining risks include live provider behavior, crash recovery between filesystem and database operations, lost responses and high-contention races.


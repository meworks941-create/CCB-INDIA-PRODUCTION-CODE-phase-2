# P04 professional messaging and private Supabase Realtime

The authenticated Messages page retains the E03 desktop and mobile inbox, plain-text composer, safe link rendering, inbox search, unread filter, read-only presentation and paged message history. The recipient picker uses the same authorized E02 projection. Sending invokes the installed `send_message` command from the restricted login. The message, conversation sequence and event/outbox intent commit atomically. A client-generated operation UUID is retained on retry. Read watermarks are account-specific and monotonic. Ordinary disconnection retains eligible read-only history. A block denies the thread, inbox preview and unread count.

The same-origin `/social/live` event stream verifies the current session and workspace, then joins a private Supabase Broadcast topic for that authenticated subject. The Supabase JWT remains server-side. The Realtime RLS policy permits only the signed-in subject's topic. The server sets the access token before joining. Message and relationship triggers emit empty invalidations to currently authorized recipients. The client coalesces invalidations, re-reads canonical sequences and clears denied data. The connection is bounded and reauthorizes periodically, with a seven-second read fallback when Realtime is unavailable. No private domain table is added to a public Realtime publication and no message body, raw profile or analytics data is broadcast. [Supabase Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)

## Canonical persistence and changed files

- `database/increments/20261212001400_p03_p04_network.sql` adds bounded relationship/discovery, recipient and inbox projections and narrows conversation visibility.
- `20261212001500_p03_portfolio.sql` binds private drafts, draft items, immutable publications, publication heads and disclosure selections.
- `20261212001600_p04_realtime.sql` installs own-topic RLS and private invalidation triggers.
- `20261212001700_p03_p04_current_authority.sql` intersects published/current selections and restricts networking mutations to the command path.
- `20261212001800_p03_preview_parity.sql` aligns actual Brand and E06 preview authorization.
- `20261212001900_p03_consent_enum.sql` casts the disclosure audience to the installed participant enum.
- Server bindings are in `app/social/actions.ts`, `app/social/portfolio-actions.ts`, `app/social/live/route.ts`, `proxy.ts`, `app/portfolio/[handle]/page.tsx`, `app/media-kit/[handle]/page.tsx` and `lib/foundation/workspace.server.ts`.
- Models are in `lib/foundation/social-input.ts`, `social-model.ts`, `portfolio-model.ts` and `workspace-context.ts`.
- Authenticated UI changes are in `components/ccb/authenticated-workspace-pages.tsx`, `authorized-connections.tsx`, `authenticated-portfolio.tsx`, `authenticated-messaging.tsx` and `use-social-refresh.ts`.
- Deployment and verification use the `p03-p04-*.mjs` scripts, `p04-realtime-check.mjs`, `p04-access-check.mjs`, `p03-portfolio-diagnostic.mjs`, the extended `p02-final-check.mjs` and `tests/p03-p04-authenticated.test.mjs`.

The installer and original package migrations were preserved. The existing `ccb_workspace_runtime` role reads through scoped functions and the existing `ccb_p02_profile` login has command-only execution. No new login credential was required. All connections use the owner-confirmed internal project. P15–P16 retains notification worker integration.

## Database performance and regression

| Operation | Samples | Median ms | p95 ms |
| --- | ---: | ---: | ---: |
| Message insert with event and outbox intent | 11 | 68.2 | 439.0 |
| Inbox and unread projection | 10 | 67.8 | 103.5 |
| Paginated history | 10 | 67.8 | 87.9 |

EXPLAIN ANALYZE used the installed pair unique index, message sequence index and account-specific read position index. Measurements include local-to-hosted pooler round trips. They describe the small internal fixture and do not establish production capacity. [Hosted SQL results](../P03-connections-consent/database-results.json)

The full automated suite passed 798 tests including all 793 baseline tests. TypeScript and the optimized build passed. Realtime’s own-topic join succeeded with a real user session. A different user topic was denied with the same token. [P03 consent and relationship report](../P03-connections-consent/README.md)

## Hosted browser and race verification

Three permitted pairs exchanged marked messages in separate authenticated Chromium profiles. The restarted server read the same canonical histories and rejoined private channels. Creator peers could connect but had no Message action. The all-account restart run passed 85 Chromium checks across separate browser contexts. It exercised all ten sign-ins, recovered the expected histories and confirmed the Send button stays above the sticky navigation at 375 px. The standalone workspace overview and role isolation regression passed a separate 73 checks. Representative 1440 px and 375 px captures are grouped by the same real pair. [Desktop Creator and Brand thread](../P03-connections-consent/verification/1440-messages-0-4.png) and [mobile Agent and Brand thread](verification/375-messages-8-5.png). [Restart evidence](browser-results.json)

The authorized live channel delivered three messages from real browser forms to the recipient browser with median 3,882 ms and p95 6,869 ms. These samples include frontend submission, hosted database work, Broadcast, authorized reads and browser rendering. With the stream deliberately blocked, an authorized fallback delivered the marked message in 10,228 ms including stream discovery and transaction time. Removing the block restored private updates. [Live latency](realtime-latency.json) and [recovery](recovery-results.json)

Independent hosted connections exercised reciprocal requests, accept versus withdraw, accept versus block, concurrent first-message writes, send versus block and send versus membership change. The conflict tests preserved one accepted transition or a removed state as appropriate. Concurrent first messages acquired one conversation and unique sequences 1 and 2. The concurrency pair ended removed and its explicitly marked test history was retained. Send versus membership change used a rollback-only membership revocation. The write waited for the concurrent transaction and succeeded after rollback. A hosted rollback-only check confirmed that expiry or revoked membership denies both history and sending for the same previously authorized subject. [Current access checks](current-access-results.json) [Concurrent transactions](concurrency-results.json) and [rollback races](concurrency-rollback-results.json)

The final optimized artifact scan checked 502 build files for stored test passwords and configured server credentials. The scoped directory and private profile check passed. [Secret scan and restricted projection](final-check.json)

## Remaining boundaries

The installed event and outbox records capture in-app intent. Worker delivery remains P15-P16. The existing local-only database suites remain unverified because the Docker engine was unavailable. Hosted verification covered the internal participant set and controlled concurrency, with no production-scale traffic test. Realtime invalidations carry no content and subsequent reads enforce current authorization. The client refreshes while connected to revalidate cached display state.

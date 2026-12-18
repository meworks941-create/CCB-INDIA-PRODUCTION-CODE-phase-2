# F04 · Google Search trends for Creators

18 December 2026 · Application implementation and isolated verification complete. **Live integration remains gated.** The [pre-66 evaluation](PRE-66.md) is historical. Its automatic ten-country reader, Market Finder entry, shorter sample rule and previous browser results do not describe this release.

## What is available

Open **Creator → Content Studio → Trend Explorer**. The current configuration shows a paused notice. Compact placements stay hidden. There are no sample topics in the app. Once separately cleared and enabled, the same regional observations supply the private Studio view, Overview and Posting Intelligence.

- **Top 5** uses current, fresh topics. Matching post count, professional category and classified post count precede approximate searches, publication time and deterministic identity tie-breakers. Regional rows fill remaining places. No match score or view prediction is generated.
- **Current and Retained** support explicit country selection, category and normalized literal title search. The server filters and ranks before taking 20 rows. History pages contain at most 100 observed changes in generation order. Observation spacing is ordinal. An absence records departure from the feed. No interpolated volume or zero is inferred. The check time and Google attribution remain visible. Stale data suppresses picks and recommendations.
- **Instagram comparisons** are private. The current Creator's authorized P10 inputs cover up to 200 active posts over 60 days in the current connection generation. The closest valid lifetime observation to 168 hours in the inclusive 144–192 hour range wins, with the earlier observation winning an equal-distance tie. Conflicting same-time samples are excluded. Only the selected objective of views, reach or total interactions counts. Story lifetimes and unknown measurements are excluded. Paid promotion status is unknown. The first qualifying cohort among phrase, category and account needs at least five distinct posts in each of two formats. A unique highest median supports a suggestion. Ties and all-zero comparisons have no preferred format.
- **Use in Studio / Plan date** opens the shared editor. Title, optional suggestion, Creator-local day and selected reference remain editable. The default reference is the Google country page. The user saves explicitly through the restricted existing P10 action. A stable draft UUID and operation UUID permit identical retries. Changes produce a new operation. Edits carry the expected revision. A date creates a private plan in the existing monthly Calendar. References survive feed pruning because drafts retain their own URL. The existing limit of 100 active drafts remains. No article text, scheduled publishing or provider operation is created.
- **Access** uses verified Auth subject, eligible Creator membership, origin and Studio entitlements. The read-only repeatable-read workspace transaction obtains the profile, authorized P10 data and selected F04 region. Ranking runs after commit. Only the requested projection leaves the server. No personal cache is shared. Signed pagination binds participant, authorization, evidence, filters and ordered results. A mismatch, sweep or process-key change safely returns page one. Existing invalidation and visibility events clear results and superseded reads are discarded. The 17 permission keys, four groups, sharing rules, underlying Instagram engines and commercial restrictions are unchanged.

## Database compatibility and operation

The owner confirmed migration 66 installed and **8/8** post-install checks passed. That result was not independently rerun. The supplied package checksums matched. The previous 61 migration sources matched the supplied architecture inventory through 65. No missing sequence numbers were filled. The single reviewed source was placed unchanged in the increments directory. Its SHA-256 is `64ff8cf8bf84c7a751f2b33bea584a63919d81d10218b8a5266a65c77cdba77f`.

No database was contacted, migrated, provisioned or changed in this implementation pass. No migration runner, test installer, release ledger edit or rollback was executed. No static contract conflict was identified with the reviewed source. Actual installed grants and live function behavior remain unverified. Never reapply 66 on the installed project.

| Server configuration | Observed local state | Behavior |
|---|---|---|
| `CCB_F04_STORAGE` | Off | Master permission for ingest and serving stored trends |
| `CCB_F04_INGEST` | Off | Allows the lease-driven feed worker only with storage |
| `CCB_F04_READ` | Off | Allows the authorized reader only with storage |
| `CCB_F04_LINKS` | Off | Separately controls publisher parsing and display |
| `CCB_F04_SWEEP` | Off | Independent cleanup-only mode when ingestion stops. Ingestion always includes cleanup |
| `CCB_F04_MARKETS` | IN by default | Server allowlist. Select a country, otherwise use a single supported saved target, then IN when enabled |
| `CCB_F04_RETIRED_MARKETS` | None | Include previously enabled regions in cleanup |
| `CCB_F04_WORKER_DATABASE_URL` | Absent | Dedicated restricted login only |

Flags accept only literal `1` on the approved internal target. No environment files were edited. No Google fetch was made for this verification. Do not enable until a separate record covers usage terms, the observed no-store directive, persistence, market support and publisher-link rights. Public deployment, commercial Instagram disclosure, Market Finder integration, advertising, direct publishing and P17 remain outside this work.

### Worker handoff

1. After separate approval, use the existing restricted provisioning process for an isolated `ccb_f04_runner` LOGIN, NOINHERIT, with only the ability to assume `ccb_f04_worker`. No superuser, role administration, replication, RLS bypass, schema creation, table privileges or private analytics access. Verify effective privileges including PUBLIC and all inherited memberships on an authorized rehearsal instance. Keep the runner URL server-only, pinned to `xwywyiinrwjelzcwwgyb` using the verified direct or session pooler endpoint on 5432. Never reuse an application or other worker credential.
2. Use a long-running internal Node process with the tested Node 24.12.0 / ICU 77.1 tokenizer. Restart after approved configuration changes. Startup and periodic sweeps cover enabled and retired regions. The rotating scheduler considers one market every three seconds. The database controls eligibility, a 60-second global in-flight lease, 30-minute normal cadence and seven-day horizon. Unclaimed work makes no request. No browser tab is needed.
3. Short READ COMMITTED transactions set the local worker role. The adapter checks effective privileges and calls only `f04_claim`, `f04_finish` and `f04_sweep`. Network I/O follows claim commit and connection release. The fixed country endpoint uses a 12-second deadline, no credentials, redirects or response caching, 1 MiB decompressed maximum, strict UTF-8, bounded XML and 1–50 complete items. Self-links must match. No article requests or images. Unsupported search buckets remain unknown. Valid duplicate keys converge before finish.
4. SQL controls change-only transitions, global provider cooldown, backoff, lease expiry, pruning and caps of 50 current, 4,096 absent and 16,384 observations per country. Source-only changes do not create popularity events. The adapter retains the generation as decimal text and retries ambiguous commits with the same lease and payload. Monitor aggregate count drops, missing traffic, repeated failures, unsafe leases, sweep failures and lack of recent local success. Investigate manual pauses before resuming.
5. If rollback is necessary, stop ingestion and reader access, disable links, restart the internal process and retain authorized cleanup on every previously enabled region for the agreed retention interval. Leave private drafts and existing schema intact. No automatic fallback to the legacy loop. A database rollback requires independent authorization and the approved release procedure. Pruned observations cannot be backfilled from a current feed.

## Verification

| Local command | Exit | Result |
|---|---:|---|
| `node --test tests/*.test.mjs` before adaptation | 0 | 950 passed, including the stated 942 baseline and eight earlier F04 cases |
| `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/f04-66.test.mjs tests/f04-trends.test.mjs` | 0 | 30/30, comprising 22 active-contract tests and eight frozen legacy comparisons |
| `node --test tests/*.test.mjs` final | 0 | **972/972** in 14.319 s. Zero failures, cancellations or skips |
| `node node_modules/typescript/bin/tsc --noEmit --pretty false` | 0 | Passed |
| `npm.cmd run build` | 0 | Optimized Next 16.4.6 build. TypeScript passed and 18/18 static pages generated |
| `npm.cmd run lint --if-present` | 0 | No lint script configured. No lint result |
| `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/f04-66-browser.mjs` | 0 | **55 Chromium checks** with no outside requests or reported JavaScript errors |

The server-action test replaces authentication and database adapters. Two synthetic Creators saw different evidence-based first places from the same region. Disabled, signed-out, wrong-owner, Brand, Agent, page denial and Studio denial paths were exercised. Worker tests cover claim competition, unsafe and expired leases, rejection, cooldown, rollback classification, ambiguous finishes and cleanup through doubles. Static SQL checks and bounded inputs exercise the retention contract. They do not execute PostgreSQL locking or pruning.

The loopback browser runs the real React Explorer, Studio and editor code with built CSS, a fixture shell, isolated projections and in-memory saves. It covers keyboard Enter/Escape, dark mode, history gaps, paging, search, categories, country changes, stale/empty/error/denied/paused/loading states, retry, invalidation, editable links and January planning from December. Screenshot review exposed overlapping icons in the country and search inputs. Padding was corrected and rechecked. The isolated suggestion showed 4,300 median Reel views and 2,200 single-image views across seven posts per format. These values are test inputs and outputs only.

A local projection timing exercise used five warm samples with 200 synthetic posts and 90 words per caption. Median Top 5 time was 2.4 ms for 50 active rows. Median retained-library time for 4,146 rows fell from 290.9 ms to 63.8 ms after indexing words, tags and categories per request. These measurements exclude database reads, transport and rendering. No live storage or production latency was measured.

### Screenshots

[Desktop 1440](verification/66-desktop.png) · [Dark history 1280](verification/66-history.png) · [Tablet 768](verification/66-tablet.png) · [Mobile 360](verification/66-mobile.png) · [Topic dialog 360](verification/66-detail.png) · [Overview 1280](verification/66-overview.png)

### Outstanding checks

- Source-use clearance, worker provisioning and an approved disposable environment remain outstanding. Run real multi-session contention, expiry, cooldown, RLS, role and grant checks, retention and rollback rehearsal there. Verify authenticated two-Creator reads and revocation, owner disconnect, plan loss, real P10 revision conflicts and identical retry receipts before live acceptance.
- The autonomous provider poll, database writes and serving real regional history are deliberately unexercised. The previous live evaluation and today's fixture captures cannot establish the new live path. Owner visual acceptance is pending.

## Changed files

Paths are relative to the project. This is the implementation inventory, without an authoritative Git baseline. Generated caches and local logs are excluded.

| Area | Files |
|---|---|
| Reviewed migration copy | `database/increments/20261218006600_f04_google_trends.sql` |
| Worker registration and connection | `instrumentation.ts`, `lib/foundation/config.ts`, `lib/foundation/postgres.ts` |
| Trends implementation | `lib/trends/config.ts`, `lib/trends/draft.ts`, `lib/trends/evidence.ts`, `lib/trends/query.ts`, `lib/trends/rank.ts`, `lib/trends/rss.ts`, `lib/trends/runtime.server.ts`, `lib/trends/topics.ts`, `lib/trends/worker.ts` |
| Server actions | `app/instagram/trends.ts`, `app/instagram/actions.ts` |
| Creator experience | `components/ccb/instagram-workspace.tsx`, `components/ccb/studio-draft-editor.tsx`, `components/ccb/trend-explorer.tsx`, `components/ccb/trend-explorer.css`, `components/ccb/use-social-refresh.ts` |
| Verification | `tests/f04-66.test.mjs`, `tests/f04-trends.test.mjs`, `scripts/f04-66-browser.mjs` |
| Pre-66 comparison modules, isolated from application imports and automatic retrieval | `tests/f04-legacy/evidence.ts`, `tests/f04-legacy/rank.ts`, `tests/f04-legacy/rss.ts`, `tests/f04-legacy/topics.ts`, `tests/f04-legacy/worker.ts` |
| Records | `docs/ccb-engineering/MASTER-PROGRESS.md`, `docs/ccb-engineering/F04-trend-intelligence/README.md`, `docs/ccb-engineering/F04-trend-intelligence/PRE-66.md` and the six PNGs linked above |

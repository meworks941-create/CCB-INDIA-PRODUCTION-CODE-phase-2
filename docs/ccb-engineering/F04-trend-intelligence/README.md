# F04 · Live Google Trends integration

18 December 2026 · Internal operational report · [Previous local checkpoint](LOCAL-66.md) · [Pre-66 evaluation](PRE-66.md)

**Creator → Content Studio → Trend Explorer** is live on the local application. Overview and Posting Intelligence provide compact entries. The previous automatic ten-market reader is absent from the application. Existing fixture modules are only for regression testing.

## Release boundary and source review

The owner authorized this internal run, restricted login provisioning, live reads and normalized storage. The only target is `xwywyiinrwjelzcwwgyb`. Deployment gate, TLS, pooler username, project reference, Supabase URL, six effective F04 function grants and three RLS-enabled relations were checked. The internal project's existing migration 66 was never run or altered. Commercial release, advertising, direct publishing, commercial Instagram disclosure, financial execution, Market Finder expansion, production and P17 remain outside scope.

[Google's Trending now guidance](https://support.google.com/trends/answer/3076011?hl=en) lists RSS as an export format. [Google's citation guidance](https://support.google.com/trends/answer/4365538?hl=en) permits reuse under the [Google Terms](https://policies.google.com/terms?hl=en&gl=in) with attribution. The app links Google Trends and identifies the source, market, observation time and approximate search buckets. On the check date [robots.txt](https://trends.google.com/robots.txt) returned HTTP 200 and disallowed automated `/explore?` and `/trends/explore?` for general agents. The regional RSS endpoint was outside those paths. The empty-search action opens Explore only on user interaction. No automated keyword queries.

Both RSS responses returned HTTP 200, UTF-8 XML and `Cache-Control: no-cache, no-store, max-age=0, must-revalidate`. No X-Robots-Tag was observed. [RFC 9111 §5.2.2.5](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.5) addresses HTTP cache storage and reuse. The worker requests no-store, discards the raw response after bounded parsing and has no XML archive or response replay endpoint. The engineering decision for this internal test is limited to normalized topic facts and change events, with explicit attribution, plus permitted outbound references. Only public HTTPS URL and publisher name may be retained for listed topics. No news story, article title, image or publisher content is fetched. This decision does not establish commercial redistribution rights. Review Google guidance and machine-readable instructions again before expanding use.

## Operational configuration

| Server-only setting | Before | Now | Purpose |
|---|---|---|---|
| `CCB_F04_STORAGE` | Off | 1 | Master normalized storage gate |
| `CCB_F04_READ` | Off | 1 | Creator projection, requires storage |
| `CCB_F04_INGEST` | Off | 1 | Scheduler, requires storage and valid timing |
| `CCB_F04_LINKS` | Off | 1 | Parse and display reviewed references, requires storage |
| `CCB_F04_SWEEP` | Off | 1 | Cleanup even when ingestion is stopped, requires valid retention |
| `CCB_F04_MARKETS` | IN default | IN,GB | India first, then the previously tested UK for country switching |
| `CCB_F04_RETIRED_MARKETS` | Empty | Empty | Keep removed regions on cleanup schedule |
| `CCB_F04_INTERVAL_MINUTES` | Fixed 30 | Default 30 | Integer from 15 through 120 |
| `CCB_F04_RETENTION_DAYS` | Fixed 7 | Default 7 | Integer from 1 through 30. No horizon change in this run |
| `CCB_F04_WORKER_DATABASE_URL` | Absent | Configured privately | Restricted connection, no browser exposure |

The dedicated SCRAM login `ccb_f04_runner` is NOINHERIT, connection limit three, restricted to membership in `ccb_f04_worker`. Short READ COMMITTED transactions assume that capability with SET LOCAL ROLE. The initial live check exposed a permission error when resolving private regprocedure names before role selection. Catalog signature checks now run without granting the login private schema access. Worker startup checks actual privileges. The runner cannot read the trend tables, Instagram media or the Creator projection. Three denial checks and role reset passed. Existing environment entries were preserved. The URL was added to ignored `.env.local`. Scanning 50 client assets found zero worker password matches.

## Startup, maintenance and recovery

- From the project folder run `npm.cmd run build`, then `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000` when no server is running. Open [the local app](http://localhost:3000). Keep one Node process running. No browser is required. This is a local process, with no system boot service installed.
- Node instrumentation registers the worker once per process and retains the existing Instagram scheduler. Startup sweeps both markets. A three-second rotating tick asks the database for due work. A claim commits and releases the connection before transport. Global lock, minimum start separation, one outstanding lease, 60-second expiry and exact token and generation checks are owned by 66. The 12-second feed operation runs outside transactions. Failure handling preserves the previous good snapshot. Shutdown stops timers, drains pending tasks and closes the pool. Interrupted work recovers by lease expiry.
- Monitor aggregate `[F04]` status, HTTP headers, missing buckets, count changes, accepted duration and last-success alerts. Check `node --env-file=.env.local scripts/f04-operations.mjs check` for role validation. Authorized operators can run `node --env-file=.env.local scripts/f04-operations.mjs status` for aggregate state using the guarded verification connection. The one-time `provision` and `activate` modes are already complete. Do not rotate a login, reinstall SQL, edit a checkpoint or print a URL to troubleshoot.
- On a missed update, verify server liveness, host time, market and timing settings, role health, lease, due time, pause and failure counts. The provider clock and local host clock may differ. Use database UTC timestamps for scheduling. HTTP 403 or 429 imposes at least an hour of global cooldown. Longer Retry-After values win. Invalid snapshots never replace current data. Stale after two cadences suppresses picks. Automatic hourly sweeps and finish-time trimming enforce the retention horizon plus per-market caps of 50 current, 4,096 absent and 16,384 observations.
- To stop retrieval, turn off ingestion and restart. For a full application rollback disable reads, links and storage too. Retain cleanup-only operation for the authorized horizon, including retired markets. Review the remaining data and credential lifecycle with the owner. No schema rollback or legacy automatic reader. Pruning trend history does not delete private draft references.

## Live checkpoint · 18 December 2026

Each market completed two normal successful cycles. All times below come from the database in UTC. Both second cycles occurred while verification browsers were closed. Observations reflect the checkpoint and will change naturally.

| Market | First success | Latest success | Next due | Current | Departed | Retained total | Events | Worker timings |
|---|---|---|---|---:|---:|---:|---:|---|
| IN | 10:01:49.536 | 10:31:52.974 | 11:01:52.974 | 10 | 7 | 17 | 24 | 2,452 / 1,679 ms |
| GB | 10:05:59.353 | 10:36:02.517 | 11:06:02.517 | 10 | 9 | 19 | 28 | 1,922 / 1,736 ms |

Four HTTP 200 responses supplied 40 listed positions. Each region started with ten topics. India had seven arrivals and seven departures on its second cycle. The UK had nine of each. Four unchanged positions added no event. The 52 observations comprise 36 entries and 16 departures. No bucket-change event occurred yet. All 20 current topics had known thresholds and at least one source link at the final check. No duplicate regional keys or duplicate topic-generation events, failures, pending leases or pauses. No timestamp or lease was forced. The host clock ran about 16 seconds behind the database, so application log times differ slightly.

The initially empty three relations occupied 81,920 bytes. Final PostgreSQL total relation sizes including indexes and auxiliary storage were 32,768 bytes for trend_markets, 122,880 for trend_topics and 49,152 for trend_observations, totaling **204,800 bytes (200 KiB)**. These are relation allocations, not a project billing measurement.

The first India poll finished without a browser. After a controlled server restart, India respected its prior due time. Both markets were swept and the new UK market populated. The next scheduled completions followed their due times within four seconds. Both live history searches found departed topics and rendered the dated list and absence marker. The separate authenticated `--changes --first-only` run passed 33 checks. [India search](verification/live-retained-IN.png) · [India changes](verification/live-changes-IN.png) · [UK search](verification/live-retained-GB.png) · [UK changes](verification/live-changes-GB.png)

## Acceptance decision

Implementation, live integration and the internal operational exercise are complete for the verified data and workflows. No remaining configuration action is required for these two feeds. The optimized application was left running on loopback port 3000. A browser may close, but the host and server process must remain available. No continuous availability or other deployment is implied.

- The live four-Creator check repeated after the scheduled cycles with the same regional fallback. A positive personalized match and positive format recommendation remain dependent on genuine future evidence. Profile category, labels and objective were left unchanged. No manual analytics or account seeding.
- No live rate limit was forced, no hosted failure was injected, no seven-day expiry was accelerated and no bucket change was fabricated. Those cases were verified with isolated tests. Reload and normal scheduling were verified live. No independent long-duration reliability or commercial approval is claimed.
- Owner visual review and commercial release remain pending. P17 has not begun.

## Application verification

Authenticated sessions opened Top 5, full current and retained libraries, literal topic search, country switching, category and combined filtering, publisher references, mobile details, search history, Overview, Posting Intelligence and Studio. Overview preserved the UK selection into Studio. A miss produced an encoded, user-opened Explore link with no volume. No Trends panel was introduced in Market Finder. Keyboard, retry and simulated failure coverage remain separately labeled. Screenshot clips include genuine multilingual titles at desktop, tablet and mobile widths, with light and dark modes.

The fourth internal demo Creator alone created a labeled idea from a genuine topic. It reopened in Drafts, retained the country reference, was edited, dated in Asia/Kolkata, verified on the correct Calendar date and archived through the UI. The archived exercise and normal operation receipt remain. No existing Creator record was edited for testing. No provider post or automatic Calendar job was created.

All four authorized internal Creator reads returned the same India dataset and independently evaluated five picks. At first check, the two connected accounts exposed 8 and 2 eligible captioned media respectively. The two disconnected accounts contributed no posts. No professional category, classified posts, tags or planning objective were available. No phrase matches justified a different order at that check. The real screen correctly showed regional fallback and no preferred format. A unique live suggestion needs a selected objective and comparable measurements at 144–192 hours from at least five distinct posts in each of two formats for one Creator. The rule never pools Creators. Controlled comparisons remain in the [local evidence](LOCAL-66.md). Two direct SQL cross-workspace queries failed with insufficient privilege. The signed-in demo visitor also failed to open another Creator's Studio. No changes to the 17 consent keys, four groups, Instagram ingestion or the proprietary analytics engines.

### Real browser captures

[Desktop Top 5](verification/live-desktop.png) · [Tablet](verification/live-tablet.png) · [Mobile](verification/live-mobile.png) · [Topic dialog](verification/live-detail.png) · [Dark history](verification/live-history-dark.png) · [Instagram evidence state](verification/live-formats.png)

[Country](verification/live-country.png) · [Category](verification/live-category.png) · [Combined search](verification/live-search.png) · [Empty search](verification/live-empty.png) · [Overview](verification/live-overview.png) · [Studio exercise](verification/live-studio.png) · [Calendar exercise](verification/live-calendar.png)

The `live-` captures are clipped from the authenticated application. Studio and Calendar show only the labeled demo exercise. The older `66-` captures are isolated fixtures. No claim of owner visual acceptance.

## Verification commands and outcome

| Check | Actual result |
|---|---|
| `node --test tests/*.test.mjs` | 975/975, 0 failures or skips, 14.467 seconds. Preserved 972 and added three |
| `node --test tests/f04-66.test.mjs tests/f04-trends.test.mjs` | 33/33, including eight frozen comparison tests |
| `node node_modules/typescript/bin/tsc --noEmit --pretty false` | Passed |
| `npm.cmd run build` | Passed, 18/18 static pages. Build excluded scheduling |
| `npm.cmd run lint --if-present` | No configured lint script. No lint result claimed |
| `node scripts/f04-66-browser.mjs` | 55 isolated checks. No external requests or browser errors |
| `node --env-file=.env.local scripts/f04-live-browser.mjs` | 59 authenticated checks across two sessions on the revised UI. Earlier 75-check run included the one-time `--exercise` draft test. Final `--first-only` capture run passed 53, including market handoff. Runs overlap and are not summed |
| `node --env-file=.env.local scripts/f04-reader-check.mjs` | Four accounts, one regional dataset, two database denials |
| `node scripts/f04-benchmark.mjs` | Warm five-run medians of 2.4 ms for Top 5 and 63.7 ms for 4,146 retained topics with 200 synthetic posts. Prior reference 64 ms. This excludes database and network time |
| Supplied `isolated-check.mjs` | Passed on temporary PGlite 0.6.3. Tested generation rejection, malformed rollback, reorder, source-only changes, traffic transitions, departure, reentry, expired leases, stale and expired snapshots, cleanup and both caps |
| `node scripts/f04-isolated-race.mjs` | Passed on two concurrent PostgreSQL 17.12 sessions bound to loopback. One winner, no cross-market second lease, wrong token denied, replay denied, unchanged feed kept one observation, both 403 and 429 honored a longer Retry-After |

All executed final verification commands above exited zero. Docker Desktop was offline. The disposable SQL checks used the handoff's extracted function bodies against temporary or disposable relations with stubbed deployment checks. No synthetic rows or failure exercises were sent to the hosted project. The initial local pg_ctl startup timed out on inherited Windows pipes. That cluster was stopped and the corrected harness completed and stopped its own cluster. The temporary test tools were installed under `.tmp/f04-isolated` and `.tmp/f04-pg` only, with no application dependency changes. The native harness expects `@embedded-postgres/windows-x64@17.12.0-beta.19` in the latter directory.

## Change inventory for the live pass

- `lib/trends/config.ts`, `lib/trends/runtime.server.ts` — timing validation, capability inspection, diagnostics and shutdown.
- `lib/trends/topics.ts`, `components/ccb/trend-explorer.tsx`, `components/ccb/trend-explorer.css` — education vocabulary, honest empty-search action, market navigation, multilingual text and compact controls.
- `scripts/f04-operations.mjs`, `scripts/f04-reader-check.mjs`, `scripts/f04-live-browser.mjs`, `scripts/f04-isolated-race.mjs`, `scripts/f04-benchmark.mjs` — provisioning, operational checks and reproducible verification.
- `tests/f04-66.test.mjs` — settings bounds, shutdown, restart and failure diagnostics.
- Ignored `.env.local` — restricted runner and active F04 settings. No original credential replaced.
- `docs/ccb-engineering/F04-trend-intelligence/README.md`, `LOCAL-66.md` in this folder, `verification/live-*.png` and `docs/ccb-engineering/MASTER-PROGRESS.md`. The earlier inventory remains in LOCAL-66. This is a working inventory without an authoritative Git baseline.

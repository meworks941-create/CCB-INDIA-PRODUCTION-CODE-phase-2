# F04 · Trend Explorer

Internal evaluation, 18 December 2026. In a Creator workspace open **Content Studio → Trend Explorer**. Overview shows up to five topics. Posting Intelligence adds topic ideas and Market Finder lets you switch the search market before opening Studio. Neither changes a validated posting or market calculation.

## What each number means

| Information | Origin and bounds |
| --- | --- |
| Search title, publication time, approximate traffic, related headlines and external links | Google Trends Trending Now RSS for the selected market. Bars compare the displayed numeric thresholds with the largest one in that feed. The plus sign means a lower threshold. No inferred growth or volume history. |
| CCB fit | An internal 0–100 relevance heuristic. Select a topic and open the help icon to see the weighted factors and points. No guarantee of performance. |
| Historical format evidence | Eligible retained Instagram posts belonging to the current Creator. The number shown is the median of lifetime views. Ages can differ. |
| Creative angle | A category-based suggestion from CCB. Creators edit titles, select formats and optionally choose a planning date. No posting or automatic copying of news articles. |

**Scope.** Search applies only to topics and headlines in the current regional feed. All trends orders by traffic, then publication time. It cannot answer arbitrary keyword, audio, historical interest, cross-market volume or Instagram-wide popularity questions. All times in the interface use the device locale clock. A missing time or threshold stays unavailable.

## Source and boundaries

[Google Trends Trending Now help](https://support.google.com/trends/answer/3076011?hl=en) documents RSS export. [India feed](https://trends.google.com/trending/rss?geo=IN) is the starting market. Google's [citation guidance](https://support.google.com/trends/answer/4365538?hl=en) calls for attribution and applies [Google Terms](https://policies.google.com/terms?hl=en). The [machine-readable directives](https://trends.google.com/robots.txt) checked on 18 December excluded the Explore query routes. The implementation uses the public RSS export only. No paid API, AI provider, credentials, browser-to-Google requests for data, scraping or arbitrary outbound targets.

The application displays source attribution and links out on deliberate user action. Google and publishers retain their rights. No public redistribution or commercial licensing determination was made. Check terms, publisher rights, access rules and permitted use again before any commercial rollout. The current feeds returned no-cache and no-store. The reader discards response bodies, uses no HTTP response cache, stores no RSS on disk or in Supabase and retains only an active, normalized, volatile view per market. No historical backfill or serving expired snapshots after failures. The user may save a private working title. Local acceptance captures contain visible topics and internal information and must stay private.

## Retrieval and recovery

* Next.js Node instrumentation starts a separate process-local scheduler under the existing internal project gate. It does not require Instagram credentials. Only the internal environment for xwywyiinrwjelzcwwgyb is eligible. No production deployment, schema, grant, migration, credential, retention, publishing, advertising or disclosure changes.
* Keep the existing Node application running. The optional server variable `CCB_TRENDS_REFRESH_MINUTES` accepts whole minutes from 15 to 120 and defaults to 30. `CCB_TRENDS_DIAGNOSTICS=1` prints market, count and successful retrieval time only. Neither is required. The lockfile adds saxes 6 for XML parsing with xmlchars.
* One country is checked every three seconds. A cold or due read joins the same per-country promise. Fetching uses a fixed host, validated country, no cookies, no redirects, a nine-second timeout, XML type enforcement, streaming UTF-8 decoding and a 512 KiB decoded body ceiling. The parser rejects DTDs and entity declarations, limits depth to ten and nodes to 5,000, validates region, retains up to 60 distinct usable topics and four safe HTTPS article links per topic. It never fetches linked articles. Case, Unicode form, punctuation and spacing are normalized for deduplication. The newest dated duplicate wins. Publication times over seven days old or more than five minutes ahead are excluded. Empty or malformed feeds fail closed.
* A failed read backs off from one minute exponentially up to the configured cadence. Retry-After is respected across markets, with a minimum one-hour pause on 403 and 429. The next due visit or worker tick retries. Open visible pages refresh on expiry or when the connected Instagram update changes. A hidden tab checks when visible again. Timers do not keep Node alive. Restart starts a fresh sweep.
* Only the public market key goes into the reader. A verified Auth subject, existing owner-scoped reader, Creator role, Studio entitlement and originating page check protect the server action. Content, engagement, audience and posting permissions gate the respective evidence. Google retrieval occurs outside the database transaction. No raw Instagram posts, profile details or credentials are in the shared view. Summaries omit news and score details. Private drafts use the existing guarded save and archive operations. A planned draft appears in Content Calendar for its selected month.
* This is a single-process internal implementation. Additional replicas would each start a reader. Coordinate a shared worker and confirm permitted storage before scaling horizontally. No production throughput claim. Parsing and classification are linear in bounded input bytes. Ranking scans the retained posts per topic and uses existing median calculations. Sorting the eligible samples costs at most O(T × P log P) for T topics and P retained posts, plus O(T log T) ordering and existing analytics preparation. No per-user feed cache or unbounded history.

## Ranking

1. Use Unicode token boundaries and a category vocabulary including regional Indian terms. Each distinct category gets five points for a title hit and one per supporting article. The parser uses headline, domain and section language with generic news path words removed. No URL queries are read as signals. Ties or fewer than two points remain Other. Labels and tags take priority over inferred post text. Classification is deliberately conservative. Short names, mixed niches and languages with limited vocabulary can remain unclassified.
2. Reuse the Instagram preparation, eligible content observations, follower-country distribution and supported posting slots. Each retained post contributes at most one lifetime observation in the chosen scope. The existing posting engine determines whether a supported primary window exists over 60 days. No time is inferred from Google.
3. For each topic sum available factor points, divide by their available weight, multiply by 100 and round once. Each input is clamped to 0–1. No usable personalization gives general traffic ordering without a score. When the only personal input is country share it supplies equal market context across that country's topics. It cannot distinguish topic preferences.
4. A matching phrase is the complete normalized topic inside a profile or eligible post, with boundaries, at least three characters and a letter. Use exact matched posts when at least three exist, otherwise the classified category cohort. Require three usable measurements for each historical median. The ratio for each relative metric is the group median divided by the sum of group and account medians, with a positive account baseline. Equal medians receive half weight.
5. Among Reels, carousels, single images and videos with at least three measured view counts, choose the highest positive median. Break ties by sample size and then stable format name. Prefer topic or category evidence, then account-wide evidence with an explicit label. With insufficient evidence the user chooses a format. No suggestion is a causal estimate.

| Factor | Weight | Signal |
| --- | ---: | --- |
| Profile | 25 | Matching keyword phrase or classified professional category. Unknown profile without an exact match omitted |
| Existing content | 12 | Exact topic match or proportion of labeled posts in the category |
| Follower market | 5 | Share of returned follower-country categories when supplied. Omitted for unreported countries |
| Historical views and engagement | 9 each | Relative medians of views and interactions per reach |
| Format | 5 | Relative median views of the selected eligible topic or category format |
| Freshness | 15 | Exponential decay with 24-hour half-life from the published timestamp |
| Search demand | 20 | log(1 + threshold) divided by log(1 + highest threshold in the same market feed) |

## Live evidence and controlled verification

**Live Google Trends.** The ten public URLs returned HTTP 200 with XML when probed. In a separate parser run on 18 December 2026 between 03:17:52 and 03:18:04 UTC, each supplied ten usable topics with traffic. Counts below are observations from that run and will change. The reader retained 292 related article links in total.

| Country | Feed parameter | Usable topics | Links |
| --- | --- | ---: | ---: |
| India | IN | 10 | 30 |
| United States | US | 10 | 28 |
| United Kingdom | GB | 10 | 30 |
| Australia | AU | 10 | 25 |
| Canada | CA | 10 | 30 |
| Singapore | SG | 10 | 30 |
| Japan | JP | 10 | 29 |
| Brazil | BR | 10 | 30 |
| Germany | DE | 10 | 30 |
| France | FR | 10 | 30 |

The first optimized cold start loaded India at 07:58:21 UTC and completed the ten markets by 07:58:47. After rebuilding with stronger article context classification, the next cold start loaded India at 08:01:33. The application showed the new 13:31 IST update. Topic names alone often have insufficient evidence. Two independent headline or path signals can resolve a subject without a list of popular people. No linked page is downloaded.

**Live, internal.** A connected Creator received an account-level Reel suggestion from six retained observations with 198.5 median lifetime views. The second connected Creator lacked sufficient format evidence and received an editorial idea only. An unconnected Creator received general results and no fabricated score or format. These were existing authorized observations, with no new Meta permissions or requested import. The three workspaces exercised the same regional data and separate owner projections. A browser exercise saved an idea and a dated plan under the unconnected test identity. Both appeared with the correct status after navigation to Drafts and Content Calendar. Only the two new labeled records were archived. Their archive history remains.

**Controlled.** Eight tests cover geography, XML security and resource limits, normalization, links, Indian language terms and uncertainty, differing niche rankings, bounded evidence and medians, a 100-request shared burst, expiration, simulated outage and restart, provider cooldowns, repeated scheduler registration, an advanced-clock 30-minute refresh across ten countries and article section inference. These exercise controlled failure conditions and differing profile niches. No provider outage was induced and a real-time 30-minute refresh was not awaited.

**Regression.** The full Node suite passed 950 of 950 with all 942 prior cases. TypeScript no-emit passed. Local Next production build succeeded with 18 static pages. Verification uses `node --test tests/*.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit` and `node node_modules/next/dist/bin/next build`. Development and optimized captures stay under `.tmp/ig-restoration/f04`. The existing Chromium harness is exercised by `scripts/f04-browser.mjs`. The optional --save flag is for a deliberate isolated write exercise only. It is never part of application startup.

## Implementation inventory

| Area | Files |
| --- | --- |
| Worker and feed | `instrumentation.ts`, `lib/trends/worker.ts`, `lib/trends/rss.ts`, `lib/trends/topics.ts` |
| Private projection and ranking | `app/instagram/trends.ts`, `lib/trends/evidence.ts`, `lib/trends/rank.ts` |
| UI | `components/ccb/instagram-workspace.tsx`, `components/ccb/trend-explorer.tsx`, `components/ccb/trend-explorer.css` |
| Dependency | `package.json`, `pnpm-lock.yaml` |
| Verification | `tests/f04-trends.test.mjs`, `scripts/f04-browser.mjs` |
| Documentation | This report and `docs/ccb-engineering/MASTER-PROGRESS.md` |

## Final browser and recovery record

The final local optimized process completed all ten market refreshes by 08:01:59 UTC. Authenticated Chromium finished 64 checks across three Creator workspaces (29, 19 and 16), including explicit denial when the fourth internal Creator opened the first Creator's Studio link. The owner could return to their own Studio. Verified topic inspection, ranking breakdown, search, empty state, category and market selection, mobile dialog, Overview, Posting Intelligence and Market Finder with a selected Australian market carried into Studio. Desktop 1440, tablet 820 and mobile 375 used the existing appearance system, including emulated dark mobile. The earlier development write exercise was separate.

[Desktop](../../../.tmp/ig-restoration/f04/built/0-studio-1440.png) · [Tablet](../../../.tmp/ig-restoration/f04/built/0-tablet-820.png) · [Mobile](../../../.tmp/ig-restoration/f04/built/0-mobile-375.png) · [Details](../../../.tmp/ig-restoration/f04/built/0-details-375.png)

The local recovery folder is `.tmp/ig-recovery/f02-closure-f04-trends`. Its naming follows the existing checkpoint utility. Run `node scripts/f02-checkpoint.mjs f02-closure-f04-trends --verify` against the matching working tree to compare source and snapshot with the manifest. Restore in a separate worktree with pinned pnpm dependencies and independently supplied internal environment. Secrets, live databases, build products and runtime worker state are excluded. The checkpoint is private. No P17 work or production deployment.

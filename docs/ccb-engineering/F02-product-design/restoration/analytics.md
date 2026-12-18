# Live Instagram and analytical engines

> [Current live measurements and engine changes](measurements.md) supersede the earlier history, forecast, attention and collaboration gaps below.

See the [Unified Login coverage audit](../../P09-instagram-sync/COVERAGE.md) for subsequent live evidence on accepted collaborations, provider history, follow-series recovery and the current permission set. The runs below describe the original checkpoint.

## What the provider actually supplied

Creator 02's assigned professional account was verified on the authorized Unified Login route through Facebook Graph v27.0. The profile reported 44 media. The media edge returned 15 distinct objects, comprising 10 images, four videos and one carousel. A page size of 25 returned 15 with no next page. Independent five-item pagination yielded 5 + 5 + 5. The provider returned no explanation for the difference of 29. There is no basis for inferring their dates, visibility or format.

Only two returned images, 8 November and 20 October, qualified for the 60-day window at inspection. The next was 14 October, outside the window. The oldest returned item was 1 July. The initial run stopped on a wholly old second page. Continuing through all cursors found no additional eligible posts in this account. A configured safety limit of 40 five-item pages still applies. The importer does not certify exhaustive publishing coverage and does not download image or video assets.

| Run | Elapsed | Provider calls | Committed batches | Insight values | Records saved |
|---|---:|---:|---:|---:|---:|
| Original Creator 02 | 42.86 s queue to finish, 42.29 s processing | 36 | 26 | 356 | 360 |
| Creator 02 daily backfill | 119.15 s | 95 | 39 | 578 | 526 |
| Creator 01 daily backfill | 114.73 s | 98 | 42 | 519 | 467 |
| Creator 02 incremental before media fix | 41.28 s | 36 | 26 | 294 | 271 |
| Creator 02 incremental after media fix | 46.69 s | 38 | 26 | 308 | 283 |

Backfill and incremental elapsed times are worker log values. A batch is a committed checkpoint. A value, a distinct post, a provider call and a saved record are different units. The first run had no retry. The owner’s approximately ten-second observation cannot be reconstructed from server timestamps alone. Opening an existing result, joining an in-flight job, resuming a checkpoint or reusing the current 15-minute deduplication interval can expose a smaller time than full elapsed time. None can be established as the historical browser event. The UI shows job elapsed time and stage completion. A completed stage counter cannot certify full historical coverage.

The direct live comparison found 13 of 14 current post metrics equal before refresh. One views counter differed. The pre-fix incremental worker traversed three pages but refreshed zero posts, because publication date was tested against incremental account lookback. The corrected worker refreshed both eligible posts. The subsequent assigned-account read matched both active database records by external ID and **14 of 14** values for views, reach, total interactions, likes, comments, shares and saves. All three discovery calls and both post insights calls in that comparison returned HTTP 200. Counts may subsequently change.

## Measurement rules

The provider returned code 100 for unsupported time series. One-day total-value requests supplied aligned, completed IST days for views, reach, interactions and profile visits. Native reach windows remain separate. A 60-day account total is unavailable, so the adapter skips the unsupported request and reports partial coverage. It does not sum daily unique reach. The combined older follower request also returned code 100 during backfill. The adapter now isolates that request from reach and limits follower activity to at most 30 days. The 60-day retention check, account generation, per-page validation, credential vault, worker fencing and permitted-use gate remain in force.

The internal 06200 change extended metric definitions and corrected the guarded claim, commit and read functions without new tables, role expansion or policy replacement. A rollback rehearsal preceded internal application. No schema installer is needed. Read-back after the application restart confirmed completed analytics status for both accounts.

| Authenticated source | Creator 01 | Creator 02 |
|---|---:|---:|
| Daily IST values per metric, four metrics | 60 each | 60 each |
| Daily computable engagement intensities | 58 | 60 |
| Daily provider reach records | 60 | 60 |
| Follower activity records | 28 | 28 |
| Distinct balance days observed during backfill | 1 | 1 |
| Hourly activity bins | 24 | 24 |
| Retained media | 8 | 2 |
| Nonempty populations | Followers and reached | Followers, reached and engaged |

Follower breakdowns cover the provider's last 30 days. Reached and engaged breakdowns refer to this month. Suppressed or absent populations stay unavailable. Current follower balance and daily follower activity have different meanings. Repeated readings from the same day do not provide a growth history. A point with zero interactions and positive reach is zero. Missing or zero reach does not define a rate.

## Trace of the authenticated calculation path

The common path is the authorized owner → slot and matched provider identity → lib/instagram/provider.ts → worker page validation and p09_commit → account observations, media observation sets and values, audience and activity datasets → p10_read → instagramPage with scope and page restrictions → prepare and InstagramData → the components below. The database retains observations, permitted configuration and compute status. Many results are calculated on demand from that restricted projection. A completed job does not imply that every engine has enough evidence.

| Function | Calculation and consumer | Verified scope or dependency |
|---|---|---|
| C01 growth | GrowthIntelligence, MeasurementHistory, AccountTrends and observation-history | Complete-day trends and previous window, native UTC activity separate. Net growth needs comparable balances. |
| C02 audience | AudienceIntelligence and overview distribution use normalization and summarize | Population and dimension controls, bars and gender donut use shares of returned categories. No extrapolation to unreported people. |
| C03 engagement | EngagementIntelligence and rate in overview | Interactions per 100 reached with aligned windows. Can exceed 100. Prior period, hover and touch tested. |
| C04 content | ContentIntelligence and rankedMedia, PostTable | Lifetime ranks, measured format means, filters, sorting and creator labels. Fixed ages require observations at eligible ages. |
| C05 posting | PublishingIntelligence with publishing profile and online follower bins | Hourly selector, cadence, goal and basis. Aggregate hours cannot establish weekday activity or full publication history. |
| C06 quality | AudienceQuality on prepared audience, growth, engagement and content | Coverage gates preserved. No synthetic integrity scores. |
| C07 forecast | GrowthForecast and prepareForecast | Range control and limited-history path. Both connected Creators now have live 7, 14 and 30 day forecasts. See measurements.md. |
| C08–C09 planning and experiments | GrowthTools, generatePlan, schedulePlan, plannerEvidence, goalProgress and compareAssignments | Targets, constraints and cohort eligibility. No substituted cohorts or generated posts. |
| C11–C16 professional | Studio, professional tools, calendar, execution, contractual records, portfolio, ReportEvidence and action center | Real drafts, external references, approvals, consent and report association. No automated publishing. An attributable report requires a verified association and compatible observations. |
| C17 market | PrivateInsights, marketDemand, marketInterests, declaredClassifications and evaluateMarkets | Interest, group, saved-only filter and reset. Separate opportunity directory sample and audience evidence. |
| C18 improvement | PrivateInsights, growth, content, cadence and audience adapters into evaluateImprovements | Reviewable findings, targets and private tracking depend on evidence. Missing comparable observations remain explicit. |
| B01–B05 and E12 | BrandOverview, AuthorizedConnections, CommercialAnalytics, campaign brief matching and comparisons | Current participant scope. Discovery and evaluation dialog exercised for Brand and Agent. Provider metrics withheld on both. |
| B06–B11 | AuthenticatedShortlists, Campaigns, Applications, Planning, Negotiations, Execution and ContractInsights | Budget and applicant interactions, agreement progress and evidence links. No synthetic commercial outcomes or new contract decisions. |

The Overview now also uses C03's periodComparison result for the four supported comparisons. The independent database-to-browser check matched both 30-day windows on each connected account. For Creator 02 at verification, views moved from 831,174 to 58,122, reach from 27,460 to 6,652, interactions from 12,967 to 1,914 and engagement intensity from 47.22% to 28.77% (a decrease of 18.45 percentage points). These are account windows, not sums of post counts. Unavailable comparisons are omitted. A zero baseline has no relative change.

Real-account UI checks exercised 13 analytical and planning pages per connected Creator, including selection changes on growth, audience, engagement, content, posting, quality, forecast and market pages. The overview checks also exercised period, metric, comparison, slider, desktop tooltip, touch, ranking, format, hourly inspection, sort reversal and drill-down. These tests do not establish every mathematical output independently. Controlled tests supplement unavailable positive states and do not represent live provider results.

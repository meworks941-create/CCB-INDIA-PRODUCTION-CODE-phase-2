# F02 · Instagram availability and coverage

> Historical 923-test availability audit. The [subsequent live implementation](../F02-product-design/restoration/measurements.md) supersedes importer gaps, forecast eligibility and the earlier scope assessment. The original probe results remain here for comparison.

17 December 2026 · Graph v27.0 · Two connected internal Creators · Read-only verification

## The 44 and 15 question

| Live evidence | Creator 01 | Creator 02 |
|---|---:|---:|
| Profile media_count | 45 | 44 |
| Distinct timeline IDs, limit 100 | 44 | 15 |
| Page lengths, limit 5 | 8 × 5 + 4 | 5 + 5 + 5 |
| Feed images / Reels / carousel parents | 6 / 36 / 2 | 10 / 4 / 1 |
| Carousel children, separate objects | 5 + 7 images | 9 images |
| Oldest through newest timeline date, UTC | Feb 21 – Dec 3 | Jul 1 – Nov 8 |
| Before oldest timestamp, until set one second earlier | 0 | 0 |
| Stories / currently live | 0 / 0 | 0 / 0 |
| Accepted collaborations owned by others | 1 Reel | 22 Reels + 9 images |
| Collaboration IDs also in timeline | 0 | 0 |
| Collaborations within 60 days | 0 | 8 |
| Timeline posts outside 60 days | 36 | 13 |
| Eligible timeline IDs / current owner projection | 8 / 8 | 2 / 2 |

Both page sizes and profile field expansion yielded identical timeline ID sets with exhausted cursors. A 60-day since/until query matched local filtering and the database exactly. The [profile count](https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/) and [media collection](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) have different meanings. The published 10,000-object ceiling cannot explain 15. Copyright restrictions on a file URL alone do not explain missing objects. CCB never requests the files.

Creator 02's two eligible images were published on 8 November and 20 October. The next post was 14 October. **Retention explains 15 down to 2.** It cannot explain 44 down to 15. Meta exposes a separate [accepted collaborator collection](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/collaboration#collaborative-media-list). Pagination there yielded 10 + 10 + 10 + 1 distinct, dated objects. The union is 46, two more than 44. Neither edge supplies a flag explaining membership in the profile counter. The count difference of 29 is provider-restricted at the level of exact attribution. Assigning 29 particular posts to it or attributing it to deletion, archiving or account conversion would be speculative.

Eight recent shared posts are retrievable now, separately. The sample returned counts for likes, comments, reposts, saves, shares and total views. Owner visibility controls can omit individual fields. These objects cannot enter owned rankings, campaign attribution, coverage denominators or the owned-media insights allowlist. A separate collaborator model would need owner provenance and access revalidation. Never count [carousel children](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-media/children) as additional independent performances.

## Authorization

[Unified Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login) uses graph.facebook.com with a business integration system user credential. Both tokens passed app, expiry, business and assigned-account checks. The client uses the assigned professional account ID. A system user ID, Page ID or CCB participant ID cannot replace it.

| GET operation | Official requirement and conclusion |
|---|---|
| /{ig-user-id}, /{ig-user-id}/media, /{ig-media-id}, /{ig-media-id}/children | [Unified permissions](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/permissions) and [media reference](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media) identify instagram_basic for profile and media reads. |
| /{ig-user-id}/collaborative_media | [Collaboration reference](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/collaboration) specifies instagram_basic on the collaborator account. |
| /{ig-user-id}/insights and /{ig-media-id}/insights | [Insights requirements, Unified Login column](https://developers.facebook.com/documentation/instagram-platform/insights) specify instagram_basic and instagram_manage_insights. Page permissions in the Facebook Login column do not apply to this path. |
| /me/assigned_instagram_accounts | [Assignment lookup](https://developers.facebook.com/docs/graph-api/reference/user/assigned_instagram_accounts/) succeeded. No permission escalation indicated. |

**No additional permission demonstrated necessary.** The debugger reported eight scopes per credential, including public_profile, the two required Instagram permissions, ads_management, ads_read, instagram_manage_comments, instagram_content_publish and instagram_manage_messages. Thus these runs cannot prove behavior with a reduced three-scope token. No grants changed. No ad, message, publishing, comment-body or token-management operations were run. Counts of interactions are available through insights. Extra privileges should be reviewed separately at credential renewal.

## Coverage matrix

**Now** means retrievable now, with live confirmation where specified. **Provider** means provider-restricted, including unsupported objects, thresholds, absent values and unsuitable definitions. **Permission** means permission-restricted. No retained missing measurement was shown to be in this class. **Retention** means retention-restricted under the provider or CCB window. **Future** requires further observations. Unmapped fields below have no current scheduled import, canonical persistence, calculation or display unless explicitly indicated. API responses seen by this diagnostic alone are never saved.

### Account and audience

Sources include the [profile fields](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user), [v27 account parameter list](https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/insights/), [metric definitions and breakdowns](https://developers.facebook.com/documentation/instagram-platform/api-reference/instagram-user/insights) and [general limitations](https://developers.facebook.com/documentation/instagram-platform/insights). Generic Graph enums include other products. Presence there alone does not establish usable Instagram results.

| Input | Retrieval, persistence, calculation and display | Gap |
|---|---|---|
| id, username, followers_count, media_count | Verified identity, account record and observed snapshots. Overview shows handle, latest followers and separate profile/post counts. Balance chart uses actual observations. | **Future** for comparable local snapshots. One observed balance date per Creator. |
| name, biography, follows_count, website | All returned on both profiles. CCB profile text remains participant-controlled. | **Now**. Optional profile metadata. Profile picture URL, has_profile_pic and publication flags are outside retained analytics. account_type was rejected on this route in the F02 checkpoint, **Provider**. |
| views, reach, total_interactions, profile_views | Explicit totals stored as period observations. Both had 60 complete IST days per metric and current/prior 7, 14 and 30-day windows. C01/C03, Overview, Growth and Engagement use aligned windows. Native daily reach also had 60 UTC-ending observations per account. | **Provider** for a single 60-day total, code 100. No summing unique reach. **Retention** for older data. An isolated seven-day window 80–73 days ago returned all four totals. Account insights generally extend up to 90 days. |
| follower_count | Native daily activity in account observations and Growth chart. 28 distinct dates projected, 30 valid dates retrieved per account. | **Now** for two missing ends per account, fixed below. **Retention** for older activity, 45–35 days ago returned code 100. |
| active_follower_count | Both total_value and time_series worked. Meta defines the former as end-of-period active followers excluding disabled/deactivated accounts. Three separate 29-day probes at offsets 0, 30, 60 yielded 27, 29 and 29 valid daily values respectively on each account. | **Now** within policy, **Retention** beyond. This is historical balance evidence. It needs its own metric definition and native 07:00/08:00 UTC end times. No conversion to midnight IST or substitution for a profile snapshot. |
| follows_and_unfollows | Two follow_type buckets on each account. The unbroken result supplied no usable scalar. | **Now** for flows. Cannot reconstruct exact prior balance snapshots. |
| accounts_engaged, likes, comments, shares, saves, replies, reposts | All returned day-period total_value results. C03 has component contracts. Current account ingestion passes aggregate interactions only. Media actions remain a separate basis. | **Now** for account component rates and engaged accounts. |
| profile_links_taps, website_clicks | Taps returned for both. Website clicks confirmed on 02. contact_button_type returned one category on 02 and no categories on 01. | **Now** for returned totals and buckets, **Provider** for absent buckets. No conversion or revenue attribution. |
| viewers, content_views | Viewers returned daily and range results. It measures estimated Accounts Center viewers. content_views yielded an empty dataset on 02. | **Now** for viewers. **Provider** for empty content_views, deprecated impressions and unsupported cross-surface totals. Do not substitute for reach or views. |
| follow_type and media_product_type | Reach and views returned follow_type groups. The label follower_type gave code 100. Views, reach, total interactions and applicable actions supplied surface breakdowns with varying coverage. | **Now** for populated groups, **Provider** for suppressed or empty groups. |
| follower_demographics, reached_audience_demographics, engaged_audience_demographics | Stored category counts for age, city, country, gender. C02 normalizes reported categories. Overview, Audience, Quality, Market and private improvements use eligible populations. Followers use last_30_days. Reached and engaged use this_month. | **Now** for supported alternative windows such as this_week where eligible. **Provider** for small populations, missing categories and excluded timeframes. Creator 01 lacked engaged evidence. Creator 02 had all three populations. Top 45 categories, no extrapolation. |
| follower_demographics_percentage | Five age buckets returned for 02. CCB computes its own distribution from reported counts. | **Now** as a distinct provider percentage basis. |
| online_followers | Worker selects one latest populated object. Stored activity supplies 24 bins per Creator to posting and overview. A 29-day query found 27 populated dated objects per account. | **Now** for historical bins within 30 days. **Retention** beyond. **Provider** for absent bins and unverified source zone. No assumed IST weekday pattern. |

### Content and performance

See [media fields](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media), [insights by product and action](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights) and [stories](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/stories). Media insights can lag by 48 hours and have a provider horizon of up to two years, subject to format and object eligibility. CCB still uses 60 days. All video entries in the two timelines were Reels.

| Input | Retrieval, persistence, calculation and display | Gap |
|---|---|---|
| id, timestamp, media_type, media_product_type, caption, permalink | Metadata on instagram_media. ID scoped to the connected account. Format, caption and date support post selection, content analysis, planning, ranking and explicit report links. | **Retention** for 36 and 13 older posts. Metadata alone cannot establish a complete publishing calendar. |
| views, reach, total_interactions, likes, comments, shares, saved | Lifetime measurement sets and metric values for 8 and 2 posts. Overview ranks, per-format means, C03, C04, recommendations and compatible report evidence use these observations. The saved metric maps to saves. | **Now** for all 70 required values. **Future** for fixed-age observations at 24 or 168 hours and follower denominators at observation. Current cumulative counters cannot fill missing historic snapshots. |
| reposts | Confirmed for feed and Reel sample insights. | **Now**. Separate from shares. |
| follows, profile_visits, profile_activity with action_type | Live feed samples returned all three. The reference also supports Stories. | **Now** for eligible posts. No automatic linkage to campaign outcomes. |
| ig_reels_avg_watch_time, ig_reels_video_view_total_time, reels_skip_rate | Creator 01 Reel returned all three. C04 attention contract exists, adapter currently supplies no units. | **Now**. Preserve units and fractional precision in a dedicated mapping. **Provider** for missing duration needed to calculate watch ratio. No downloading files for duration. |
| facebook_views, crossposted_views | Each returned for the tested Reel. | **Now** on eligible shared Reels, otherwise **Provider**. Keep separate from Instagram views. |
| like_count, comments_count, shortcode, is_comment_enabled, is_ai_generated, is_shared_to_feed, media_audio_type | Node counters and flags returned on applicable samples. | **Now**. Owner, username, alt_text and carousel children are optional metadata where present. Missing alt text is **Provider**. No raw asset or thumbnail URL retention. |
| view_count, reposts_count, saved_count, shares_count, total_like_count, total_comments_count, total_views_count | The main node reference restricts several fields to Facebook Login or an eligible owner and some include paid surfaces. The separate collaboration edge supplied all six requested counters including like_count and comments_count on its three-object 02 sample. | **Provider** where route, surface, format or owner settings limit the field. **Now** for returned collaborative counters only on that basis. Never use as fallback for organic insights. |
| total_likes, total_comments, total_views, impressions and legacy plays | Cross-surface insights are documented for Facebook Login only. Impressions are deprecated for current content. Legacy play counts are outside the current metric table. | **Provider**. No ads or Page permission request is justified. |
| stories, live_media | Both edges succeeded with no active items. Stories are a separate edge. Live media requires an active broadcast. | **Future** for fresh eligible content. **Retention** after the 24-hour Story window. **Provider** for excluded reshares, low view counts, regional restrictions and unavailable Unified story webhooks. |
| Story views, reach, shares, total_interactions, follows, profile_activity, profile_visits, link_clicks, replies, navigation with story_navigation_action_type | Documented by product. No live positive sample and no scheduled Story importer. | **Future** for observations before expiry. Use the Story-specific metric set and keep action dimensions separate. |
| Exact demographics for undisclosed groups, album-child performance, deleted or inaccessible media, continuous follower snapshots and fixed-age post history | No safe reconstruction from aggregate totals. | **Provider** for suppressed or inaccessible objects, **Future** for comparable observations. |

The documented tag, mention and comment-body APIs concern other people's content or text. They do not establish ownership. Threads metrics, quotes, messaging, live publishing, shopping, advertising, raw media URLs and Page-only administrative fields are outside retained analytics. No new access to these was attempted.

### Corrections and verification

- In lib/instagram/provider.ts the short refresh cursor derived from the most recent views observation also bounded follower activity. A two-day probe could recover only one of two missing dates per Creator. The corrected incremental request retrieves the eligible series up to min(30, configured retention) in the existing single request. The SQL revision check remains responsible for skipping unchanged measurements.
- Unified media discovery now sends a fixed since/until range on every cursor page and rechecks timestamps locally. This prevents old captions from consuming the 40 × 5 page budget. The cap remains and a continuing cursor at the cap is flagged as truncated. Empty pages with a successor continue, and returned URLs are never followed. The [account rate-limit code 80002](https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/media/) now uses the existing rate-limit retry classification.
- The F02 content panel distinguishes profile count from eligible owned posts. No change to analytics formulas, commercial disclosure, OAuth, RLS, retention, database definitions or historical records. Older [F02 live evidence and consumer trace](../F02-product-design/restoration/analytics.md) remains the record of the preceding write and browser verification.
- The audit compared connected-account data from ccb_private.p10_read under the mapped participant identity in a read-only transaction with fresh Graph reads. The corrected retrieve routine returned all 30 follower dates on both profiles, including two missing ends each. Its retained IDs matched the database in both directions. Of 56 and 14 current lifetime comparisons, 54 and 13 matched respectively. Only views differed, two posts on 01 and one on 02. Counters can change between syncs. No new database write was performed. The next authorized sync can refresh them.
- Running prepare, dashboardInsights and buildDays on the existing projections yielded six dashboard measures and four period comparisons per Creator. The 60-day daily rate had 58 and 60 defined points respectively. A missing or zero denominator is left unavailable. Persisted data reaches the interface through app/instagram/actions.ts page filtering. Commercial release controls remain in effect.
- A large expanded collaboration read on Creator 02 timed out and returned HTTP 500 code 1 on retry. Smaller paginated metadata reads completed and the separate counter sample succeeded. No inference of missing permission from a transient failure.
- Automated suite 923 passed, zero failed, skipped or cancelled, including 920 inherited and three new regression tests in tests/p09-coverage.test.mjs. TypeScript no-emit passed. Production build passed with 17 static pages. The isolated Chromium suite passed 39 checks including sanitized print. This browser suite uses controlled evidence. The live checks here use Meta and the authorized internal database independently of that suite.

### Repeat the read-only checks

From project, run `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/p09-coverage.mjs` on the internal verification host. It requires the approved participant manifest, internal project guard, a connected slot and matching provider credentials. It writes no Graph payload, asset or database record. Run only the needed mode to conserve quota.

| Mode | Purpose |
|---|---|
| No flag | Page-size, expanded-edge and time-range comparisons, follower coverage, story, live and child counts |
| --metrics | Account and representative media probes, including optional metrics and known unsupported ranges |
| --compare | Accepted collaboration pagination, sample counters and follower/viewer response shapes |
| --history | Three historical active-follower samples, with no persistence |
| --verify | Corrected incremental retrieval, retained ID equality, counter differences and dashboard coverage |
| --second | Optional restriction to Creator 02 with any mode |

For regression use `node --test tests/*.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/next/dist/bin/next build` and `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/p09-controlled-browser.mjs`. This checkpoint does not start P17.

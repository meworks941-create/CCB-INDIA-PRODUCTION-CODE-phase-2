# Security, privacy, limitations and production integration

## Findings
- All untrusted records pass runtime validation, with a cap of 10,000 records per profile. Records from another account, or that mix simulated and measured data, are rejected before calculation.
- Data is rendered as React text only. There is no `dangerouslySetInnerHTML`.
- Permalinks are accepted only as https instagram.com URLs. They are linked only for measured data, with `rel="noopener noreferrer"`, and are never fetched.
- No media is downloaded, processed or stored, and duration is never derived from media.
- Captions are used only to extract creator-written hashtags. Nothing is inferred about people, sensitive traits or audience identity.
- There are no network calls, secrets, new dependencies or browser storage.
- Public portfolio and media-kit routes do not import `lib/content-intelligence`, and the browser check confirmed no leakage.
- Frontend binding of account and provenance is a correctness safeguard, not authorization.

## Limitations
- **Measured Wealthcrafter data.** It has no timestamped observations, counts, durations, watch time or skip rate. Every C04 capability is therefore verified only on synthetic scenarios. For Wealthcrafter, the view shows supplied rows and a reported summary that cannot be recomputed.
- **Reported figures.** The 16.749 s watch time, 45.7% skip rate and 81.6% view share mentioned in project notes are not in the local source and are not shown.
- **Unverified sample labels.** The earlier "44 Reels" label versus "36 Reels of 44 items" could not be verified.
- **Thresholds.** These are presentation choices, not calibrated on real creators: 25% contrast gaps, 20% uplift and trade-off gaps, MAD-based gates, and the 5- and 10-post tiers.
- **Bases.** Only 24 h and 7 d fixed-age bases are exposed. Longevity uses whatever cumulative snapshots exist, including 14-day snapshots.
- **Period-specific activity** exists only where interval observations cover exactly the selected window.
- **Topics** depend on creator-assigned categories and tags. Unassigned posts stay unclassified, and there is no automatic classification.
- **Format comparisons** of watch time apply only to Reels and videos. Stories are analyzed only when compatible observations exist.

## Production integration requirements
1. **Server-side media ingestion.**
   - Fetch media fields `id`, `media_type`, `media_product_type`, `timestamp`, `permalink` and `caption`, plus a duration where the API supplies one.
   - Fetch media insights `views`, `reach`, `total_interactions`, `likes`, `comments`, `shares`, `saved`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time` and, where available, skip-rate metrics.
   - Store explicit units (Meta reports watch time in milliseconds), the API version, collection time and paid scope.
2. **Fixed-age snapshots.** A scheduled job captures media insights at 24 h, 7 d and optionally 14 d after publication (±1 h or 5%), followed by daily lifetime snapshots for longevity.
3. **Retention.**
   - Keep detailed performance snapshots for a rolling 60 days.
   - Metadata for older posts may be kept separately, but its performance history must not be extended without an approved summary design.
   - Do not store media binaries or thumbnails.
4. **Categories and tags.** Creators manage them in a workspace-scoped table, and edits are audited.
5. **Authorization.**
   - Supabase RLS limits rows to the owning creator workspace.
   - Tokens are stored server-side only.
   - Content analytics stay private unless the creator explicitly publishes an allowlisted summary.
6. **Later modules.** The Content Experiment Laboratory (CR11) and Publishing Intelligence (CR06) should consume `analyzeContent` outputs and pattern candidates rather than re-deriving them.

# Security, privacy, limitations and production integration

## Findings
- All untrusted records pass runtime validation. Records from another account, or that mix simulated and measured data, are rejected before calculation. There is a cap of 5,000 records per profile, and labels are length-limited.
- Data is rendered only as React text. There is no `dangerouslySetInnerHTML`, no network calls, no credentials, no new dependencies and no browser storage.
- Only aggregate counts are processed. No personal data, media binaries or captions are stored.
- Public portfolio and media-kit routes do not import `lib/engagement`. The browser check confirmed that no engine output appears there.
- Account and provenance binding in the frontend is a correctness safeguard. It does **not** replace authorization.

## Limitations
- **Undated Wealthcrafter sample.** The measured data supports only raw values and same-record rates (15.34% per reach, 1.40 per 100 views). Period comparison, cohorts, concentration, percentiles and format analysis are unavailable for it.
- **Interaction types.** The 73-action list cannot be reconciled with the 75 total and is shown as a classified subtotal.
- **Accounts engaged.** The reference figure of 66 is not in the local source and is shown as not collected.
- **Synthetic data.** Every cohort-level capability is verified only on synthetic scenarios.
- **Fixed ages.** Only 24 h and 7 d bases are exposed. Other ages require configuration.
- **Thresholds.** These are presentation safeguards and are not calibrated against real creator data.
- **Engaged-account subset.** The subset property is assumed from the provider definition and is flagged, not corrected, when it is violated.
- **Format comparisons** are observational. Topic and creative effects belong to Content Intelligence.

## Production integration requirements
1. **Server-side Meta ingestion.**
   - Account `insights` with `metric_type=total_value` for `reach`, `views`, `accounts_engaged`, `total_interactions`, `likes`, `comments`, `shares`, `saves`, `replies`, `reposts` and `profile_views`. Each request covers the exact 7, 14, 30 or 60-day window and the previous 7, 14 or 30-day window, stored with `since`/`until`, timezone, API version and collection time.
   - Media insights per item, stored with publication time, format and the metrics supported for that format. Unsupported metrics are recorded as `unsupported`, not zero.
2. **Fixed-age snapshots.** A scheduled job captures media insights at 24 h and 7 d after publication, within ±1 h or 5%, together with the follower count at capture. Without this, lifetime comparisons remain age-biased.
3. **Paid scope.** Record whether boosted or ad interactions are included. Never combine scopes.
4. **Retention.** Keep detailed account windows and media snapshots for a rolling 60 days. Older detail is deleted, not summarized, unless approved historical summaries with compatible definitions are introduced later.
5. **Authorization.**
   - Supabase RLS limits rows to the owning creator workspace.
   - Tokens are stored server-side only.
   - Brand or public exposure needs explicit creator consent and an allowlisted aggregate view.
   - Detailed engagement analytics remain private by default.
6. **Downstream modules** (Content Intelligence, Posting, Brand matching) consume `analyzeEngagement` outputs, not raw arrays.

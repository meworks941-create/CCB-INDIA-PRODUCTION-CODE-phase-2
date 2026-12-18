# Security, privacy, limitations and production integration

## Findings
- All profile components and context events pass runtime validation. Components from another account, or mixing measured and simulated data, are refused and never combined. Follower history is capped at 20,000 records.
- Creator context notes are limited to 200 characters, trimmed, and rendered as React text only.
- There are no network calls, credentials, browser storage or new dependencies. No LLM is used.
- Only aggregate counts and distributions are processed. No individual follower is identified or classified.
- No authenticity percentage, fake-follower figure, bot probability, trust score or fraud claim is produced. Tests and browser checks scan output for such wording.
- Public portfolio and media-kit routes do not import `lib/audience-quality`, and the browser check confirmed no leakage.
- Frontend account binding is a correctness safeguard, not authorization.

## Limitations
- **Uncalibrated thresholds:** modified Z 3.5, minimum baseline 10 and maximum 28, reconciliation tolerance max(2, 1%), composition TV 0.25 and 0.15, top-post share 0.5, and the 75th-percentile high-performing post.
- **Measured data.** Wealthcrafter has no dated follower history or daily flows, and its demographics lack collection dates. Screening, persistence and reconciliation are verified only on synthetic scenarios.
- **Creator context events** exist only in scenarios. They are not persisted and cannot be entered in the UI.
- **Composition** covers country and age only. Gender appears in data completeness but has no comparison indicator.
- **Fixed engagement basis.** C03 uses the 168 h basis, falling back to lifetime; content uses a 60-day lifetime pool. These are not user-selectable here.
- **Leakage testing** covers growth baselines only. Composition and engagement reuse C02 and C03 comparisons as they are.
- **Brand access** is not implemented.
- **Daily boundaries** follow C01: a daily change spans consecutive snapshots in the growth timezone and inherits C01's handling of DST days.

## Production integration requirements
1. **Follower history sync.** A server-side daily job storing the follower count, follows and unfollows per day with collection time, API version and the source timezone. Accumulate day by day; never backfill or interpolate.
2. **Demographics.** Store follower, reached and engaged breakdowns with collection date and reporting window, as C02 requires, so comparisons and stability become compatible.
3. **Engagement and content.** The C03 and C04 fixed-age snapshot jobs (24 h and 7 d) and paid-scope capture.
4. **Creator context events.** A creator-scoped table (date, kind, note, `creator-provided` source, created and updated timestamps), editable only by the owning creator, with an audit trail. Events remain context, not verification.
5. **Retention.** Rolling 60 completed days of detailed records and events; delete older detail.
6. **Authorization.** Supabase RLS restricts all rows to the owning creator workspace. Tokens stay server-side.
7. **Brand integration.** Brand users must not query raw quality indicators. A future Brand view needs:
   - explicit, revocable creator consent per brand;
   - a server-generated, versioned summary carrying the definition version, windows, coverage and the fixed authenticity statement;
   - no ranking, filtering or scoring of creators by quality states;
   - access logging.
8. **Calibration.** Before thresholds are tuned, review flagged days against known campaign and content calendars for real accounts. Keep the states as screening language.

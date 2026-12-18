# Security, privacy, limitations and production integration

## Findings
- All untrusted activity, content and preference inputs pass runtime validation, with a cap of 20,000 activity records per profile. Records from another account, or that mix measured and simulated data, are refused.
- Data is rendered as React text only. There are no network calls, credentials or new dependencies. Nothing is scheduled or published to Instagram.
- The only new browser storage is the creator's own scheduling preferences under `ccb-publishing-preferences:<account>`, revalidated on load.
- Only aggregate hourly counts are processed. No personal data is used, and the timezone is never inferred from audience geography.
- Public portfolio and media-kit routes do not import `lib/publishing-intelligence`, and the browser check confirmed no leakage.
- Frontend account binding is a correctness safeguard, not authorization.

## Limitations
- **Measured data.** The Wealthcrafter workspace has no hourly activity records and no timestamped publications, so every C05 capability is verified only on synthetic scenarios. The reported hourly sample is not shown because it is not a local record and its timezone is unverified.
- **Leftover modeled claims.** The Creator dashboard "Suggested window: 6–9 PM" card, the Copilot posting-time answer and the "Evening publishing window" experiment still describe the earlier modeled window. They lie outside this module and should be aligned in a later pass.
- **Thresholds are uncalibrated product choices:** k = 5, the 3/5-post tiers, the 1.05/0.95 strength bands, the 18-hour window minimum and the 0.15 flatness rule.
- **Plan gaps** are wall-clock in the planning zone. On a DST-transition week the real elapsed time can differ by the shift.
- **Holdout.** The activity-only ranking uses the full activity profile, not a time-split one, and holdout results are descriptive only.
- **Weekday × slot** combinations are listed only when they have at least 3 posts. With roughly a post a day they rarely do.
- **Paid scope** follows the C04 selection. Mixed-scope histories are analyzed one scope at a time.

## Production integration requirements
1. **Server-side daily sync** of Instagram `online_followers`:
   - store each value as a date-hour record with the provider's actual hour timezone, as documented by Meta and verified against a known sample before trusting it;
   - include API version, collection time and availability;
   - accumulate history day by day (Meta returns limited recent history) and never backfill.
2. **Publication history.** Media `timestamp` stored with its offset, plus the C04 fixed-age snapshot jobs (24 h and 7 d). Record `publishingCoverage`, the period over which the media list is complete.
3. **Retention.** Keep detailed activity and media snapshots for a rolling 60 days; delete older detail.
4. **Preferences.** Move scheduling preferences into a creator-scoped table with an IANA timezone. They are currently stored only in the browser.
5. **Authorization.** Supabase RLS restricts rows to the owning creator workspace, tokens are stored server-side only, and publishing analytics stay private.
6. **Later modules.** Any future automated scheduling (Content Studio CR13) must treat this plan as advisory input requiring explicit creator confirmation.

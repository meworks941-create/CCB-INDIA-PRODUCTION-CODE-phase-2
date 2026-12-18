# Security, privacy, limitations and future integration

## Privacy and security findings
- All untrusted demographic input passes through `normalizeDataset`. Datasets with mismatched accounts or provenance are rejected, so populations from different accounts cannot mix and simulated data cannot mix with measured data. Datasets are capped at 200 per profile and categories at 500 per dataset, and labels at 120 characters.
- No HTML is rendered from data. All labels go through React text nodes, and there is no `dangerouslySetInnerHTML`.
- No credentials, network calls, Supabase or Meta clients, external tracking, map services or new dependencies were added.
- Only aggregate counts are processed. No personal data is collected or inferred: no individual location, age or gender, and no income or nationality from country.
- The only new browser storage is the creator's own target-market list: up to 5 ISO codes per account, in `localStorage` key `ccb-audience-targets:<account>`.
- Public portfolio and media-kit renderers do not import `lib/audience` and were browser-checked for demographic leakage. They continue to use the `publicStatisticDefinitions` allowlist.
- Frontend account binding is a correctness safeguard. It is **not** authorization.

## Limitations
- The measured Wealthcrafter sample lacks a collection date, reporting window, population totals and a completeness guarantee. Its results are therefore descriptive shares of reported categories only. Follower-versus-reached comparisons and composition history are unavailable for it.
- Follower cities and engaged demographics are absent from the sample and are shown as "Not collected". Earlier notes say engaged demographics were unavailable from the provider, but without provenance they are not labeled "withheld".
- Country names are recognized in English through `Intl.DisplayNames`, plus explicit aliases. Unrecognized labels are kept but excluded from target-market matching.
- Results are descriptive population summaries. Provider demographics may be estimated, rounded or thresholded. No confidence intervals or significance tests are produced.
- Joint breakdowns are analyzed, but the UI breakdown selector exposes marginal dimensions only.
- The "Audience Quality" sidebar entry still opens this view. CR07 is not implemented.

## Future production integration requirements
1. A server-side adapter maps Graph API `follower_demographics`, `reached_audience_demographics` and `engaged_audience_demographics` responses (`metric_type=total_value`, `breakdown`, `timeframe`) to `AudienceDataset`. It records `apiVersion`, `collectedAt` with an offset, the provider timeframe and the actual window when known, and `availability` (`provider-withheld` when Meta does not return data under its thresholds). It sets completeness only from documented provider semantics. `populationTotal` is set only from a total of the same metric, timeframe and collection.
2. Persistence in an `AudienceSnapshot` table keyed by account, population, breakdown and collection, with a rolling 60-day retention job. Snapshots are never summed or merged across windows.
3. Authorization: Supabase RLS limits rows to the owning creator workspace. Brand or public access needs explicit creator consent and a separate allowlisted aggregate view. Detailed demographics stay private by default.
4. Token storage for Meta must be server-side only. No Instagram media binaries are stored.
5. Later modules (CR07 quality, Brand matching, engagement intelligence) should consume `analyzeAudience` outputs and the `Comparison` and `Segment` types, not raw arrays.

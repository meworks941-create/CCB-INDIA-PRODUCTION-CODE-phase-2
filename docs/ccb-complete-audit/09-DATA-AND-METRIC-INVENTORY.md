# Data and metric inventory

| Data group | Fields/examples | Current source and type | Period / production source | Readiness |
| --- | --- | --- | --- | --- |
| Creator identity | name, handle, city/state, category, language | seeded `CreatorProfile`; verified demo and fictional marketplace labels | Current profile snapshot; future authenticated profile | Demo only |
| Creator audience | followers, age, gender, countries, reached demographics | `verifiedMetrics`, demographics in `ccb-data.ts` | Snapshot period is not consistently explicit; authorized Instagram Insights required | Partial |
| Content | format, date, views, reach, interactions, saves/shares, lifecycle | seed arrays and generated series | Rolling detailed 30-day; latest media metrics and selected lifecycle snapshots | Mixed verified sample/simulated |
| Growth | follows, unfollows, net, follower series | generated `chartSeries`/`simulatedGrowthSeries` | 90 points currently; production rolling 30-day plus monthly summaries | Simulated |
| Brand creator records | campaign, application status, rate | shared local arrays and user actions | Event-driven in demo; production PostgreSQL records | Demo |
| Deal business | source, dates, status, proposed/negotiated/agreed/paid, expenses/hours | `ProfessionalDemoState` | Business records should persist independently of Instagram retention | Demo; typed |
| Quotation/invoice | dates, amount, discount, tax, paid/status, items | local professional state | Durable production financial record | Demo; reconciliation required |
| Goals/experiments/actions | targets, baseline, metric, due date, completion | local professional state | User-authored business data | Demo |
| Availability | max concurrent, days, dates, formats | local professional state | Current/future availability | Demo |
| Advertising | spend, impressions, reach, clicks, conversions, value | seeded ad and amplification arrays | Real authorized Ads insights/attribution source | Fictional simulation |
| Authorization | brand/campaign/content/status/rights/expiry/cap | local records | Meta policy/API rights separately verified | Simulation |
| Portfolio | profile, six template key, visible stats, services, cases | `PortfolioProfile` and browser state | Cross-device persisted public profile requires backend | Demo |
| Portfolio analytics | visits/enquiries/downloads by period | simulated counters | Consent-based real event tracking if adopted | Simulated |

Fields with production requirements include explicit units, currency, time zone, source, reporting window, retrieval timestamp, authorization scope, missingness, and retention policy. Public portfolio exposure must use an allowlist, not private analytics state.

Wealthcrafter original extraction file was not found in the prototype source. Existing values are preserved as coded, but website clicks/profile-link taps cannot be reconciled against an original export. No missing metric should be inferred.

## E01 shared platform extension

E01 entity grains cover auth identity, organization, membership, provider evidence, request, decision, individual grant, receipt and event. Contact details and private Admin notes are confined to detail records in the local model. [E01 implementation](../ccb-engineering/E01-trust-access/README.md)

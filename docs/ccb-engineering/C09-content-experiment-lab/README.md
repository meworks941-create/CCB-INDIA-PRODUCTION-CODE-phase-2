# C09 / CR11 — Content Experiment Lab

**Status:** Implemented for demonstration review in Reports → Growth & experiments. Provisional acceptance belongs to the user. Earlier experiment notes stay in the existing professional state and remain readable. Their single-group lifetime values are not carried into two-variant results.

## Scope and eligibility

- **Category and format:** Compare two canonical formats or distinct category labels. Use recorded categories or explicitly declare a label. Video-only metrics require video formats.
- **Duration:** Compare video posts by recorded duration. Ranges include the lower bound and exclude the upper bound.
- **Publishing time:** Compare recorded publication instants in the source reporting zone using the C05 timezone helper. Windows include the start and exclude the end. Ranges crossing midnight are supported.
- **Posting frequency:** Join C05 complete publishing weeks to exact C03 account windows for reach or views. Assign each non-overlapping seven-day period once. Count ranges include both endpoints. Reach comes from the provider window and is never summed from post reach. The existing retention window can hold at most eight complete weeks, so these experiments can produce early results but cannot reach ten weeks in each group.
- **Sponsored versus organic:** Creators declare sponsored or not sponsored. Both variants use the same selected distribution scope, organic only or organic and paid combined. Unknown sponsorship and unknown distribution do not qualify.
- **Educational versus entertainment and content series:** Creators explicitly assign posts to named variants. Unclassified posts do not contribute to results.

Experiments accept closed historical dates or future observation plans using the same model. The date range includes both selected dates. Post comparisons use C04 normalization and fixed-age observation selection at 24 or 168 hours, including its established timing tolerance. C03 supplies interactions per reached account, saves and shares per 1,000 reached, and numerator/denominator pairs for pooled rates. Scope, account, provenance, collection time, metric, and publication time are checked through existing contracts. Missing, conflicting, expired, and incompatible measurements cannot contribute. The legacy measured account can save plans and assign supplied posts, but its post results lack known measurement ages and the account has no recorded publishing coverage. The labelled post example uses C04's existing fictional account. The weekly example uses C05's irregular publishing history and explicit fictional C03 weekly totals. Neither source contributes to measured-account experiments.

## Calculation and lifecycle

The primary per-observation result is the median. The optional, explicitly named pooled interaction metric uses C03's sum of interactions divided by sum of reach across matched posts. The subtraction is always B minus A, with its sign reversed for directional improvement for lower-is-better metrics. Relative improvement divides directional improvement by a positive A value. Rate differences are displayed in percentage points. Variability is the interquartile range using the existing linear interpolation. The smaller group sets the evidence state: fewer than three eligible observations suppress the comparison, three through nine produce an early result, and ten or more support a descriptive summary with variability. These thresholds describe the product display. The comparisons are observational.

Creators can create, edit, attach or remove observations, mark complete, archive, and revisit archived results. Nonmaterial edits keep assignments. Changing the dimension, variants, metric, scope or observation age starts a new revision and clears incompatible assignments. Completion freezes configuration and references. It does not copy observations or computed outcomes into storage, so expired measurements can still become unavailable.

## Storage, UI and performance

C09 adds a versioned field to the existing browser-local professional workspace. Reads validate each configuration and recover valid rows beside malformed rows. Account binding scopes visibility and analysis. Duplicate experiment and assignment IDs do not contribute extra records. Stored state contains configuration, manual classifications and observation references. It contains no media, provider credentials or duplicated analytics. The 60-day analytics policy remains in place. React renders user text as text.

The existing insight kit supplies sections, selectors, empty states, summary cards, explanations and next steps. The current palette, typography and shell are reused, with blue and purple variant markers. Profiles are prepared once when the source changes. Account-window lookup uses an index, and normalized post selections are reused across cards with the same scope and age. No additional packages, requests or backend services were introduced.

C09 follows the supplied design-of-experiments principles of one declared comparison, meaningful replication, comparable outcomes and clear confounding limits. [Penn State STAT 503](https://online.stat.psu.edu/stat503/Lesson01) and [Meta Blueprint Insights](https://en-gb.facebook.com/business/learn/lessons/instagram-insights-course) are reference points. Repository-pinned metric definitions govern eligibility.

## Deferred production integration

Production authentication, Supabase persistence, migrations, RLS, server-side authorization, transactional concurrency and live Instagram validation remain deferred. The prototype uses browser-local state. No deployment or production data change was made.

## Verification

- The baseline passed all 200 tests. The final suite passed all 209 tests with no failures or skips. Nine C09 tests cover all seven dimensions, the requested numerical fixtures, pooled and median rates, incompatible or missing observations, conflicting snapshots and saved-state recovery.
- TypeScript and the Next.js 16.4.6 production build passed. There is no configured lint command or separate integration-test command.
- The focused Chrome script passed 24 assertions against the production build. It verified measured-account planning and assignment without outcomes, example-account separation, a six-post early comparison, edits, reload, completion and archive. The fictional comparison showed 1,930 versus 2,177 views, a difference of 247 or 12.8%. The run observed no console errors, warnings or outbound requests.
- The desktop and 375 px mobile captures were visually inspected. The two variant values and their sample counts remain readable together on mobile. The capture includes the shared workspace shell. [Desktop](screenshots/desktop.png) · [Mobile](screenshots/mobile.png)
- On Windows with Node 24.12.0, 100 evaluations of 53 assigned fixture posts had a 0.107 ms median after 10 warm-up runs. This measures a comparison against a prepared source and excludes browser rendering and storage.

### Files

- Domain, validation, source adapters and comparison logic: `lib/content-experiments/`.
- In-place view and styling: `components/ccb/content-experiment-lab.tsx`, its CSS module and `creator-business-workspace.tsx`.
- Existing workspace state extension: `lib/professional-data.ts`.
- Verification: `tests/content-experiments.test.mjs` and `scripts/verify-experiments-browser.mjs`.

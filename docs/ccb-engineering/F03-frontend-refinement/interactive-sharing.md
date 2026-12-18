# F03 interactive sharing and visual summaries

## Creator workflow

Open Sharing in the signed-in Creator workspace. Select the category name to review or change individual metrics. A switch on a fully enabled or disabled category changes that category locally. A mixed selection opens the individual editor. Done closes the editor. Save preferences is the only way to apply edited selections. Withdraw all still requires confirmation. Leaving with unsaved changes triggers the existing warning.

| Category | Existing preference keys |
|---|---|
| Profile and growth | followers, netGrowth, growthPercent |
| Performance and engagement | reach, views, interactions, likes, comments, shares, saves, engagementPerReach, contentViews, formatViews |
| Audience insights | audienceCountries, audienceCities, audienceAges |
| Collaboration history | completedCollaborations |

No new grants or category keys are persisted. The consent form sends the original allowlisted IDs and draft revision. The collaboration option refers only to the count of selected completed CCB collaborations. Gender in the owner's chart has no separate disclosure permission. Connected Brand owners can request only the follower count. Approval uses saved consent. Agents cannot request it. Revocation, rejection and withdrawal use the original decision model. Consent does not override the commercial Instagram release hold.

## Visuals and privacy

The private summary reads p10_read only after the authenticated Creator workspace and Sharing and Overview checks. Audience Intelligence, Content Analytics and Engagement Analytics require their own entitlements. Private data stays outside the portfolio projection. The connected Brand preview uses the existing authorized publication view and does not simulate a grant.

* Audience uses the existing distribution engine. Percentages describe reported categories. Switch the population, change cities to countries, select a bar for counts or open a heading to inspect the full distribution.
* Top posts uses lifetime measurements on up to three ranked, retained owned items. Switch metric or inspect a post. The projection does not send media IDs, foreign posts, image assets or permalinks.
* Performance uses C03 account windows and the daily trend pipeline. Switch between 7, 14 and 30 days and five metrics. The rate delta uses percentage points. Select a day by pointer, touch or arrow key. Missing observations remain unavailable. The panel replaces the example score in the visual reference.
* The owner view refreshes while visible and after visibility changes. Existing background scheduling and account synchronization are untouched.
* Both commercial workspaces use campaign results scoped to the current page, including search. The status distribution filters a page with multiple states. Saved delivery reports use mandatory deliverable and publication counts with separate progress bars. No Instagram values are released to commercial workspaces.

## Expandable controls

The review covered summary elements across the product source and the shared analytics presentation kit. Recurring calculation instructions and evidence now use contextual information buttons. Market and improvement findings and content recommendations present their key results inline. Request eligibility is beside Brand requests and delivery rules appear by progress. The remaining expandable groups serve filters, detailed tables, history, settings, secondary editors, account management, evidence, safety or disclosures. Private analytics and public preview remain distinct. This was a source review and targeted live exercise, not an exhaustive walkthrough of every conditional state.

The private local screenshots are under .tmp/ig-restoration/f03/visual. Do not publish account captures. The read-only browser check exercises drafts without submitting consent or changing Brand decisions.

## Verification

The full 942-test suite and TypeScript passed. The optimized build completed with 18 generated pages. The optimized authenticated Chromium harness passed 98 checks across the two connected Creators and the Brand and Agent campaign and saved report views. Widths were 1440, 320 and 375 CSS pixels. Light desktop and dark mobile captures were visually inspected. The development checks additionally covered an unconnected Creator, Overview, Engagement Analytics, Potential Market Finder and Areas to Improve. The harness compared the exact 17 unique metric IDs to the canonical registry, exercised unsaved drafts and discard, opened the connected Brand preview, switched metrics and periods, and inspected segment and post values. No preference or approval was committed. The saved report exercised one real status. Multiple-status filtering was not available on those single-status pages. This checkpoint does not claim a new provider sync, new approval lifecycle exercise or production readiness.

Use node scripts/f02-checkpoint.mjs f02-closure-f03-interactive --verify inside project to compare the private local recovery and working files against the saved SHA-256 manifest. Recovery excludes credentials, database, dependency installation, and runtime caches.

# CCB India · F05 implementation review

> **Historical snapshot from before migration 67.** The current [integration report](../F05-integrated/README.md) and [verified function definitions](../F05-integrated/FUNCTIONS.md) supersede the earlier eligibility findings, compatibility handling and release instructions.

20 December 2026 · `internal-preview` · starting commit `0d3a111`

## Release status

The local code and privacy checks are implemented. **Live Brand and Agency discovery and recommendations currently return no creator profiles.** The authorized Supabase directory cannot establish active Instagram eligibility across workspaces. Returning old directory rows would list disconnected accounts. The interface shows an eligibility notice until a separate database change can supply proof. Existing relationships, applications, saved records and historical data are preserved. No database change, permission expansion, provider release, Git commit, push or deployment was performed.

- [Visual review gallery](gallery.html) contains 78 before-and-after pairs from 25 screens. Use the workspace, screen and viewport selectors or the previous and next controls. Screenshots are local, private and ignored by Git.
- [Database handoff](DATABASE-HANDOFF.md) describes the exact restrictions, proposed response interface and behavioral changes. [Function snapshot](FUNCTIONS.md) includes 28 definitions from the authorized Supabase catalog. [Schema](SCHEMA.md) covers 30 tables and 11 read policies. These are documentation only.
- [Route coverage](ROUTES.md) separates page layout observations from actual workflow tests.

## What changed

- Adjusted shared typography, controls, navigation, tables, panels, dialogs, chart colors, focus styling, compact dashboard metrics and mobile layouts in both themes. Retained the official CCB India lockup, workspace switcher, existing routes, Google Trends in Content Studio, notifications and analytical engines.
- Built a responsive directory with category, location, sorting, connection filtering, search, pagination, meaningful loading and error states. Each card leads to a profile within the authenticated workspace. Browser back and a return link preserve the current search. Profile links recheck the same page and can become unavailable after a reorder. An unpublished portfolio is allowed. Published material uses the existing safe portfolio projection.
- Profile actions retain saving, evaluation, invitations, reporting, connecting, accepting, declining, withdrawing, blocking and removing. Messaging requires both an accepted relationship and the database's message capability. Commercial Connections search routes creator queries through the active-only path. Existing Contacts and messaging recipients still use the relationship API.
- View as Brand uses the same card and profile. It displays the owner's saved group counts separately from viewer-visible information. Portfolio controls stay under portfolio and media kit. The Sharing shortcut opens the new preview. The two main switches and all 17 underlying permissions remain intact.
- Only authorized source fields enter the profile response. No guessed handles, portrait substitutions, artificial badges or analytics were introduced. The avatar fallback uses initials. The audience chart can switch between authorized distributions. No time-series chart or median is synthesized from other values. Performance measurements and chart data stay absent under the current hold. Current profile publication and Instagram use restrictions still apply.

## Loading and performance

The previous directory reset the row array, pager and status for every refresh. The live channel scheduled an extra refresh on first readiness, background authorization ran every 25 seconds, and focus triggered another destructive reset. During offline fallback two timers could overlap. The notification badge and directory share the stream.

The new directory keeps the same mounted result during periodic checks, invalidates on access events or hidden pages and discards failed reads. It uses a private no-store POST, 260 ms search debounce, abort signals, atomic page reset and 20-row pages. An abort cancels the browser request and prevents late rendering. It does not guarantee cancellation of an already executing database query. Initial channel readiness no longer duplicates the initial request. Reconnects, permission changes, background authorization, offline polling, Instagram synchronization and notifications remain enabled. Recommendation refreshes no longer blank the list on ordinary focus. Concurrent owner reads are coalesced while a request is active.

| Local Chrome observation on Brand discovery | Before | F05 |
| --- | ---: | ---: |
| Workspace POST calls over 28 seconds idle | 3 | 2 |
| Visible loading resets over that interval | 1 | 0 |
| Additional POST calls after one focus event | 1 | 0 |
| Additional visible resets after focus | 1 | 0 |
| POST calls after four rapid search edits | 1 | 1 |
| Additional POST calls after changing connection filter | Unmeasured | 1 |

These are single-run counts of browser fetch POSTs, including notification work. The original response contained four professional rows, while F05 receives the pending state. These observations show the refresh behavior only. They do not measure populated production throughput, end-to-end latency or a database speedup.

## Verification

| Check | Result |
| --- | --- |
| Original Node suite | 995 passed |
| Updated Node suite | 1,008 passed, zero failures and skips, including 13 F05 cases |
| Windows | Next.js production build and TypeScript passed |
| Layout sweep | All 132 authenticated destinations opened across 51 Creator, 40 Brand and 41 Agency pages. No page-level horizontal overflow in the final 396 width checks. An earlier Creator Overview tablet overflow did not recur in two subsequent runs. Agency Content Calendar passed on retry. |
| Clean Ubuntu WSL build | Node 24.24.0, pnpm 12.3.4, frozen lockfile, 407 packages reused, 20 routes, build and typecheck passed |
| Vercel | Existing runtime and Instagram Preview tests passed. Local Preview configuration shape check reported no issues. No Vercel deployment was made. |
| Authenticated browser | Local production server with existing internal Creator, Brand and Agency accounts against the authorized Supabase project. Captured light desktop at 1440 px, dark tablet at 820 px, light mobile at 375 px and additional dark desktop captures for discovery and View as Brand. |
| Direct access | Both commercial roles received only the pending status with private no-store headers for a real target. Creator preview rendered card and full profile, no measurement values and no portfolio editor. Two Sharing switches rendered. |
| Controlled tests | After genuine captures, separate browser-only responses exercised profile navigation, return, messaging visibility for connected and unconnected viewers, and removal on invalidation for both commercial roles. No messages or invitations were sent. The unit suite covers all four sharing combinations under the actual hold and an isolated permitted-policy copy. |
| Instagram | Existing tests cover authorization, callback, disconnect and reconnection. Observed the owner workspace and import UI. No live disconnect, reconnect, grant or withdrawal was performed. |

## Remaining acceptance work

1. Review and separately authorize the Supabase migration. Verify cross-workspace active-only counts, filters, ranking, direct links, blocked pairs, revoked scopes, disconnected sessions and real-time invalidation with real eligible creators.
2. Confirm identical externally projected identity and saved-permission effects in the owner preview once the new contract exists. Obtain separate permitted-use approval for provider metrics and a specific Agency disclosure policy before considering any release change. Validate evidence quality, photo sources, measurement windows and derived-metric dependencies against the approved projection.
3. After explicit release approval, test a protected Vercel Preview using the real session cookies, environment, cross-tab changes, provider callback, worker jobs and authorized disconnect and reconnect. Repeat performance checks on populated pages. Local route coverage cannot establish hosted integration correctness.

## Changed application and test files

| Area | Paths |
| --- | --- |
| Application theme | `app/layout.tsx`, `app/studio.css`, `app/workspace.css`, `app/refinement.css` |
| Server | `app/commercial/actions.ts`, `app/social/actions.ts`, `app/social/creators/route.ts`, `lib/foundation/creator-directory.ts` |
| Workspace under `components/ccb/` | `authenticated-workspace-pages.tsx`, `authorized-connections.tsx`, `authenticated-portfolio.tsx`, `creator-discovery.tsx`, `creator-profile.tsx`, `instagram-commercial.tsx`, `instagram-workspace.tsx`, `use-social-refresh.ts`, `workspace-guide.tsx` |
| Regression suite | `tests/f05-directory.test.mjs` |

## GitHub commands for later approval

These PowerShell commands stage only the application changes and regression tests. Keep this internal report, database snapshot, gallery and account screenshots local. Check that the target remains `internal-preview` and review the staged diff before authorizing the commit and push.

```powershell
Set-Location -LiteralPath 'C:\ccb-india-main\project'
if ((git branch --show-current) -ne 'internal-preview') { throw 'Expected internal-preview' }
git status --short --branch
git add -- app/layout.tsx app/studio.css app/workspace.css app/refinement.css app/commercial/actions.ts app/social/actions.ts app/social/creators/route.ts lib/foundation/creator-directory.ts components/ccb/authenticated-workspace-pages.tsx components/ccb/authorized-connections.tsx components/ccb/authenticated-portfolio.tsx components/ccb/creator-discovery.tsx components/ccb/creator-profile.tsx components/ccb/instagram-commercial.tsx components/ccb/instagram-workspace.tsx components/ccb/use-social-refresh.ts components/ccb/workspace-guide.tsx tests/f05-directory.test.mjs
git diff --cached --check
git diff --cached --stat
git diff --cached
git commit -m "Refine CCB workspaces and gate creator discovery on verified Instagram eligibility"
git push origin HEAD:refs/heads/internal-preview
```

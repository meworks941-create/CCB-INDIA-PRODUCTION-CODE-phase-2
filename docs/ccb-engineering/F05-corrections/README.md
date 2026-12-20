# CCB India · F05 corrections

20 December 2026 · `internal-preview` · local working tree

[Before and after screenshots](gallery.html) · [Commercial disclosure handoff](../F05-integrated/DISCLOSURE.md) · [Migration 67 definitions](../F05-integrated/FUNCTIONS.md) · [Existing related functions](../F05-review/FUNCTIONS.md) · [Publication commands for future approval](../F05-integrated/PUSH.md)

## Workspace access

**Confirmed reproduction.** In the original production build, signing in as a Brand in another tab replaced the browser's Supabase session. The first tab kept the Creator page. Refreshing it sent the current Brand credentials with the old Creator selection. The workspace lookup correctly found no matching Creator membership for that subject and the page displayed the reported error. In the corrected build the earlier tab recognized the session change, hid the previous account's content, and offered a way to continue or sign in again. Reloading opened the current account without the former workspace parameters.

**Limit of the diagnosis.** Creator 02 did not reproduce a standalone 30-second logout on the original build. The original Overview remained open at 36 and 65 seconds. Its background reads occurred at about 28 and 53 seconds. No supplied log established which session or database response produced the user's original incident. The exact timing of that incident is unresolved. The 30-second F05 timer in this checkout is an in-flight request timeout on the directory and preview. It is not an Overview membership lease. The workspace error was produced only by the server-rendered denied branch. Neither the directory timeout nor a successful notification poll can establish membership loss.

**Corrections.** The initial login URL selected a role alone. The workspace now pins the verified participant as well. Lookup reuses the authorized membership from the current repeatable-read snapshot and retains independent direct lookup when the 50-choice list is full. The reader treats a missing access summary after a confirmed eligible selection as incomplete. Explicit ineligibility and foreign workspace selections continue to fail closed.

Session verification retries a transport failure once, distinguishes a temporary outage from absent or rejected credentials and never trusts an unverified cookie. The proxy still owns Supabase cookie refresh and writes the refreshed cookies into the forwarded request and browser response. The HTTP-only cookie settings, claims checks, internal runtime policy and database authorization remain in place. No session token is returned to client code.

The periodic inbox read now uses a private, no-store endpoint separate from Next page actions. A stable subject-and-participant digest detects a replacement account independently of access-token rotation. It is a comparison value only. Every read verifies the subject, membership and notification entitlement. A superseded, hidden or unmounted request cannot apply its response. A transient failure clears the notification result and allows a later authorized retry. A current denial, account replacement or expired session hides the old workspace. Notification mutations still use the original server actions.

## View as Brand

The old preview rendered only identity and a count of saved selections. Its private analytics tab was an independent owner dashboard. The updated screen reads the saved metric IDs on the server and passes only the selected, supported owner evidence to the preview. It uses a compact professional card and View Full Profile, one owner-only disclosure line, a Manage sharing link, and inline interactive charts. There is no duplicate preference panel or separate private tab.

| Saved selections | What the owner sees |
|---|---|
| Both off | The professional profile without an analytics panel |
| Performance only | Available reach, views, likes, comments, shares and saves. Select a metric or a supported 7, 14 or 30-day window. Daily charts use measured points. Period comparisons use compatible windows. |
| Audience only | Selected age groups, cities and countries. Percentages use the reported follower categories. Full profile exposes all available rows. |
| Both on | Both sections together. Missing values stay absent and partial grants remain partial. |

The implementation uses the existing preparation, engagement, period, distribution and daily-series engines. A missing day is a gap. A measured zero remains zero. Account reach is never summed across days, post lifetime values are never substituted for account period totals, and no missing comparison is inferred. The other eight saved permissions remain intact. Neither the release flag nor any SQL definition changed.

**Live account evidence.** The original Creator 02 screenshot showed both switches on. The later authorized server read returned 0 of 6 performance selections and 3 of 3 audience selections. The actual Sharing controls independently showed Off and On. The corrected preview showed age groups, top cities and countries with no performance fields. I did not change either switch. Creator 01 showed both off. Performance-only and both-on behavior was verified in controlled scenarios, not by editing live records. The gallery labels the difference between capture times.

## Verification

- The original 1,013 tests passed. The final suite passed 1,028 of 1,028 with zero failures, skips or cancellations. Tests cover session and transport errors, changed account, missing access summary, explicit denial, owner role and feature checks, the four consent combinations, partial grants, data gaps, zero denominators and separation of commercial responses.
- An offline Chrome test exercised the actual React components with isolated data for all four combinations, opened full profiles, selected a daily point, switched metrics and checked page widths at 1440, 820 and 375 pixels. These test images are excluded from the live gallery.
- A browser fault test simulated a temporary 503, a superseded delayed 403 and a current 403. The first two preserved the workspace. The current denial hid it.
- The first completed production run kept Creator, Brand and Agency open for 310 seconds each, then switched to a real second browser tab and returned, navigated through three pages per role and reloaded. Interrupted network requests recovered. A previous automation run stopped when Chrome stopped responding and was discarded.
- Windows Next.js production build and a separate clean Linux frozen offline installation, production build, Vercel environment validation and TypeScript check passed. The Linux build used Node 24.24.0 and pnpm 12.3.4 with no local credentials. WSL emitted a pre-existing configuration warning. Git reported line-ending normalization warnings.
- These tests used the authorized internal project on local production servers. No hosted Vercel Preview was deployed. A five-minute observation does not establish a full live token-expiry cycle. A real hosted refresh boundary and the specific original browser incident remain outside the verified evidence.

- The final commercial check opened two real profiles in each of Brand and Agency. Their list and direct responses contained no private preview or Instagram metrics. Each role received HTTP 403 for both a self-preview request and a request aimed at Creator 02.
- An isolated proxy test confirmed that rotated HTTP-only cookies reach the forwarded request and the browser response. A separate regression test confirmed an exact authorized participant beyond the first 50 choices.

## Corrected files

| Area | Files |
|---|---|
| Session and participant resolution | `lib/foundation/auth.server.ts`, `lib/foundation/reader.ts`, `lib/foundation/workspace.server.ts`, `components/ccb/verified-workspace.tsx`, `components/ccb/identity-workspace.tsx` |
| Background authorization | `app/social/inbox/route.ts`, `app/notifications/actions.ts`, `components/ccb/canonical-notifications.tsx` |
| Consent and interface | `app/commercial/actions.ts`, `lib/instagram/sharing-preview.ts`, `components/ccb/creator-discovery.tsx`, `components/ccb/creator-profile.tsx`, `components/ccb/consent-preview.tsx`, `app/refinement.css` |
| Regression checks | `tests/f05-directory.test.mjs`, `tests/f05-consent-preview.test.mjs`, `tests/f05-session.test.mjs`, `tests/workspace-resolution.test.mjs` |

Keep the review package private. No changes were made to database architecture, credentials, commercial disclosure, advertising or publishing. No commit, push, deployment or P17 work was performed.

## Final idle measurements

The repeat run included the pinned participant URL. A fresh Chrome profile was used for each role. All workspace samples remained accessible. Each role completed the idle interval, a real tab switch, navigation and a browser reload.

|Role|Time before switching tabs|Successful inbox reads|No HTTP status reported|
|---|---|---|---|
|Creator|310 s|18|1|
|Brand|310 s|19|2|
|Agency|310 s|21|0|

The Chrome resource timing count includes interrupted reads with status zero. Such reads do not establish a membership decision. Subsequent reads succeeded. The [gallery](gallery.html) includes 68 genuine application captures across 13 comparisons and additional views. Extract the full ZIP before opening the gallery.

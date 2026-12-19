# CCB India branding and Instagram reconnection

**Local code and visual checks passed. Hosted reconnection and Meta review are pending.**

## What changed

- The sign-in pages use the official navy and gold artwork, the requested Non-Profit line and Creator, Brand and Agency navigation. Registration and account recovery remain available. Signed-out entry leads to sign-in. The app has no separate public marketing page.
- The full local wordmark keeps the original design and proportions. The compact emblem comes from the same image. Navigation, loading, account entry, verification, Instagram and browser icons share the branding. The role key and existing agent URLs are unchanged.
- Disconnected Creator Overview has one Connect Instagram action. A connected workspace opens Insights. The prior UI only enabled configuration for internal mode while requiring the opposite mode to show the interactive login. Begin and callback also rejected internal use. Connection choice is now explicit and separate from release eligibility.
- A Vercel function cannot operate the existing persistent vault and background timer reliably. A protected Preview can now delegate binding and retirement over signed HTTPS to the persistent application. The worker verifies the request time, signature and operation. Account assignment or provider exchange happens there. Database checks still bind a one-time attempt to the owner and protect connection generations. The worker endpoint rejects Vercel execution. Authorization cancellation returns to the workspace and allows retry. A cleanup warning requires operator follow-up if revocation succeeds but vault removal fails.
- Commercial Instagram disclosure remains off. Brand profile restrictions are labeled Private. My Performance covers reach, views, likes, comments, shares and saves. My Audience covers age groups, cities and countries. Other preferences retains the remaining eight choices individually. A mixed group opens its detail dialog and cannot expand silently. A new server revision discards stale edits to prevent overriding revocation. Gender has no independent grant. Followers and completed collaborations cannot be made public by default. No grants or defaults changed.

## Evidence and limits

| Check | Result |
| --- | --- |
| Automated regression | 986 passed, including the 984-test baseline and two new sharing tests. No failures or skips |
| TypeScript and Linux production build | Passed. Frozen offline install and 19 static pages generated |
| Production-mode local smoke | Login, registration, Brand, Agency, recovery and five branding assets returned 200. Worker returned 404 in Vercel mode as intended |
| Chromium | 52 current local checks across entry, connection, consent, themes and overflow. Six new owner screenshots. The earlier gallery has 21 historical images |
| Read-only provider calls | Both configured Unified accounts passed assignment and profile checks. Follower counts, reach and total interactions were available. The private Insights component preview used actual aggregates from one account |
| Reconnection | Controlled tests covered host and cookie rejection, cancellation, callback reuse, request signing, assigned identity matching, binding and retirement dispatch. A local production worker rejected unsigned or invalid, expired, wrong-app and unassigned requests. No live disconnect, Instagram identity change, consent mutation or hosted resynchronization was performed |
| Existing Vercel deployment | Public login and Agency entry returned 200. Project metadata access returned 403. Current hosted values and logs could not be confirmed. No new code was deployed |

The production build ran on Linux with Preview settings and verified normal sign-in, workspace membership, reload, denial of the wrong role and sign-out for an existing Creator, Brand and Agency. These requests used the authorized internal project. The restricted worker login, vault runtime and two assigned Creator mappings passed separate read-only checks. Login outages now receive the temporary-service message. Remote authorization errors distinguish missing assignment, authorization, permission and throttling. A disconnect cleanup warning stays on screen.

The latest six captures are in the ignored verification folder, prefixed 12 through 14. The earlier private local gallery is in `.tmp/CCB-India-branding-review/index.html`. Its ZIP includes the gallery and all captures. These files are excluded from Git. Workspace screenshots use an isolated component harness and do not establish authenticated end-to-end behavior. The visual harness had no Supabase session. The separate authenticated HTTP checks used actual Supabase sessions.

## Before recording a review

Follow [deployment instructions](../../../DEPLOYMENT.md#instagram-on-protected-preview). The local redirect setting points to a Supabase host rather than the app callback. It was neither followed nor changed. Assigned accounts use the existing Unified route. Interactive Instagram Login needs its own matching application credentials and exact stable HTTPS callback. Use an eligible internal reviewer and a protected Preview. Do not disable Production guards.

The assigned integration uses Instagram basic and insights access on the Unified route. The interactive request contains only `instagram_business_basic` and `instagram_business_manage_insights`. No Facebook identity, posting, messaging or ads permission was added. Confirm availability and approval for the selected product in the app dashboard. See [Meta Business Login for Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login) and [Vercel function runtimes](https://vercel.com/docs/functions/runtimes). Live scope approval was not independently verified.

Use the existing external policy, terms, deletion and contact information. No separate legal page was requested after clarification. The optional HTTPS privacy link appears only when configured. Public document accessibility and reviewer access remain unverified.

For the final recording, sign in on the stable host, cancel once, retry, authorize a professional account, observe real synchronization and reload Insights. Check private defaults and the restricted Brand response. Test disconnect, same-account reconnect, a different eligible account in interactive mode, sign-out and return, and denied cross-owner access with specifically authorized test data. Show only real behavior. Do not present the internal slot flow as interactive OAuth or the private preview as a live session.

# E01 verification

The workspace suite passed **544/544**, including all 493 baseline tests and 51 E01 tests. The separate website suite passed **189/189** after the E01-only changes were removed. Workspace TypeScript passed. The website and production Admin checkout was clean in a scoped Git comparison.

## Scenario-to-evidence mapping

| Required scenarios | Executed evidence |
| --- | --- |
| Candidate, Gmail, Yahoo, Outlook, disposable and its subdomain, malformed and empty addresses, case/whitespace, IDN ASCII/Unicode, mixed compatibility forms, deceptive suffixes, unknown host, exact positive domain, dots/plus aliases | Parameterized email cases in trust-access.test.mjs and verification-state test in trust-verification.test.mjs |
| Unverified email, verified email without eligibility, candidate without proof, active individual approval, different address/subject/tenant, revoked grant, suspended identity, missing and inactive membership, same-domain nonmember, Creator and established Brand | Identity/eligibility test, post-submission verified ownership test, current verification state test, both workspace browser runs |
| Member of intended organization, member of another organization, another member of same organization, foreign campaigns with matching display context, private-source denial before access | Identity and organization tests plus readOrganizationWorkspace test |
| Submit, required fields, invalid contact, unsafe URL, bad taxonomy, no consent, duplicate, exact retry, conflicting replay, rejected/withdrawn/revoked resubmission | Form-validation cases, submission/retry, information/revocation and rejection/withdrawal tests; repeated submit click in Chromium leaves one pending request |
| Caller views own request, cannot view another, cannot access raw notes, ordinary user denied direct Admin read/mutation | Applicant/admin projection and transition tests; unauthorized queue entry, two signed-in applicants and private-note suppression in browser |
| Authorized queue, search, status filter, pagination, counts, narrow result and separate detail retrieval | Private lazy pages and search tests; Chromium search, status filter, no-match view and selected detail in the demo Admin workspace |
| Begin review, request information, applicant response, approve, reject, revoke, missing decision reason, wrong revision, invalid transition, duplicate approval, retained decision history | Revision/transition and information/response tests; applicant/reviewer UI workflows at both widths |
| Exact grant scope, email changes after submission, approval after verification arrives, old approval replay after revocation, failed writes and receipt conflict | trust-verification, transition/replay, quota failure, invalid receipt and corrupted grant restoration cases |
| Successful transition events once, no success effects on failure, stable revision keys, minimal recipient/tenant context and withheld private text | History/event and failed transition tests. Each lifecycle event is asserted explicitly; domain evidence only |
| Reload, current permission and revocation, ordinary actor isolation, wrong reviewer password and reviewer sign-out | Two Chromium runs in the Creator?Brand application check that a signed-out reviewer cannot reach the queue and a pending form disappears on sign-out. The applicant stays signed in and the grant is unchanged until a successful revocation. |
| Website, Creator and Brand dashboards, demo Admin entry and old local URL | 189 website tests, two Chromium workspace and demo Admin runs, confirmed redirect to /demo-admin |
| 100/1,000/10,000 scaling and representative projection costs | [Benchmark script results](BENCHMARKS.md) |

## Browser observations

- **124 desktop-first checks** and **124 mobile-first checks** passed in independent Chromium profiles. The 1440 px and 375 px runs opened demo Admin from the Creator workspace, denied an incorrect reviewer password, confirmed the existing Brand dashboard and its reload, then verified request submission, queue filtering, additional information, approval and workspace entry.
- Both runs checked duplicate clicks, reload persistence, private note suppression, separate applicant histories, and reviewer sign-out with a pending form. The second applicant was rejected and the first applicant was subsequently revoked. The applicant session remained available when the reviewer signed out.
- The existing local `/zadmin/trust-access` URL redirected to `/demo-admin`. Each final run checked for browser errors, unexpected outgoing requests and horizontal overflow.

[Desktop Admin queue](demo-admin-desktop.png) ? [Mobile Admin queue](demo-admin-mobile.png) ? [Desktop review confirmation](review-desktop.png) ? [Mobile review confirmation](review-mobile.png) ? [Desktop workspace](workspace-desktop.png) ? [Mobile workspace](workspace-mobile.png) ? [Desktop revocation](revoked-desktop.png) ? [Mobile revocation](revoked-mobile.png)

## Reproduction

From the Creator?Brand project, run `node --test tests/trust*.test.mjs`, `node --test tests/*.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit --incremental false` and `node scripts/benchmark-trust-access.mjs`. The website regression command is `node --test tests/*.test.ts` from the website checkout.

Start the Creator?Brand Next development server on loopback port 3131. Set CCB_BRAND_DASHBOARD_URL to that origin and run `node scripts/verify-trust-access-browser.mjs`. Repeat with CCB_E01_MOBILE=1. Allow Next to compile the workspace, Brand access and demo Admin routes before running the Chromium harness.

Google Fonts could not download Geist or Geist Mono in the workspace development server, which rendered fallback fonts. A successful production build, live provider verification, production RLS and independent system acceptance are unverified.


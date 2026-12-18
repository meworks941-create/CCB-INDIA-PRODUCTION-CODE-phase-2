# P02 identity and professional profiles

[Authenticated workspace correction and browser evidence](WORKSPACE-CORRECTION.md)

Completed the internal identity increment against Supabase project `xwywyiinrwjelzcwwgyb`. All ten reserved users authenticated through the optimized application. Each has one independent participant, an owner binding, a professional profile, a notification scope, and a pair of 30-day internal grants. The binding rerun preserved the original expiration. Internal grants expire on 11 January 2027. No ordinary test user has an Admin principal. Commercial eligibility, external delivery, publishing and advertising remain subject to the existing release switches.

## Account inventory

| Email | Participant | Verified workspace |
| --- | --- | --- |
| creator01@example.com | Creator | CCB Creator 01 |
| creator02@example.com | Creator | CCB Creator 02 |
| creator03@example.com | Creator | CCB Creator 03 |
| creator04@example.com | Creator | CCB Creator 04 |
| brand01@example.com | Brand | CCB Brand 01 |
| brand02@example.com | Brand | CCB Brand 02 |
| brand03@example.com | Brand | CCB Brand 03 |
| agent01@example.com | Agent | CCB Agent 01 |
| agent02@example.com | Agent | CCB Agent 02 |
| agent03@example.com | Agent | CCB Agent 03 |

All ten were eligible at verification. The [database inventory](security.json) records canonical IDs, expiry and measurements. The [browser inventory](browser.json) records independently observed workspace names and participant types.

## Provisioning and recovery

The password manifest is outside the repository in the owner's Windows profile under `CCB-Internal-P02/ccb-demo-credentials.json`. The final check removed one extra directory allow entry and verified that the directory and manifest allowed only the current owner. The manifest contains private credentials. Open it locally and enter the relevant account through email/password sign-in.

Run integration scripts from the project root using Node with `--env-file=.env.local`. The explicit Auth provisioning command is `scripts/p01-provision-accounts.mjs --apply`. It verifies the pinned API, pooler target, internal deployment flags and ACL, takes a local exclusive lock, and checks the ten reserved emails against the manifest. On retry it validates existing identities using Auth Admin and the admin-controlled operation marker. For an uncertain creation it reconciles the provider record and confirms the private credential. It never resets a password to resolve a mismatch. If a process dies holding the lock, confirm the prior process has ended before clearing only its stale lock file. Preserve the private manifest and inspect mismatches before retry.

Run `scripts/p02-bind.mjs` after Auth provisioning. It validates the confirmed subjects and operation markers, checks the original package SQL digests and runs binding with the supplied verification in the same transaction. The verification uses a savepoint and rolls back relationship, message and decision fixtures before commit. Both provisioning and binding were rerun successfully. Future retries after relationship data exists must honor the supplied script's precondition and use scoped verification without clearing existing data.

For an authorized rotation, resolve the reserved subject using its immutable manifest ID and operation marker. Use the trusted Supabase Auth Admin password-update operation, invalidate existing sessions, and replace the matching password in the owner-only manifest. Resolve uncertain updates against the same subject before retrying. For revocation, revoke the specific internal grants, revoke or suspend the corresponding participant access according to the intended scope, and disable the Auth user or invalidate sessions for account-wide termination. Preserve audit history. Revoke both Auth and canonical account access when immediate account-wide denial is required. Renewing an expired grant is a separate explicit decision.

## Registration and authorization

Registration uses invitation-only activation of the provisioned accounts. The selected role is a routing intent. Server-verified Auth identity, current membership and live eligibility decide entry. Public self-service account binding and automatic Agent eligibility await approved policies. Auto-confirmation on reserved example.com identities establishes access to the internal fixture only. It supplies no corporate or mailbox evidence. Recovery email delivery was outside this verification.

| Operation | Authorization |
| --- | --- |
| Read/edit own profile | Current verified identity, active eligible workspace and current membership. Writes also require ownership, actor lock and exact revision. |
| Professional directory | Existing bounded discovery RPC enforces eligibility, allowed participant pairs, moderation, discoverability and blocks. Returns professional fields only. |
| Request Brand access | Active applicant and Brand membership, validated E01 form and consent. Requests retain immutable decision history. |
| Review Brand access | Current scoped `access.review` grant, independent reviewer, current request revision and valid transition. Private notes are excluded from applicant projections. |
| Grant individual exception | Exact applicant, organization, verified email evidence and current email. Approval, rejection and revocation are transactional. |
| Domain-based Brand eligibility | Exact current organization-specific proof, active membership and confirmed matching non-consumer domain. Expired or revoked evidence cannot satisfy the predicate. |
| Agent access | Independent Agent organization and exact internal grant. Brand affiliation and third-party analytics rights are never inferred. |

Creator, Brand and Agent use the shared account entry and navigation components. The live identity workspace exposes the P02 profile and authorized professional directory. The commercial dashboard concept and later-module fixture data are separate from the live identity workspace. Other domain tools continue to use their existing implementations until their scheduled integrations. P03 can use the verified participant and organization boundaries from this increment.

## Database changes and write contract

The original installer and its ten migrations were preserved. Three forward SQL increments reside in `database/increments/`.

- `20261212001100_p02_professional_profile.sql` adds optional category and professional HTTPS link columns and an owner-checked profile-edit command. The server validates length, link scheme and revision before invoking it. The dedicated `ccb_p02_profile` login has command execution rights and no direct table write grants.
- `20261212001200_p02_access_review.sql` adds the applicant/reviewer list, request and decision commands on the existing E01 tables. The request writer serializes by actor and participant. Review locks the authorization grant and the case.
- `20261212001300_p02_domain_evidence.sql` adds live organization-domain evidence to the installed eligibility predicate and removes direct legacy profile-update execution from authenticated users and the workspace-reader capability.

The application uses the private `CCB_PROFILE_DATABASE_URL` for transactional writes. The P01 reader stays separate. Each operation uses parameterized SQL and transaction-local verified identity. Profile edits cannot alter type, membership, billing ownership, grants or disclosure. HTTPS profile references are optional. This increment stores no media. No Instagram credential is required to authenticate or edit a profile.

## Verification and performance

- Full workspace suite **791 passed** including all 786 baseline tests. TypeScript, optimized build and route generation passed.
- **64 Chromium checks** covered actual sign-in for all ten users, wrong passwords for the three participant kinds, gated registration, forged workspace, reviewer denial, directory entry, mobile navigation, profile editing, refresh and repeat sign-in. The final build also passed **eight checks** across two server processes. The second process read the Agent 03 edit and restored its original value.
- [Role-specific desktop and mobile screenshots](verification/) include six identity-checked captures. [Brand desktop](verification/1440-brand-overview.png) · [Agent desktop](verification/1440-agent-overview.png) · [Creator mobile](verification/375-creator-overview.png)
- The original `03_VERIFY_TEN_DEMO_ACCOUNTS.sql` passed under savepoint isolation. Cross-owner profile changes were denied across Creator, Brand and Agent fixtures. Disallowed direct calls, raw private-profile reads, forged claims, unbound Auth, revoked membership, expired eligibility and absence of paid coverage were verified. The final scan covered 480 optimized build artifacts plus P02 evidence. [Security checks](security.json) · [Policy checks](policy-check.json) · [Final projection and scan checks](final-check.json)
- Two independent writer connections submitted the same revision concurrently. Exactly one committed and the other received a stale revision error. The successful test advanced Creator 04's revision by one with identical editable values. Browser tests restored the three representative profiles' original locations.
- A disposable synthetic Auth identity exercised email confirmation, scoped domain evidence, individual approval and revocation under rollback-only reviewer permissions. Cleanup removed the identity. No external email or verification provider was involved. The commercial-history check found zero subscriptions, campaigns, collaborations and journal entries.
- No additional ordinary demo users were provisioned. The optional Instagram slots remain independent and require authorized provider evidence. Live Meta and external domain verification were outside this increment. The Docker engine was unavailable, so the inherited disposable-local finance/worker and three-user suites remain outstanding.

Warm database measurements include network round trips to the internal session pooler. Each row used ten observations. Browser timings include Auth, SSR, navigation and the hosted database, with a mixture of initial and reused connections.

| Operation | Samples | Median ms | p95 ms |
| --- | ---: | ---: | ---: |
| Workspace resolution | 10 | 213 | 310 |
| Profile read | 10 | 71 | 117 |
| Membership | 10 | 67 | 101 |
| Eligibility | 10 | 63 | 100 |
| Profile update within transaction | 10 | 84 | 100 |
| Browser sign-in through rendered workspace | 13 | 981 | 2157 |
| Browser submit through saved confirmation | 3 | 1417 | 1962 |

P01's bound workspace read measured 281/293 ms median/p95 and membership measured 61/70 ms. P02's samples used real bound accounts on the same internal project. The small samples describe these runs and do not establish production capacity.

## Changed-file inventory

- App: `app/page.tsx`, `app/globals.css`, `app/register/page.tsx`, `app/profile/actions.ts`, `app/brand-verification/actions.ts`, `app/brand-verification/page.tsx`.
- Components: `components/ccb/participant-login.tsx`, `verified-workspace.tsx`, `identity-workspace.tsx`, `sidebar.tsx` in the same folder.
- Foundation: `lib/foundation/config.ts`, `postgres.ts`, `auth.server.ts`, `workspace.server.ts`, `profile-input.ts`, `profile.server.ts` in the same folder.
- Operational configuration: private `.env.local`, sanitized `.env.example`, and the three versioned SQL increments above.
- Scripts: `p01-provision-accounts.mjs`, `p02-reconcile.mjs`, `p02-bind.mjs`, `p02-provision-profile.mjs`, `p02-apply-review.mjs`, `p02-browser.mjs`, `p02-restart.mjs`, `p02-audit.mjs`, `p02-policy-check.mjs`, `p02-concurrent-profile.mjs`, `p02-final-check.mjs`.
- Tests: `tests/p02-profile.test.mjs`, `tests/p02-provisioning.test.mjs`. Documentation: this directory, [production integration roadmap](../PRODUCTION-INTEGRATION-ROADMAP.md) and master progress log.

Inventory reflects the implementation and verification artifacts observed in the workspace. P03 implementation has not started.

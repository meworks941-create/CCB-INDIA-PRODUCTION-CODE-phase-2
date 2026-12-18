# P12 · Entitlements and ownership

Internal integration, 13 December 2026. See the [combined verification](../P12-P14-VERIFICATION.md).

The existing E07 catalog and engine remain the only allocation policy. `lib/finance/access.ts` converts the current database projection into an E07 scope. Policy registration records the reviewed catalog, allocation and release digests. The internal environment uses the development allocations. Final pricing, Free/Pro choices, quotas, trial periods and grace remain undecided. Changes require code review and a corresponding policy version. No per-user feature catalog or Admin toggle was added.

| Evidence and subject | Decision |
| --- | --- |
| Creator account or active organization membership | Verify the Auth subject and eligible workspace. The participant owns coverage. An organization member does not inherit owner billing permissions. |
| Creator owner, Brand owner, Agent owner | Separate creator-free / creator-pro, brand-free / brand-pro and agent-free / agent-pro identifiers. The owner alone receives financial detail and management commands. |
| Explicit Free head with matching policy | Use the matching workspace Free allocation. Ten heads registered, no paid rows seeded. |
| Pending, failed or mandate alone | No new paid access. An unresolved commitment blocks replacement. |
| Funded, verified matching purchase | The exact cycle containing database statement time grants Pro. Include its start and exclude its end. Ignore missing cycles and effective coverage adjustments. |
| Confirmed cancellation | Retain only eligible purchased periods. An expired period gives no Pro. |
| Suspended or revoked | No Pro. Existing E07 Free rules remain subject to identity and restrictions. |
| Unknown, missing or invalid | Fail closed for commercial features. Independently check essential features and resource ownership. |
| Internal access | Existing scoped grant required for internal commercial features in addition to policy. Never extend expiry, confer payment status or bypass release, consent or role restrictions. Production environment markers reject this internal adapter. |
| Essential functions | Account, security, consent revocation, safety, messaging, contractual fulfillment, authorized history, billing, refund and dispute rights remain independently gated. |

The workspace resolver, Instagram reads and report exports, discovery, campaign commands, application selection, plans, shortlists, portfolio editing and financial actions recheck trusted access. The shared finance view uses the same E07 engine for feature comparisons. Brand-only metrics still require consent. Agent discovery does not acquire Brand metrics. The session-derived owner check, transaction-local claims and SQL object checks remain required even when a page is visible.

Verification includes all six plan identities, missing state, simulated grant absence, wrong participant, restricted Free versus Pro, exact expiry, plan downgrade, peer and Admin denial, ownership and deployment gating. Controlled variants do not alter the ten access grants. This is an internal release policy. Complete historical operation-by-operation parity and multi-host cache expiry validation remain separate acceptance work.


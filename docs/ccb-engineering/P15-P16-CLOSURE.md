# P15–P16 closure register for the next checkpoint

13 December 2026 · Handoff only. P17 has not started. Use [the permanent route inventory](P02-identity-provisioning/workspace-coverage.csv) with [P05–08](P05-P08-VERIFICATION.md), [P12–14](P12-P14-VERIFICATION.md) and [current results](P15-P16-VERIFICATION.md). Keep incomplete controls gated until their acceptance evidence exists.

## Current F01 reconciliation

14 December 2026 · [F01 internal acceptance](F01-feature-completion/ACCEPTANCE.md) and [72 decisions](F01-feature-completion/register.csv). [Handoff](F01-feature-completion/HANDOFF.md) separates visual work, independent verification, environment and policy.

## Implementation and verification

| IDs | Current state and owner-facing gap | Code and acceptance work |
| --- | --- | --- |
| All retained C01–C18, B01–B11, E01–E12 rows | Internal controls reconciled against the permanent matrix. C10 and release restrictions preserved. | See the register for evidence per row. Presentation review goes to F02 and independent security, concurrency and load tests to P17. |
| C13 / FUN-049, FUN-050, B10 / FUN-026, B11 / FUN-038 | Pending delivery instructions and deadlines require counterparty approval. | 05100, f01-scope and f01-race verify integrity, stale denial and contention. Price, rights, approval rules and quantity changes remain gated. |
| C13, E04, E05 | Consented manual note snapshot, audited reviewer inspection and dismissal verified in the demo workspace. | f01-exercise and f01-closeout. Audit retained with no sanction or verified reputation. No active reviewer. |
| C15 / CR32 / FUN-017 | Versioned metric, minimum and observation period maintained. | f01-history and private report controls. Real connected comparisons and current-disclosure print remain conditional. |
| C16 / CR34 / CR36 / FUN-019 / FUN-040, C08 | Scoped priority groups, country preferences, planning dispositions and reset actions. | Recheck full live preferences, expiry and reconnect with authorized provider data. |
| C18 / CR-NEW02 | Improvement anchors carry generation, window and finding identity. | f01.test covers identity changes and malformed anchors. Longer live sequences and corrections remain unverified. |
| B02–B09, E12 | Current permitted full cohort ranked before 20-row projection, rechecked pins, full planning scope. | 05500, f01-closure.test, f01-population, f01-final and f01-links. Commercial Instagram remains withheld. |
| FUN-011, 012, 014, 015, 020 | Price recommendation removed. Private forms and completed-work passport retained. | f01-private verified edit, copy, reload, archive and restore. f01-contracts verified party scope. |
| FUN-030, 031, 035, 036, 037, FUN-046 / SH-COPILOT | Across-page agreement totals, active-date conflicts, overdue priority, historical amounts and campaign contribution counts implemented. | Operational downloads verified. No authorized conversion source. Copilot remains local task guidance. |
| E04, E11 | Provisional timeout implemented and repeat execution verified. Current reminder replacement, cancellation and stale generation tested. | database/increments/20261213004500_p15_notifications.sql and scripts/p15-check.mjs. Stress simultaneous opposite review and timeout, cancellation at issuance, and retention concurrent with ingestion on disposable data. Require one final publication per review and no stale visible reminder. |
| E03, E11 | Conversation-specific notification links, explicit receipt sharing and persisted reader mute. | Rollback delivery and wrong-recipient denial verified. Long reconnect and unattended dispatch remain environment checks. |
| E11, E01, E05, E08–10 | Authorized navigation, case inspection, reader mute, receipt controls and older owner financial details. | f01-pages verified tied-time subscription and refund projection. External merchant outcomes and restricted export need provider access or separate approval. |

## Dependencies, deployment and decisions

| IDs | Dependency | Required evidence |
| --- | --- | --- |
| P09–P11, C01–09, C11, C14–18, B02–05 | Authorized live Instagram accounts and supported insights | lib/instagram/worker.ts, provider.ts and app/instagram/actions.ts. Test mapped ownership, incremental cursor, limits, disconnect and real consent-gated results. Optional slots remain optional. No production OAuth certification was attempted. |
| E04, E11 | Owner policy for public timeout and retention | Approve release horizon, expiry and independent holds by data class. Exercise dry run, recovery, replay dedupe and generation races before enabling any deletion. The 14-day and 60-day values are provisional. |
| E11 | Hosted process supervisor, shared secrets, multi-host failover | Follow [runbook](P15-notifications-workers/RUNBOOK.md). Kill and restart actual instances on independent hosts. Verify lease fencing, network partitions, backlog, session limits and no repeated effects. |
| E07–10, E12 | Commercial approval and Cashfree merchant prerequisites | lib/finance/controlled.ts, app/finance/actions.ts, components/trust-access/financial-queue.tsx. Approve prices, taxes, plans, commission, settlement rules, Agent responsibilities and merchant boundaries. Certify permitted provider transitions before any live operation. |
| E10 | Privileged financial export and execution verification | app/demo-admin/finance/page.tsx and app/finance/actions.ts. Separate approved roles and controlled merchant evidence required. Exercise maker/checker conflicts, audit, sanitized export, stale permissions and uncertain outcomes. No execution permission was granted here. |
| P01–16 | Docker-dependent disposable SQL and production-scale performance | Use an isolated disposable PostgreSQL environment for the DA suites. Never redirect them to internal hosted data. Scale membership, scope cardinality, backlog, queue contention, analytics and connection pools. Record repeated cold and warm percentiles. |
| C11 direct publishing, FUN-033, FUN-034, C10 | Deliberate scope boundaries | Preserve lib/release-scope.ts and existing tests. No advertising, direct publishing, or skipped anomaly module activation. |

No change to the production site, separate Admin app, old database or external delivery configuration is authorized by this register.


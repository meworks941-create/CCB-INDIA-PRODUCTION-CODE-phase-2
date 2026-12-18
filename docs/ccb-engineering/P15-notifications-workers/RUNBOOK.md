# P15 internal worker runbook

Use the project directory, Node 24 and the installed internal deployment. Confirm the project reference xwywyiinrwjelzcwwgyb and verified TLS. Keep .env.local and .ccb-private outside version control, client bundles, logs and screenshots. Supply only the internal runtime configuration, TLS trust and protected events-runtime.json needed by the worker. A hosted service must mount its own restricted secrets. Do not deploy an owner connection or a provisioning key with the worker. The worker role has a three-connection limit. Never use install flags for a normal start.

## Start and schedule

- Run a bounded cycle with `node --env-file=.env.local scripts/p15-worker.mjs`.
- Run continuously with `node --env-file=.env.local scripts/p15-worker.mjs --watch`. A supervisor should start one instance at boot, restart on failure and prevent unbounded overlap. The worker idles for 1.2 seconds, drains busy queues with a 100 ms pause and backs off on connection loss up to 30 seconds. A scheduled single cycle is also possible. A minute-level schedule cannot meet a five-second objective.
- Append `--instagram` only for authorized connected accounts with the P09 role and token vault available. No credentials are enrolled by this command. One provider page at a time uses the existing cursor, revision, cache, retry and credential rotation paths. An idle check occurs at most once per minute in watch mode. Provider requests occur outside database transactions. No media assets are retained. Avoid parallel deployments with independent token vaults.
- SIGINT or SIGTERM requests a graceful stop. Allow current calls to finish. Normal cycles dispatch up to 32 records and run at most four batches of eight. SQL statement timeout is five seconds for the restricted client. Each cycle reports counts only. Keep the process supervised outside the web server. No hosted schedule was installed.

## Failure and recovery

1. Inspect /demo-admin/operations using a separately authorized events.inspect identity. Check queue state, oldest due work, attempts, generation, lease, retry status, failures, retention preview and audit history. The UI shows the latest 50 jobs prioritizing outstanding work, plus 30 audit actions. Check the dispatcher separately if job counts are flat despite new source activity.
2. Restart the worker after process loss. Inline claim and effect roll back together on disconnect. Separate claims use 60-second leases. Dispatch recovers expired claims in bounded batches with a 30-second delay until attempts are exhausted. Long work must renew while live, inside the final 30 seconds and the bounded renewal window. A lost generation must discard its result. Do not reset receipt, attempt or source history.
3. Transient SQL failures back off. Invalid source failures need inspection. Respect provider Retry-After and reconnect revoked accounts through the approved flow. Never retry an uncertain monetary operation through this worker. Retain it for scoped reconciliation.
4. Replay requires both events.inspect and events.replay, exact ID, expected generation and failed status, a permitted notification payload version and a coded justification. Cancel only an obsolete reminder. Refresh after a conflict. Review the audit row before retrying. Never hand out operational permission to a participant. No temporary operator remains active.
5. During incidents pause the supervisor first. Preserve sources, outbox, attempts, consumer receipts, holds, finance and audit evidence. Compare pending, overdue and terminal counts before resuming. Use forward corrections and a rollback rehearsal on a pinned environment. Never rerun the schema installer.

Rehearsal scripts p15-check, p15-ingestion, p15-races and p15-timers use rollback and internal baseline assumptions. p15-audit.mjs --hosted reads the database. p15-pair.mjs is a one-time evidence capture that consumes real pending work. Do not rerun privileged browser provisioning without a new approved test window.


# F01 · Internal product completion

**14 December 2026** · [Internal acceptance through 05500](ACCEPTANCE.md) · [72 decisions](register.csv) · [Residual classes](HANDOFF.md). Nine increments installed internally. The 160 observations in acceptance-browser.csv and additional closure checks cover different workflows. The figures below refer to the earlier checkpoint.

## Previous checkpoint

13 December 2026 · Creator–Brand application · Internal project xwywyiinrwjelzcwwgyb

**Acceptance remains open.** This is an implementation and verification record. Every released workspace route has browser evidence. Full equivalence to every historical nested action has not been established. No F02 or P17 work started.

## Navigation and evidence

- [Feature register](register.csv) reconciles the original 72 IDs. Original service paths describe the historical inventory. The component, correction and persistence columns describe the current adapter or relevant boundary. Routes are representative and use the verified participant parameter at runtime. The 70 historically retained IDs include FUN-011, whose price recommendation has since been removed. Manual quotation tools remain. FUN-033/034 remain deferred. C10 remains skipped. Publishing, schedule-to-publish, Ads and Google login stay inactive.
- [Source index](source-index.csv) and [control index](control-index.csv) map engineering records and JSX control sites. The static inventory includes dormant UI and can miss generated controls. It is useful for locating code, not proof of operation or manual review of every line. The register began before corrections. The final dispositions are 18 bounded reviews, 51 partial or conditional, three disabled by scope. Conditional rows include dependencies on compatible inputs and certification.
- [Authenticated coverage](browser-coverage.csv) merges initial participant JSON with targeted rechecks. [Screenshots](verification/) cover 57 desktop/mobile pairs, including the [Creator opportunity filters](verification/creator-opportunities-375.png), [Brand report](verification/brand-campaign-reporting-1440.png), [Agent report](verification/agent-campaign-reporting-375.png) and [Agent discovery](verification/agent-discover-brands-1440.png). These are internal evidence. Keep them private.
- [Database audit](audit.json), [implementation inventory and hashes](files.csv), [provider controls](PRIVACY.md) and [remaining work](HANDOFF.md). The file inventory uses the observed work window and implementation paths, excluding generated build output and this evidence directory. It is not an authoritative Git diff.

## What changed

| Area | Behavior and reason |
| --- | --- |
| Shared shell | The inactive generic date control was removed. Date controls appear where the measurements support them. Reports opens the participant's report workflow. The Copilot entry now finds tasks locally without sending questions or inventing analytics. Account settings link to recovery, notifications, subscription and applicable sharing and verification screens. Verification submission belongs to Brand organizations. |
| Creator intelligence | Preserve the existing engines and 7, 14 and 30 day eligibility. The history reader sorts actual follower balances, suppresses conflicting timestamps, rejects future or invalid observations and compares consecutive levels. No interpolation or summation of snapshots. Progress against today's goal is labelled. Posting preferences, country selections, action groups and target retirement use server revision checks. |
| Planning and content | Goal edit, pause, resume, archive and evidence-based completion. Scheduling checks durations, dependencies and the permitted week. Experiment archive closes new assignments. Draft filtering, duplication, date planning, character counts and discard prompts remain separate from the approved deliverable record. Private Brand and Agent briefs do not publish or submit work. |
| Improvement and reports | C18 anchors carry generation, exact window and finding identity. Existing progressFor requires compatible periods and coverage. A missing anchor cannot manufacture a change. Market bookmarks remain private. Creator report settings preserve the minimum, metric and UTC observation window. Prior setting versions are accessible on demand. Existing private preview checks the current server projection again at print. |
| Professional tools | Private quotes, templates, expense records and external feedback have owner checks, edit revisions, archive, restore and copy. Rupee inputs convert to integer paise and reject fractional paise. Profit uses all active expenses and an explicitly unsaved income estimate. Passport filters completed accepted collaborations only. Publication activity shows version dates and current publication without recording visitors. |
| Shared commercial work | Creator selection and profile comparisons have reset and Escape handling. Agreement filters, due-date cautions, agreed package amounts and contract activity use authorized history. Campaign reporting counts mandatory deliverables across accepted, confirmed platform work for the selected campaign. Date bounds are inclusive contractual due dates. Undated work is included only without a range. Cancelled work is excluded. Publication and fulfillment have separate denominators. An owner can save an objective. An authorized reader can export an unchanged aggregate as text after a fresh entitlement and report check. No conversion or ROI estimate. |
| Contract changes | A single outstanding change per agreement targets the specific pending delivery unit, revision and previous date. Another authorized party can accept or decline. Only the proposer can withdraw. Acceptance locks and advances the unit and scheduled commitment. The original offer, agreement and monetary obligations stay intact. External manual feedback is private and does not award reputation. |
| Messaging | Search covers authorized loaded messages. Copy uses the user's clipboard gesture. Latest returns to the end. A persisted outgoing message is Sent. Seen requires an authorized opted-in peer position through the exact sequence. The client skips acknowledgements when hidden, searching or away from the end. Notification delivery does not infer human reading. No presence tracker, typing, attachment, group or invented delivered status. |
| Finance and notifications | Status, search, sorting, paging and IST calendar presets filter the latest statement history. All-period totals stay labelled separately. The inbox reset and bulk scope clarify behavior under a category filter. The inspection roles do not imply execution or export rights. No price, tier, commission, tax or payment policy changed. |

The mobile opportunity controls originally overflowed by 74 px. Wrapping the filter row fixed all three routes. Other independent corrections include the preference projection that dropped saved countries and priorities, preserving request identity for retries, lazy loading amendment and external feedback history, and avoiding a misleading global period selector.

## Persistence and database changes

The internal helper verifies the project and TLS connection. Each change was rehearsed in a transaction with rollback of controlled records, financial and grant guards, then applied once. Do not rerun installation or use the hosted project for disposable SQL suites.

| Increment under database/increments | Scope | Evidence under scripts |
| --- | --- | --- |
| 20261213004700_f01_product.sql | RLS professional_notes and delivery_amendments, exact amount and version constraints, scoped reads and writes, Creator preferences, goals, experiments, action dates and minimum KPI | f01-check.mjs, p09-fixture.mjs |
| 20261213004800_f01_thread.sql | Current membership, revision, mute and optional read sharing on existing positions. A muted delivery produces a disabled receipt. | f01-thread.mjs, f01-persistence.mjs, f01-pair.mjs |
| 20261213004900_f01_reports.sql | Owner publication metadata and campaign settings using existing campaign_report_settings. Aggregates operate on accepted deliverables. | f01-reports.mjs |
| 20261213005000_f01_history.sql | RLS report_setting_revisions records replaced settings from installation forward. The trigger stores no provider response. Owner retirement of stale targets requires a current revision. | f01-history.mjs, p09-fixture.mjs |

Browser writes travel through verified server actions. The reader and command roles have function grants. There are no new direct browser table permissions. Form operations are versioned. Date-change requests and professional records use canonical operation receipts. Two separate transactions competed for the same template, the second timed out while locked, then succeeded after the first rolled back. Both changes rolled back. No fixture note remained.

The only temporary Admin principals were separate access.review, moderation.review, finance.inspect and events.inspect logins. The browser inspected those queues and retention preview. Each grant was immediately revoked and each login disabled. The final read-only audit checked all four. No new Admin authorization has been inferred. No finance execution, privileged export, replay or production Admin work.

## Verification

| Check | Recorded result |
| --- | --- |
| node --test tests/*.test.mjs | 888 passed, zero failed, skipped, cancelled or todo. 875 inherited and 13 focused additions. 14.484 seconds on the recorded run. Some focused cases check integration contracts in source. Separate database and browser exercises test runtime behavior. |
| TypeScript --noEmit | Passed |
| Next.js optimized build | Passed, 17/17 static generation steps. 10.3 s compilation and 20.1 s TypeScript on final build. |
| Authenticated route sweep | 51 Creator, 40 Brand and 41 Agent route entries plus four core routes on each other identity. 160 account/page observations, 1440 and 375 px. 10/10 participants. Agent includes the Brand set and Discover Brands. |
| Chromium counters | 750 successful route-session checks, 30 Admin, 204 correction checks, 128 final interaction checks, 77 form checks, 40 reload and reauthentication, 12 post-restart and 16 two-session messaging. 1,257 checks include repeated layout assertions. They are not distinct acceptance scenarios. |
| Browser limits | Initial commercial runs timed out on navigation. Saved checkpoints were resumed, with longer bounded waits. The Agent Brand directory uses a different empty-state message. The corrected test verifies empty rows and restored results. The initial overflow and placeholder observations remain in participant JSON for traceability. Rechecks supersede those observations. |
| Accessibility | Keyboard Escape dismissal, named search inputs, field validation, status feedback, disclosure controls, mobile editor and viewport checks. No screen-reader certification. |
| Hosted controls | Ten runtime own reads with peer denial and clean transaction identity. Ten owner note/brief drills with stale writes and receipt checks. Both commercial report roles, four publication histories, bilateral approval and retry guards. Controlled Instagram identity, expiry, retention, erase, revocation, audience, media and planner checks. |
| Final security audit | 659 distinct files checked for configured secret byte strings, including browser assets, source and internal evidence. This is a byte scan, not screenshot OCR. 15 audited RLS tables, 38 foreign keys, 26 unique or primary constraints, zero unvalidated constraints. No direct access for the checked roles to the new private tables or thread positions. |
| Financial and worker invariants | Ten Free heads, six fixture offers, three existing unpaid obligations of ₹525, ₹525 and ₹600. Zero merchant intents, collections, refunds, postings, settlements, subscriptions, split or vendor records in the audited scope. Worker direct table access zero, only p15_worker executable. |
| Environment | Docker Desktop Linux pipe unavailable on recheck. No disposable SQL suite run against hosted data. The Supabase SSR session warning was visible in the realtime route. verifiedSubject uses getUser, and the stream checks workspace eligibility and matches the session subject before binding. |

Initial completed route observations took 3,048 ms at the lower median, 11,809 ms at nearest-rank p95 and 21,068 ms at maximum. These times include navigation, network, assertions, viewport changes and optional captures. They exclude interrupted attempts and are not service latency measurements. Seven small-data EXPLAIN ANALYZE probes in audit.json took 0.031–2.477 ms of database execution time, excluding network overhead. No production-scale throughput claim.

The scripts f01-browser, f01-recheck, f01-interactions, f01-forms, f01-persistence and f01-pair use the authenticated loopback harness. The shared login code was consolidated into f01-session. A fresh privileged run requires fresh approval. Do not run the Admin branch routinely. The hosted check scripts without --apply are rehearsals. The provider fixture requires an empty internal Instagram account set and must not be run over real connections.


# F02 · Authenticated implementation and recovery

> See [final F02 evidence](restoration/closure.md) for permission refresh, multi-session checks and remaining boundaries.

> The earlier expired-token finding is historical. See [current Unified Login and authenticated results](restoration/measurements.md) for the two connected Creators and current internal scope.

14 December 2026 · Option D · Internal Creator–Brand application only

## Verified checkpoint

The stable checkpoint is in project/.tmp/f02-checkpoints/stable/. It contains 44 implementation, test and verification files plus the F02 study, evidence and trackers, 394 files total including its manifest. Each copy was compared byte-for-byte by SHA-256. The stable implementation-files.csv digest is ee982b4312304c1d346729bd372854c89068e81984bab6694c7f86941a5e1ec4. No credentials, database backup, dependencies or generated Next build are part of this checkpoint. Keep the evidence internal.

To resume, compare source.txt against the working tree using the manifest in that checkpoint's docs/ccb-engineering/F02-product-design. Restore only missing or damaged files to their matching project-relative paths after checking for newer work. Use the existing project, dependencies and private configuration. No schema installation or account recreation is required. The [current file inventory](implementation-files.csv) is a work inventory with hashes, not an authoritative Git diff. The original inventory.csv records the design study at selection time.

The stable checkpoint passed standalone TypeScript, the optimized build, 903 tests, authenticated page coverage, privacy checks and the hosted audit. The last visual refinement after that checkpoint addresses two focus outlines around the page search input. The single outer indicator must remain visible. Do not repeat Admin account creation. The five temporary sign-ins are retired. P17 has not started.

## Design decisions

The owner chose Studio's grouped rail, illustrated priority and violet controls, Signal's data density and Edition's type hierarchy. The original [concept study](README.md) and [audit](AUDIT.md) are historical. The [page matrix](authenticated-pages.csv) maps all 132 role destinations to templates and actual measurements.

- Geist with system fallback, tabular numbers, scalable titles and 14–15 px reading text. In app/studio.css, the light page, card, text and action use #f6f7fb, #ffffff, #202238 and #583bd4. Dark uses #10131c, #1a1e2b, #eff2fc and #6042d3. Status, charts, border, focus, disabled and secondary surfaces depend on semantic colors. Use context and labels alongside color. Panel radius is 16 px and spacing scales from 16 to 24 px.
- WorkspaceFrame, WorkspaceSidebar, IdentityWorkspace and WorkspaceTabs share navigation, skip link, focus return, search by Ctrl/Cmd K, the account menu, transition feedback and phone controls. The search overlay replaces its own history entry when navigating. Escape and Back dismiss overlays. Dirty forms keep their existing guards.
- AppearancePicker, AppearanceSync and the first-paint script use the browser key ccb:appearance:v1. System follows the OS. Explicit overrides persist locally and synchronize on storage events. Invalid or unavailable storage falls back safely. This preference belongs to the browser. It contains no account data and changes no server setting. Transitions use 160 ms with reduced-motion and print overrides.
- StudioLead uses local vector artwork on overviews only. CreatorDesk prioritizes actions over empty performance figures. MeasurementGuide directs users to evidence. Brand and Agent share priorities, campaign rows and obligation summaries. Agent adds Discover Brands. Professional profile filters, comparison panels and decision histories remain associated with their own work.
- Wider directories can use paired cards from 1250 px. Grids adapt at 1150 and 990 px. At 760 px, cards stack and application tables have labeled rows. At 560 px the tab strip becomes a native picker with the actual page label. At 359 px secondary spacing tightens. Dense comparisons retain contained scrolling. Message lists, thread details, editor grids, ledger summaries, private previews and review queues keep separate task layouts.
- Additional corrections from inspection included the phone sync panel's excess height, 10 px campaign metadata, wrong mobile alias labels, a stale search history race, hidden keyboard focus, and an inherited 520 px minimum width on application tables. Loading, empty, missing evidence and blocked states retain their own actionable messages. Theme and layout changes do not alter evidence, ranking, fees or entitlement calculation.

## Privacy and evidence

Settings keeps profile, recovery and synchronization separate. Sharing presents eligible disclosure choices and withdrawal instructions before the portfolio editor. A saved draft is distinct from publication. A connection or published section grants no blanket analytical access. Instagram status, freshness, error handling, disconnect, erasure and broader request guidance are kept separate from recipient permissions and conversation settings. Current server checks and the commercial hold still apply. Read receipt disclosure is separate from mute and notification categories. See [provider mapping, reviewer steps and blockers](META-REVIEW.md).

| Role | Earlier evidence | Authenticated Studio examples |
| --- | --- | --- |
| Creator | [Overview](../F01-feature-completion/verification/acceptance-creator-overview-1440.png) | [Overview](verification/live-creator-overview-1440.png) · [Sharing](verification/live-creator-sharing-dark-375.png) · [Settings](verification/live-creator-settings-375.png) |
| Brand | [Overview](../F01-feature-completion/verification/acceptance-brand-overview-375.png) | [Dashboard](verification/live-brand-overview-dark-375.png) · [Directory](verification/live-brand-discover-creators-375.png) · [Allocation](verification/closure-brand-plan-1440.png) |
| Agent | [Overview](../F01-feature-completion/verification/acceptance-agent-overview-1440.png) | [Overview](verification/live-agent-overview-1440.png) · [Applications](verification/live-agent-applications-375.png) · [Brands](verification/live-agent-discover-brands-375.png) |
| Internal Admin | Four isolated grants | [Access](verification/admin-access.review-light-375.png) · [Moderation](verification/admin-moderation.review-dark-1440.png) · [Finance](verification/admin-finance.inspect-dark-375.png) · [Operations](verification/admin-events.inspect-light-1440.png) |

## Final checkpoint and results

The only application change after the stable checkpoint is the search focus treatment in app/studio.css. [Phone search](verification/search-creator.png) now shows one clear outer focus ring. All three participant sessions passed again. The final snapshot is at project/.tmp/f02-checkpoints/final/ with the same restore procedure. These local snapshots depend on the existing workspace. Preserve them separately before clearing temporary files. Use the final snapshot for continuation.

| Verification | Result |
| --- | --- |
| Standalone TypeScript and Next optimized build | Passed. 17/17 static pages generated. Compilation took 4.4 s and the build type check took 4.2 s. |
| node --test tests/*.test.mjs | 903 passed, zero failed or skipped, 17.29 s. Includes 900 inherited and three new tests for first paint and storage fallback, parity, and color contrast. |
| scripts/f02-browser.mjs | Ten authenticated accounts on internal Supabase. One complete sweep per role, 51 Creator, 40 Brand and 41 Agent pages, plus four pages on each of seven other accounts. 160 visits, 602 width samples. 1,251 harness checks in the main sweep and 105 targeted application and directory checks after fixes. |
| Screens and accessibility | 47 representative participant pages at 320, 360, 375, 390, 430, 768, 1024 and 1440 px. Other pages at 375 and 1440. 188 participant screenshots in both themes, plus 16 Admin images and 45 interaction images. No document overflow, missing h1, unnamed controls or sub-24 px control/label heights flagged by the final main-content heuristic. |
| scripts/f02-controls.mjs | 84 checks. Reload persistence, explicit override, System changes, reduced motion, keyboard shortcut, no results, Escape, return focus, drawer and touch search to Messages. Final double-animation-frame samples across 12 switches were 26–52 ms, median 30 ms. This measures local browser scheduling, not production latency. |
| scripts/f02-filters.mjs | 47 checks. Notification categories and unread state, Funded/Unpaid/All obligations, empty payment history and unchanged Creator disclosure values after navigation. No real payment or synthetic participant transaction. |
| Reused F01 interactions | f01-final 141 checks including draft guards, professional profile, reverse sorting, search reset, mobile invite dismissal, ranking and matching, applicant comparison, allocation and billing. f01-links 74 checks for report linking, download structure and exclusions, planning, evaluation and comparison. f01-persistence --after-restart 12 checks for existing private messaging preferences and message search. |
| Admin visual verification | 33 harness checks and 64 theme/width observations. Access, moderation, finance inspection and processing status had no document overflow. The first operations sign-in check hit a missing document body. It was cleaned up, then separately approved for a single retry. All five temporary principals and grants were revoked and logins disabled. No execution, replay or Admin export. |
| Authorization and persistence | f01-population, f01-scope and f01-thread exercised internal records with rollback for test operations. Includes ranking pools, finance pagination, stale and peer denials, agreement amendments, external evidence scope, mute and read visibility revocation. [Hosted audit](audit.json) verifies 10 own reads and peer denials, 15 RLS tables, 7 plans, 0 unvalidated constraints in scope and no direct worker grants. Four pending outbox entries were observed, zero failed jobs. No drain or retention work was attempted. |
| Bundle and isolation | 42 static JS files totaling 3,566,153 bytes versus 3,568,574 at F01. Five CSS files totaling 331,538 bytes, 4,598-byte illustration. Aggregate sizes across routes, uncompressed. The known-secret byte scan covered 900 files in the hosted pass. It cannot detect text inside screenshot pixels. Keep captures internal. |

The first full sweep preceded the last table and palette CSS refinements. The affected workflows were rerun on their corresponding builds. Checks are repeated assertions, not unique business cases. Representative visual inspection included dark commercial and Creator desktops, small-screen application rows, directory results, long account labels, campaign actions, analytics unavailable states, privacy choices, message lists, navigation, search, filters and separate Admin views. Loading samples are possible during live refreshes. The sampled color tests check 4.5:1 for text and 3:1 for ring and input boundary pairs. These checks do not establish WCAG conformance or exercise every assistive technology.

## Instagram follow-up

The later live-sync request is documented in [P09 live diagnosis](../P09-instagram-sync/LIVE-DIAGNOSIS.md). Internal Creator slot assignment succeeded, and the current Meta changelog confirms v27.0. The authorized token inspection returned expired, so no job or live data was written. Safe stage logging and an accessible active sync label were added. Live analytics verification still requires an owner-supplied current token in the local environment.

## Handoff only

- Preserve internal testing boundaries. No production repository, migrations, external providers, financial execution, publishing, advertising, Google login or commercial Instagram release. No Admin role may be reused. Keep the verified-subject gate. Supabase logged its session-object advisory on realtime access. The route first verifies the subject with getUser and tests workspace authorization before comparing the session and attaching the bearer token.
- Financial history was empty in authenticated views. Populated history paging was tested transactionally. Existing business writes were not replayed indiscriminately. The browser evidence is representative, not every possible mutation, revocation race or device. Repeat physical iOS/Android keyboard, zoom, screen-reader, field performance and full independent security validation when authorized.
- Live analytics and chart values, current provider terms, review recording and customer authorization remain subject to the [Meta handoff](META-REVIEW.md). No live-provider certification. Do not manufacture data or infer release permission.
- For a later independent P17 review, use the page matrix, coverage CSV and role boundaries. No P17 execution or acceptance is claimed.

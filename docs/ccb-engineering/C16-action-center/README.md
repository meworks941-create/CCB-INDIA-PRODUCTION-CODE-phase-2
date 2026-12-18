# C16 — Action Center and Account Settings

CR34 and CR36 are implemented in the local demonstration. Independent review is pending; C16 has not been formally accepted.

## CR34 — Action Center

`lib/action-center/adapters.ts` derives relevant actions from the existing C08 planner, C09 experiment records, C11 content and publishing history, C12 applications and saved opportunities, C13 workflow priority/conflict/capacity services, C14 portfolio validation, and C15 saved report configuration. Each adapter emits a small, owner-bound candidate with an allowlisted destination and customer-facing copy. The Action Center is an aggregation and navigation layer; business completion remains in the source module.

The creator route replaces the prior generic event feed. It provides active, snoozed and resolved views; source, state and category filters; separate unread and needs-action counts; module navigation; mark-read/unread; eligible one-hour snooze; and informational dismissal. Opening a supported content or application destination carries its source identifier into the existing search or calendar selection where that workflow supports it. Source reconciliation removes stale active entries and resolves their interaction record. Reading, snoozing and dismissal never mutate the source business record.

## CR36 — Account Settings

The settings page groups supported creator identity/profile, timezone, notifications, C14 privacy, C13 availability and demo connection/security status. Creator-entered profile details and disclosure are edited in the existing Portfolio Builder. Availability and capacity remain in C13. Timezone mutations pass through `updateAvailabilitySettings`, so C13 remains the sole owner; existing timestamps and agreed due dates are not rewritten. No account language/display preference, provider connection control, password, MFA, session, deletion or recovery operation was present to expose.

Notification settings are owner-scoped and validated. Source modules, optional action categories, informational updates, reminder enablement and supported 12/24/48/72-hour lead times drive in-app unread eligibility and reminder indicators only. Mandatory unresolved work stays visible when optional notification preferences are disabled. The interface explicitly says there is no email, SMS, push or closed-browser delivery. Preference restoration defaults new category settings for earlier C16 v1 records rather than discarding otherwise valid preferences.

Privacy controls navigate to the current C14 disclosure editor. There is no second analytics-sharing store. The C14 projection continues to recheck current consent, publication and eligible evidence. C15 report consent remains separately authoritative. Revoking a selection affects subsequent local projections; externally saved copies cannot be recalled.

## Source ownership and limitations

| Source | Derived action types | Owner and consumer | Data limitation |
| --- | --- | --- | --- |
| C08 | Incomplete planned activity, imminent goal check-in | Existing `readPlanner`; creator Action Center | No new scheduling, dependency or forecasting logic. |
| C09 | Started in-window experiment with a configured unfilled assignment arm | Existing `readExperiments`; creator Action Center | Evidence absence alone is not a notification; no outcome or significance is invented. |
| C11 | Pending review, requested revision, scheduled-post check, failed/unknown demo publishing attempt | Existing content and account-scoped Studio state; creator Action Center | A scheduled/demo attempt is not represented as a live Instagram publication. |
| C12 | Owner application status and near-deadline explicitly saved opportunity | Existing application/campaign and saved-ID records; creator Action Center | No notice for every open opportunity; saved is distinct from accepted. |
| C13 | Deadline/revision/review/blocked work, scheduling conflict and capacity warning | Existing `prioritizeDeadlines`, `detectSchedulingConflicts` and `assessCapacity`; creator Action Center and business summary | No private availability reason is copied to action text. Local records are not authenticated production identity. |
| C14 | Portfolio validation requiring creator attention | Existing `validatePortfolio` and disclosure editor; creator Action Center and settings navigation | No repeated notices for unavailable analytics. |
| C15 | A shared saved report configuration whose collaboration is no longer eligible | Existing `reportCollaborations` and saved settings; creator Action Center | No contractual reporting obligations are inferred. |

No live connection or synchronization state is available, so connection-error actions are intentionally absent. C10 remains intentionally skipped. Creator actions are not exposed to Brand workspace consumers.

## Algorithms and controlled results

| Family | Implementation | Verification and result |
| --- | --- | --- |
| A01 Extraction and normalization | `extractCreatorActions` composes authoritative source adapters; `extractActions` validates owner, shape and destination, projects safe fields and deterministically merges duplicate candidates. | Repeated candidates reduce to one; foreign owner, unsupported route, malformed date and unexpected payload fields are excluded. |
| A02 Identity and reconciliation | `actionId` binds owner/source/entity/kind/occurrence. Indexed reconciliation preserves acknowledgment for an unchanged logical action, refreshes metadata, resolves removed sources and allows a new occurrence to reopen independently. | Duplicate, stable identity, metadata refresh, removed source, repeated sync and a new revision occurrence pass. Resolved history is bounded to 200. |
| A03 Priority | Timezone-aware remaining-time and urgency classification, then stable severity/deadline/source-priority/ID ordering. Awaiting review is not overdue creator work. | Controlled 09:00, 12:00 and 18:00 deadlines at 10:00 order A/B/C with −60/120/480 minutes. Date-only UTC versus Kolkata boundary and ties pass. |
| A04 Notification lifecycle | Acknowledgment, snooze, eligible informational dismissal, source reconciliation and lead-time reminder occurrence are separate from business state. Reminder threshold is deadline minus configured lead; an active indicator remains visible after its one occurrence is recorded. | 24-hour threshold, once-only occurrence, category/source preference, snooze expiry, resolution during snooze, read/unread and dismissal boundaries pass. |
| A05 Settings | Allowlisted, actor/owner-bound settings mutation validates source/category/boolean/lead values and delegates timezone to C13. | No-op, invalid/unsupported values, cross-owner actor, unrelated preference preservation and C13 timezone validation pass. |
| A06 Persistence and ownership | Versioned owner-keyed local storage validates restored records, bounds restored rows, rejects stale writes and recovers malformed JSON. Reconciliation derives current candidates from sources. | Reload state, stale write, corruption, foreign owner and 250-action mixed fixture pass. C14 current projection revocation is exercised using controlled measured evidence. |

No algorithm fabricates real customer activity. The 250-action mixed fixture has 750 duplicate candidates plus 30 wrong-owner candidates; it yields 250 distinct owner-bound actions, 500 duplicate exclusions and 30 owner exclusions with stable order. C13 source completion resolves an action even while snoozed. A controlled C14 measured follower projection omits that metric immediately when its current selection is revoked.

## Engineering and migration assessment

Source adapters, pure domain decisions, interaction contracts, persistence, settings validation and React views have separate responsibilities. The implementation follows the existing TypeScript functional architecture; adding a class hierarchy or another workflow state machine would duplicate C08–C15 ownership. Adapters depend on typed source services, destinations and persisted projections depend on allowlists, and settings updates follow single-owner boundaries. This applies separation of concerns, single responsibility, dependency inversion at source adapters and immutable open/closed extension points without new libraries.

For N candidates, extraction/deduplication and reconciliation are O(N) expected time with maps, followed by stable output ordering O(U log U) for U unique actions. Priority ordering is O(A log A); bounded restoration is O(500). C12 campaign/application and C13 collaboration/deliverable lookups use indexes rather than repeated nested searches. React memoizes candidate composition, reconciliation and priority output; a bounded active-session clock refreshes time-dependent display, and a reminder occurrence is recorded only when the Action Center is open. The creator action summary (actionable, unread and awaiting counts) is memoized once in the app shell and passed to its badge, inbox and workspace consumers, preventing duplicate count scans. The local store contains only interaction metadata and small preferences; it stores no source payload, analytics history, credentials or media.

Browser local storage, fixed demo actor IDs and local revision checks are not security boundaries or transactional concurrency. Production migration requires authenticated server identity, tenant-scoped repository policies, server-side source authorization, durable revision transactions, audited consent and revocation-aware projection/export. There are no additional dependencies, external requests, background delivery, runtime AI costs or persistent media.

See [C16 verification](VERIFICATION.md) for actual test, TypeScript, Chromium, responsive and persistence evidence.

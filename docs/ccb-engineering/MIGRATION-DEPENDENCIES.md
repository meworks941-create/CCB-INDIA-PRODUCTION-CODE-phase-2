# CCB India integration dependencies

Updated 24 December 2026. This register is a handoff for final integration. No migration, storage bucket, permission grant, worker change or scheduled job was installed here. Preserve F04, F05, 69, 70A, both sharing switches and the 17 analytical permissions. Keep the existing migration and production handoffs for their respective modules.

## 1. Connections and professional identity

P03 already handles discovery, requests, acceptance, withdrawal, removal and blocks using participant_relationships, professional_profiles and p03_network. Workspace membership, visibility, block direction and the existing command revisions remain authoritative. No migration is needed for the current list, grid, navigation or controls. The reversible agenciesVisible switch controls availability. Keep historical membership and records intact.

For future media and ratings, extend the authorized batched profile and directory projections only after sections 2 and 5. Keep identity, portfolio and analytical release checks independent. Test pagination, discoverability after removal or block, cross-workspace lookups, inactive profiles, agency exclusions and F05 permission expiry. Never add a lookup per card.

## 2. Profile photographs, Brand logos, covers and Cloudflare R2

Current professional_profiles and P03/P04/P08 projections do not persist or propagate uploaded profile media. Settings validates, crops and re-encodes a local avatar or cover. ProfileMediaProvider holds object URLs for the mounted workspace. No durable upload, deletion or other-user preview occurs.

At final R2 integration, define versioned asset references and ownership against professional_profiles for each slot. Include validated type, dimensions, version, state and replacement or deletion lifecycle. Add owner-authorized mutations with revision checks and limited readers for approved renditions. Use private keys, server-side validation and re-encoding, scoped access, cache invalidation, retries and cleanup of replaced or orphaned objects. Keep credentials server-side. No interim Supabase bucket. Bind ProfileMediaProvider.apply to the approved service. Return permitted URLs through existing profile, portfolio, network, messaging, review, campaign, recommendation and notification reads. Add a separate campaign artwork reference on the approved campaign revision if required. A profile cover is not evidence of campaign artwork.

Verify invalid files, size and decode limits, stale edits, tampering with IDs, cross-owner writes, blocked viewers, expiry, replacement, removal, reload, CDN invalidation and fallback on errors. Test both crop ratios and Brand logo fit. Deploy authorized readers before enabling durable writes.

## 3. Messages

Existing conversations, messages, participant_relationships, read positions, P04 change events, p04_inbox, p04_recipient, list_messages, send_message, mark_conversation_read and F01 preferences cover the current workflow. No database correction was identified for the old unavailable state. A missing eligible recipient can still have authorized history. Preserve the historical read check and enforce sending separately. Never infer access from a URL, profile or cached row.

Before release, run isolated two-session delivery, reconnect, unread, old-link, blocked, revoked and concurrent duplicate-operation checks. Verify one thread per eligible pair and one message per operation. If measured history volumes require it, benchmark a server-side role filter and indexed authorized relationship lookup against current inbox traversal before proposing any change. Media depends on section 2.

## 4. Verified work and review reads

P05 campaign application or invitation, P06 accepted_agreements and P07 approved delivery lead to platform collaborations and the collaboration-completed domain event. P08 locks completed work, checks participant and commercial ownership, uses operation_receipts, rejects self reviews and has a unique collaboration_id and author_participant_id pair. p08_feedback and p08_feedback_page protect pending text and filter moderation_restrictions. p08_report and the existing case workflow remain authoritative. A report alone must not lower a score.

Workspace RLS exposes an author's own collaboration_reviews timestamps. Partner publication dates are absent from P08. The UI labels completed_at for received reviews and uses submitted_at for given reviews. Extend the scoped projection with the effective authorized publication timestamp, own submission state even when restricted, completion, canonical identity and permitted artwork. Add a lightweight cursor reader with stable date and ID ordering, rating sorts, counts, eligibility and scoped aggregate in a consistent snapshot. It should avoid traversing P07 execution pages at large volumes. Keep author-only fields private. Verify late releases, date ties, page boundaries, no leakage of deliverables or terms, no review after cancellation and one submission under concurrent retries.

## 5. Reputation and disclosure

The current owner sees their published received average, count and recent reviews. Participant access to P08 is insufficient for a general profile or discovery score. Define an explicit publication and disclosure policy before exposing anyone else's reputation. Provide a batched, viewer-scoped summary and paginated published-review reader over collaboration_reviews, collaborations, professional_profiles and moderation_restrictions. Check valid completion, distinct review identity, release, moderation and viewer permissions before aggregation. Do not broaden table grants. Keep private submissions, contract details and campaign financials out of every result. Include reviewer identity, photo, text and date only when specifically released.

Use the same policy for profile details and discovery badges. Verify no inferred rating from a first submission, correct rounding, no zero for empty histories, separate repeated collaborations, moderation and reversal, blocked or unrelated viewers, historical records and absence of per-card requests. Depends on section 4 and consistent publication in section 6.

## 6. Publication and deadline

Existing p08_review releases mutual feedback together. E04-provisional-14d allows single-sided projection at completion plus 14 days. P15 already has a review trigger, scheduled timeout jobs, release processing and review-published events. Verify the actual worker configuration separately. The current writer accepts late feedback. No hard submission deadline, expiration badge or countdown is advertised.

Version the policy. Enforce a submission cutoff atomically under the collaboration lock after checking an identical retry receipt. Define treatment of pre-existing work and late submissions. Expose an authoritative server deadline, server time and eligibility reason. Close empty opportunities without a score. Reuse the P15 processor with moderation checks, idempotent events and retry monitoring. Verify both submit orders, one or neither, exact boundary, time zones, restricted rows, worker downtime and race conditions at release. Check direct actions and the collaboration screen as well as Reviews.

## 7. Notifications and future work

P15 notifications and notification_scopes already route completion to Collaborations and publication to Reviews. A completion notice can also open the current review opportunities. p15_update returns a destination, with no participant-safe collaboration reference for review links. Add a scoped resolver analogous to f01_notice_thread for completion and publication. Validate notice scope, sequence, current membership, subject and current review visibility. Resolve only after an authorized open. Fall back safely when stale.

After section 6, add deadline reminders through existing P15 jobs and preference policy. Deduplicate by event, collaboration, recipient and policy window. Suppress closed or ineligible reminders. Never include unpublished text, ratings or submission hints. Verify delivery under retries, already-read items, workspace switches, revoked access, disabled preferences and worker restarts. Keep operational checks separate from schema changes.

Record future page dependencies here with affected objects, grants, authorization, rollout order, rollback behavior and tests. Agency client and team capabilities remain deferred. No P17 or payment work belongs to this change.

## 8. Creator profile and Overview

No new migration or grant was applied. Keep the existing 17 permissions and the same effective authorization for Discovery, Connections, profile detail and View as Brand. Overview and Settings edit the same consent revision. Private Creator analytics continue to use the owner read path regardless of sharing choices.

| Area | Available now | Dependency for final integration |
| --- | --- | --- |
| Portrait and cover | Existing permitted media, local crop previews and fallbacks | Follow the profile media work above for Cloudflare R2 object references, ownership, publication, replacement and revocation. No intermediate bucket. |
| Pricing | The Brand portfolio projection does not publish a structured rate card. Omit unsupported prices. | Confirm a Creator-approved format, currency, amount, effective date and visibility in the existing projection before showing rates. Never reuse private negotiated terms. |
| Cost per view | No approved combination of a published rate and comparable expected views is available. | Confirm the authorized denominator, format, measurement period and minimum evidence with the existing analytics engine. Suppress stale, zero or incompatible denominators. Only extend the projection if those inputs cannot be released now. |
| Top five Reels | Deferred on the Brand profile. Existing private rankings remain available. | Before any future release, approve ranked media, thumbnail, permalink and per-item measurement visibility separately. A summary or format grant alone is insufficient. |
| Performance | Existing authorized daily views support complete consecutive seven-day totals. Missing dates remain gaps. Supported periods currently extend to 60 days. Existing total engagement rules can suppress component metrics. | A 90-day chart needs matching retained observations and authorized profile and preview periods. Verify freshness, alignment, time zone and gap behavior before extending either projection. Do not derive missing days or engagement components. |
| Age and country | Private Overview uses reported category shares. Migration 69 can release complete eligible follower fractions. Migration 70A can also return qualifying adult age and country highlights as labels only. | Verify completeness and privacy thresholds for each distribution. Confirm whether missing fractions are due to source coverage or projection limits before adding any database work. Keep label-only responses separate. |
| City | The private breakdown and qualifying complete Migration 69 city fractions can use the shared chart. A top-cities list alone cannot establish a complete Brand distribution. | Verify source coverage, suppression and denominator eligibility. If additional disclosure is approved, extend the same profile and preview contract together. |
| Gender | Private reported shares can render now. The current Brand distribution allowlist excludes gender. | Needs explicit disclosure approval, safe aggregation, completeness checks and matching server projection and parser support before Brand release. Do not add a separate Overview permission. |
| Reviews | After profile authorization, only the viewing Brand's own published written feedback on completed, confirmed platform collaborations is shown through P08. No section for an empty result. Viewer-specific feedback is excluded from Creator preview. | Wider readership, reviewer identity and a profile-wide review list require a scoped publication projection with moderation, withdrawal, block and membership checks. Never expose private feedback or campaign terms. See section 6. |

For the final phase, verify the source data first, then the existing F69 and F70 profile and preview functions, restricted execution grants and client allowlists. Test all four consent combinations, expiry, revocation, account changes, block status, missing groups and partial histories against both projections. Roll back by disabling any added disclosure and retaining the current restricted projection. No expansion of raw table access is needed for the UI.

### Audience percentages in the Brand profile

**25 December 2026 update** · The separate Migration 71 package in `Audience-Preflight/Migration-71` is prepared and tested offline, pending internal installation and activation. It adds a versioned opt-in for all reported follower groups, including gender and small categories, on eligible internal Brand profiles. No old grant automatically activates it. Overview and the server projection share the same category normalization and proportion functions. The original observations below explain why the older disclosure path alone cannot provide this chart.

The internal read-only trace confirmed that an eligible Creator with effective audience sharing enabled had all four follower breakdowns in the owner view. Both `f69_insights` and `f69_preview` returned zero distribution rows before parsing. Both F70 functions supplied just the age and country labels. The F05 directory supplied no extra metric evidence. A separate account with sharing off returned neither distributions nor highlights.

The ingestion path in `20261213003900_p09_ingestion.sql` records the provider's category counts with unknown completeness and no certified population total. Overview calculates each share within the returned categories for that dimension. The F69 profile uses `f68_audience`, which requires a complete population, matching totals, eligible cell sizes and privacy checks. These are different denominators. Saving the same sharing preference again cannot establish completeness. The current grant also excludes gender.

For the final database review, decide whether to support shares of reported groups as a separate disclosure alongside complete distributions. Specify the eligible populations and dimensions, treatment of suppressed and small groups, denominator and rounding, and whether adult-only age groups can be shown. Require explicit consent for any newly disclosed information. Do not label a partial response complete or infer a total from the follower count. Match account, Instagram binding, freshness, effective grant and withdrawal behavior in Brand and preview responses. Keep owner reads separate and return only approved aggregate rows for the selected profile.

Verify with two different Creators in one Brand session. Open a shared profile, then an unshared profile, then return to the first after revocation. No previous values, tooltips or expanded rows may carry across accounts. Check the database response before checking the rendered bars.

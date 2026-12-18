# B01 data architecture

`projectBrandDashboard` is an ephemeral read model. It does not persist redundant summaries or mutate source records.

| Measurement or view | Authoritative source and fields | Eligibility and aggregation | Owner scope | Missing data |
|---|---|---|---|---|
| Active campaigns | `Campaign.id`, `brand`, `status` | Unique non-conflicting IDs; count `Open` and `Active`; drafts and completed records are not active. | `Campaign.brand === current brandId` | Unavailable if campaign records were not supplied; zero only for a supplied empty or wholly ineligible collection. |
| Received applications | `Application.id`, `brand`, `campaignId`, `creatorId`, `status` and matched `Campaign` | Exact Brand and campaign join; exclude `Invited`; collapse identical duplicate IDs; reject conflicting IDs and duplicate creator/campaign relationships. Draft applications are rejected; completed campaigns keep only completed/rejected history. | Application Brand and matched campaign Brand must both match. | Unavailable if applications or campaigns were not supplied. |
| Shortlisted creators | Per-Brand saved creator IDs plus application `Shortlisted` states | Union and deduplicate creator IDs; saved IDs must resolve in the current creator directory. | Saved list is selected by current Brand key; application ID must join to a Brand-owned campaign. | Unavailable if either saved-list or creator-directory source is missing. |
| Application stage summary | Eligible application `status` | Count review/shortlist decisions, accepted, rejected and submitted-for-content-review states separately. Do not create a second lifecycle. | Same application/campaign ownership join. | Unavailable with missing campaign or application source. |
| Ongoing collaborations | Shared application state and optional linked C13 `workflow.lifecycle` | Count work-stage applications without a link. With a link, require C13 `confirmed` or `in-progress`; accepted/negotiating states alone are not ongoing. Exclude completed campaigns and terminal applications. | Strict C13 application, campaign, Brand and creator-ID relationship. | Application count can be unavailable; C13 deadlines/progress are unavailable if collaboration records are missing. |
| Upcoming/overdue dates | Active `Campaign.deadline` and mapped C13 workflow `deliverables[].dueDate/state` | Strict valid date-only values; `Asia/Kolkata` business day; only open/active campaigns and confirmed-scope workflows. Outstanding work excludes submitted, resubmitted, approved, completed, published and cancelled states. Upcoming means strictly after today; due-today is separate. | Campaign ownership plus C13 application/campaign/workflow ownership. | Combined metrics are unavailable unless campaigns, applications and C13 records were supplied. Available-source zero is distinct from null/unavailable. |
| Campaign summary | Campaign fields plus eligible application and C13 projection | Sorted open, active, draft, completed; then date, title, stable ID. Participant counts exclude invites/rejections. Delivery counts use required C13 deliverables only when scope is confirmed. | Same campaign/application/C13 joins as above. | Participation and delivery progress remain null when their source is absent or no confirmed required scope exists. |
| Recent activity | `Application.stageHistory[].status/at`; C13 `workflow.history[].id/operationId/action/at` | Require a parseable timezone-qualified instant and recognized event. Deduplicate by app, event kind and instant or C13 operation ID. Sort newest first, stable ID on ties. Never infer an event from current state, record modification time or free-text notes. | Valid Brand-owned application and strict linked C13 records. | Empty available history is a confirmed empty timeline; missing source makes the activity state partial/unavailable. |

## Identity and privacy boundary

No display title, campaign name, creator name or `Application.campaign` text is used as a relationship key. A C13 record is included only when:

1. Its application ID resolves to one eligible Brand application.
2. Its campaign ID matches that application and a unique Brand-owned campaign.
3. `record.brand` and `workflow.brandId` match the current Brand.
4. `workflow.opportunityId` matches the campaign and `workflow.ownerCreatorId` matches `application.creatorId`.
5. Its source is CCB internal and provenance is accepted-application.

The projection returns only campaign title/status/deadline, aggregate participation/progress, action labels/navigation, creator display name for a linked task, and normalized event time/label. It excludes creator diagnostics, private goals/experiments/corrective plans, raw workflow notes, contact information, private commercial terms, unshared analytics and unrelated collaborations. The existing `60-day` analytics retention rule does not apply to durable campaign, application or collaboration records.

## Processing and future production readiness

Let C be campaign rows, A application rows, W linked workflows, D deliverables, E history events, K creator-directory IDs, and T actionable items. The projection builds ID/owner indexes once and aggregates linearly; stable ordering costs O(C log C + W log W + E log E + T log T), with total O(A + W + D + E + K + C log C + W log W + E log E + T log T) time and O(C + A + W + D + E + K + T) auxiliary space. No per-card source scans or persistent aggregate rows are needed.

Production should query using the authenticated immutable `brand_id`, with indexes for campaign `(brand_id, status, deadline)`, application `(brand_id, campaign_id, status)`, and C13 relationship IDs. Tenant-scoped SQL/RLS must validate each join at the server. The local browser role/name is demo context only and is not an authorization boundary. No production database, migration, Redis cache or materialized view is added in B01.

# F05 schema dependencies

> **Historical snapshot from before migration 67.** The current [integration report](../F05-integrated/README.md) and [verified function definitions](../F05-integrated/FUNCTIONS.md) supersede the earlier eligibility findings, compatibility handling and release instructions.

Read-only inspection on 20 December 2026. These columns are metadata only. Table-level SELECT does not imply visibility through RLS. See the function snapshot for all joins and helper dependencies.

### ccb_core.creator_accounts

RLS true, forced false, workspace table SELECT true

```text
participant_id uuid NOT NULL
kind ccb_core.participant_kind NOT NULL
owner_account_id uuid NOT NULL
public_ccb_id text NOT NULL
created_at timestamp with time zone NOT NULL
```

### ccb_core.participants

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
kind ccb_core.participant_kind NOT NULL
status ccb_core.participant_status NOT NULL
authz_revision bigint NOT NULL
created_at timestamp with time zone NOT NULL
updated_at timestamp with time zone NOT NULL
coverage_write_revision bigint NOT NULL
```

### ccb_private.accepted_agreements

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
negotiation_id uuid NOT NULL
collaboration_id uuid NOT NULL
offer_id uuid NOT NULL
offer_version bigint NOT NULL
creator_acceptance_id uuid NOT NULL
commercial_acceptance_id uuid NOT NULL
campaign_id uuid NOT NULL
application_id uuid NOT NULL
campaign_revision bigint NOT NULL
requirements_revision bigint NOT NULL
accepted_at timestamp with time zone NOT NULL
terms_schema_version text NOT NULL
evidence_kind text NOT NULL
```

### ccb_private.account_observations

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
account_id uuid NOT NULL
metric_definition_id uuid NOT NULL
batch_id uuid NOT NULL
basis text NOT NULL
day date
window_start timestamp with time zone
window_end_exclusive timestamp with time zone
reporting_zone text
observed_at timestamp with time zone
collected_at timestamp with time zone NOT NULL
recorded_at timestamp with time zone NOT NULL
paid_scope text NOT NULL
availability text NOT NULL
count_value bigint
decimal_value numeric
provenance text NOT NULL
source_revision bigint NOT NULL
supersedes_id uuid
```

### ccb_private.campaign_applications

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
campaign_id uuid NOT NULL
creator_participant_id uuid NOT NULL
state text NOT NULL
submitted_campaign_revision bigint NOT NULL
submitted_requirements_revision bigint NOT NULL
proposed_rate_minor bigint
currency text
revision bigint NOT NULL
created_at timestamp with time zone NOT NULL
updated_at timestamp with time zone NOT NULL
```

### ccb_private.collaboration_deliverables

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
collaboration_id uuid NOT NULL
agreement_offer_line_id uuid
unit_ordinal integer
format text NOT NULL
title text NOT NULL
description text NOT NULL
requirements text NOT NULL
due_date date
mandatory boolean NOT NULL
requires_approval boolean NOT NULL
requires_publication boolean NOT NULL
state text NOT NULL
current_submission_id uuid
estimated_effort_minutes integer
completed_at timestamp with time zone
revision bigint NOT NULL
```

### ccb_private.collaboration_offers

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
negotiation_id uuid NOT NULL
version bigint NOT NULL
supersedes_offer_id uuid
proposer_account_id uuid NOT NULL
proposer_participant_id uuid NOT NULL
proposed_at timestamp with time zone NOT NULL
expires_at timestamp with time zone NOT NULL
currency text NOT NULL
pricing_basis text NOT NULL
amount_minor bigint NOT NULL
package_amount_minor bigint
timezone text NOT NULL
revision_allowance integer NOT NULL
usage_terms text
content_instructions text NOT NULL
campaign_revision bigint NOT NULL
requirements_revision bigint NOT NULL
```

### ccb_private.collaborations

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
source_kind text NOT NULL
provenance text NOT NULL
creator_participant_id uuid NOT NULL
commercial_owner_participant_id uuid
application_id uuid
campaign_id uuid
lifecycle text NOT NULL
scope_confirmed boolean NOT NULL
revision bigint NOT NULL
created_at timestamp with time zone NOT NULL
updated_at timestamp with time zone NOT NULL
completed_at timestamp with time zone
external_title text
external_organization text
```

### ccb_private.creator_portfolio_drafts

RLS true, forced false, workspace table SELECT true

```text
creator_participant_id uuid NOT NULL
display_name text NOT NULL
headline text
bio text
location text
template_key text NOT NULL
contact_email text
revision bigint NOT NULL
updated_at timestamp with time zone NOT NULL
```

### ccb_private.directional_blocks

RLS true, forced false, workspace table SELECT false

```text
relationship_id uuid NOT NULL
blocker_participant_id uuid NOT NULL
blocked_participant_id uuid NOT NULL
activated_at timestamp with time zone NOT NULL
activation_transition_id uuid NOT NULL
revision bigint NOT NULL
```

### ccb_private.f02_follower_decisions

RLS true, forced false, workspace table SELECT false

```text
relationship_id uuid NOT NULL
relationship_revision bigint NOT NULL
revision bigint NOT NULL
actor_id uuid NOT NULL
actor_account uuid NOT NULL
decision text NOT NULL
selection_id uuid
recorded_at timestamp with time zone NOT NULL
```

### ccb_private.instagram_accounts

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
creator_participant_id uuid NOT NULL
provider text NOT NULL
provider_identity_namespace text NOT NULL
external_account_id text NOT NULL
account_type text
username text
display_name text
reporting_zone text
profile_observed_at timestamp with time zone
created_at timestamp with time zone NOT NULL
updated_at timestamp with time zone NOT NULL
state text NOT NULL
```

### ccb_private.instagram_connections

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
instagram_account_id uuid NOT NULL
oauth_route text NOT NULL
app_environment text NOT NULL
provider_app_ref text NOT NULL
state text NOT NULL
granted_scopes text[] NOT NULL
generation bigint NOT NULL
connected_at timestamp with time zone NOT NULL
expires_at timestamp with time zone
revoked_at timestamp with time zone
last_verified_at timestamp with time zone
revision bigint NOT NULL
```

### ccb_private.instagram_media

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
account_id uuid NOT NULL
external_media_id text NOT NULL
format text NOT NULL
provider_product_type text
published_at timestamp with time zone
title text
caption text
permalink text
duration_seconds numeric
duration_source text
metadata_observed_at timestamp with time zone NOT NULL
state text NOT NULL
provenance text NOT NULL
```

### ccb_private.instagram_sync_runs

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
account_id uuid NOT NULL
connection_generation bigint NOT NULL
job_id uuid NOT NULL
purpose text NOT NULL
requested_range tstzrange
started_at timestamp with time zone NOT NULL
finished_at timestamp with time zone
status text NOT NULL
provider_api_version text NOT NULL
request_count integer NOT NULL
received_count integer NOT NULL
accepted_count integer NOT NULL
withheld_count integer NOT NULL
error_class text
correlation_id uuid NOT NULL
```

### ccb_private.internal_test_grants

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
account_id uuid NOT NULL
participant_id uuid NOT NULL
permission_key text NOT NULL
environment_key text NOT NULL
granted_at timestamp with time zone NOT NULL
expires_at timestamp with time zone NOT NULL
revoked_at timestamp with time zone
issued_by text NOT NULL
```

### ccb_private.media_metric_values

RLS true, forced false, workspace table SELECT true

```text
observation_set_id uuid NOT NULL
metric_definition_id uuid NOT NULL
availability text NOT NULL
count_value bigint
decimal_value numeric
source_unit text NOT NULL
normalized_unit text NOT NULL
quality_state text NOT NULL
```

### ccb_private.media_observation_sets

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
media_id uuid NOT NULL
account_id uuid NOT NULL
batch_id uuid NOT NULL
basis text NOT NULL
collected_at timestamp with time zone NOT NULL
age_hours numeric
interval_start timestamp with time zone
interval_end timestamp with time zone
paid_scope text NOT NULL
provenance text NOT NULL
source_revision bigint NOT NULL
follower_count bigint
follower_basis text
component_semantics text NOT NULL
quality_state text NOT NULL
```

### ccb_private.media_verification_receipts

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
account_id uuid NOT NULL
media_id uuid NOT NULL
connection_generation bigint NOT NULL
provider_api_version text NOT NULL
evidence_digest text NOT NULL
observed_at timestamp with time zone NOT NULL
recorded_at timestamp with time zone NOT NULL
outcome text NOT NULL
```

### ccb_private.metric_definitions

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
internal_key text NOT NULL
semantic_version text NOT NULL
subject_level text NOT NULL
aggregation text NOT NULL
canonical_unit text NOT NULL
allowed_formats text[]
allowed_basis text[] NOT NULL
population text
denominator_definition text
value_kind text NOT NULL
active boolean NOT NULL
```

### ccb_private.metric_response_batches

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
account_id uuid NOT NULL
sync_run_id uuid NOT NULL
endpoint_family text NOT NULL
source text NOT NULL
provider_api_version text NOT NULL
collected_at timestamp with time zone NOT NULL
received_at timestamp with time zone NOT NULL
provenance text NOT NULL
definition_set_version text NOT NULL
request_context_digest text NOT NULL
quality_state text NOT NULL
```

### ccb_private.moderation_restrictions

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
case_id uuid NOT NULL
issuing_command_id uuid NOT NULL
subject_participant_id uuid NOT NULL
scope text NOT NULL
review_id uuid
issued_by_admin_id uuid NOT NULL
effective_at timestamp with time zone NOT NULL
safe_notice text NOT NULL
reversed_by_command_id uuid
reversed_at timestamp with time zone
```

### ccb_private.participant_relationships

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
left_participant_id uuid NOT NULL
right_participant_id uuid NOT NULL
state text NOT NULL
revision bigint NOT NULL
current_attempt_id uuid
sender_participant_id uuid
connected_at timestamp with time zone
created_at timestamp with time zone NOT NULL
updated_at timestamp with time zone NOT NULL
```

### ccb_private.portfolio_disclosure_selections

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
owner_id uuid NOT NULL
selection_kind text NOT NULL
key text NOT NULL
audience_kind ccb_core.participant_kind NOT NULL
granted_at timestamp with time zone NOT NULL
revoked_at timestamp with time zone
grant_revision bigint NOT NULL
expires_at timestamp with time zone
```

### ccb_private.portfolio_draft_items

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
creator_participant_id uuid NOT NULL
kind text NOT NULL
ordinal integer NOT NULL
text_value text
https_url text
validated_reference_id uuid
revision bigint NOT NULL
```

### ccb_private.portfolio_publication_heads

RLS true, forced false, workspace table SELECT true

```text
creator_participant_id uuid NOT NULL
current_publication_id uuid
revision bigint NOT NULL
updated_at timestamp with time zone NOT NULL
```

### ccb_private.portfolio_publications

RLS true, forced false, workspace table SELECT true

```text
id uuid NOT NULL
creator_participant_id uuid NOT NULL
publication_revision bigint NOT NULL
published_at timestamp with time zone NOT NULL
draft_revision bigint NOT NULL
immutable_profile_snapshot jsonb NOT NULL
policy_version text NOT NULL
```

### ccb_private.professional_profiles

RLS true, forced false, workspace table SELECT true

```text
participant_id uuid NOT NULL
display_name text NOT NULL
description text NOT NULL
location text
revision bigint NOT NULL
updated_at timestamp with time zone NOT NULL
category text
professional_url text
```

### ccb_private.saved_creator_refs

RLS true, forced false, workspace table SELECT true

```text
owner_participant_id uuid NOT NULL
creator_participant_id uuid NOT NULL
created_at timestamp with time zone NOT NULL
```

### ccb_private.verified_media_associations

RLS true, forced false, workspace table SELECT false

```text
id uuid NOT NULL
account_id uuid NOT NULL
media_id uuid NOT NULL
collaboration_id uuid NOT NULL
deliverable_id uuid NOT NULL
submission_id uuid NOT NULL
publication_ref_id uuid NOT NULL
verification_receipt_id uuid NOT NULL
association_state text NOT NULL
verified_at timestamp with time zone NOT NULL
revoked_at timestamp with time zone
```

## Read policies

```json
[
  {
    "schemaname": "ccb_private",
    "tablename": "instagram_accounts",
    "policyname": "rt_analytics_select",
    "roles": "{ccb_analytics_runtime}",
    "qual": "true"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "instagram_accounts",
    "policyname": "rt_commercial_read",
    "roles": "{ccb_commercial_runtime}",
    "qual": "true"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "instagram_accounts",
    "policyname": "rt_workspace_read",
    "roles": "{ccb_workspace_runtime}",
    "qual": "ccb_private.is_current_member(creator_participant_id)"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "instagram_connections",
    "policyname": "rt_analytics_select",
    "roles": "{ccb_analytics_runtime}",
    "qual": "true"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "portfolio_disclosure_selections",
    "policyname": "portfolio_disclosure_selections_owner_read",
    "roles": "{authenticated}",
    "qual": "ccb_private.is_current_member(owner_id)"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "portfolio_disclosure_selections",
    "policyname": "rt_analytics_read",
    "roles": "{ccb_analytics_runtime}",
    "qual": "true"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "portfolio_disclosure_selections",
    "policyname": "rt_commercial_select",
    "roles": "{ccb_commercial_runtime}",
    "qual": "true"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "portfolio_disclosure_selections",
    "policyname": "rt_workspace_read",
    "roles": "{ccb_workspace_runtime}",
    "qual": "ccb_private.is_current_member(owner_id)"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "professional_profiles",
    "policyname": "professional_profiles_owner_read",
    "roles": "{authenticated}",
    "qual": "ccb_private.is_current_member(participant_id)"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "professional_profiles",
    "policyname": "rt_commercial_select",
    "roles": "{ccb_commercial_runtime}",
    "qual": "true"
  },
  {
    "schemaname": "ccb_private",
    "tablename": "professional_profiles",
    "policyname": "rt_workspace_read",
    "roles": "{ccb_workspace_runtime}",
    "qual": "ccb_private.is_current_member(participant_id)"
  }
]
```

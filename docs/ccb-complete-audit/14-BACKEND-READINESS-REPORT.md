# Backend readiness report

## Transition assessment

Typed records provide a useful domain sketch, but components directly import seed arrays and mutate a broad `ProfessionalDemoState`. Transition to PostgreSQL/Cloudflare is feasible with a service/repository boundary, but direct component coupling means a non-trivial adapter pass is required.

## Suggested entities to validate during design

CreatorProfile, BrandAccount, CreatorMetricSnapshot, MediaMetricSnapshot, AudienceSnapshot, Campaign, Application, Collaboration, Deliverable, Approval, Agreement, Quotation, Invoice, Payment, Expense, AvailabilityWindow, CreatorGoal, ContentExperiment, Portfolio, PortfolioEventSummary, Report, AuthorizationGrant, AdSimulation/AdResult, Notification, and AuditEvent. These are candidates only, not implemented schema.

## Missing contracts and controls

- API/repository interfaces and error/result types.
- Tenant ownership and row-level authorization.
- Version/conflict handling and idempotent payment recording.
- Status transition validation and audit records.
- Explicit metric source/period/fetchedAt/retention metadata.
- Background synchronization and retry boundaries.
- Public portfolio persistence and privacy allowlist.
- Event-based notification delivery.

## Meta feasibility and retention

No Meta API support is verified by this source audit. Instagram account insights, media insights, publishing, Ads reporting, authorization and partnership ads each require separate current documentation/permission review. No API calls were made. No endpoint or permission availability is asserted.

The 90-point generated daily chart and 90-day ad selector are not compatible with claiming 30-day detailed Instagram retention. Mark them as simulated previews or replace them with 30-day detail plus approved monthly summaries in future work. Financial and contractual records must not be deleted under Instagram metric retention rules.

## E01 shared platform extension

E01 production design inputs and reconciliation risks are documented in [the DA handoff](../ccb-engineering/E01-trust-access/PRODUCTION-HANDOFF.md). [E01 implementation](../ccb-engineering/E01-trust-access/README.md)


### E02 local implementation

The E02 handoff specifies canonical pair uniqueness, directional blocks, transaction ordering, restricted event delivery, indexed discovery and permission revocation. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

E03 defines pair uniqueness, message sequence and operation constraints, actor attribution, monotonic read positions, scoped report evidence, and transactional and Realtime boundaries. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

E04 requires unique opportunities to review by collaboration and party, verified completion evidence, transactionally coordinated publication, outbox delivery and audited future restriction. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

E05 requires deny-by-default case projections, typed reference integrity, audited evidence access, revision-checked enforcement transactions and E11 outbox routing. [Engineering package](../ccb-engineering/E05-moderation/README.md)


### E06 local implementation

E06 requires separate authenticated actual-view and owner-preview entry contracts over existing data. Shared field authorization applies before data leaves the server. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

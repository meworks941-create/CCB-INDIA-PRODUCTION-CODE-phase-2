# Security and privacy audit

## Prototype boundaries

The application has no authentication API, server authorization, database, token handling or private server data boundary. `DemoLogin` and role selection are simulations. Browser storage is user-editable and not account-isolated. A client-side Creator/Brand view split is not access control.

## Data exposure and risks

- Public portfolio/media-kit views are intended to expose profile and selected basic statistics. Confirm the public renderer uses a strict allowlist before adding sensitive data.
- Creator earnings, private notes, relationship notes and audience information must never be assumed protected by hiding a component.
- Local storage may persist business contact details, deal terms, notes and financial demo values on a shared device.
- External content links are seeded references; verify URL validation and safe link attributes for user-entered URLs before production.
- No permanent Instagram image/video storage is found in the composer copy. Local temporary preview behavior is described in the UI.

## Production requirements

Implement server-side authenticated sessions, row-level ownership/authorization, tenant-scoped brand and Creator data, input/schema validation, audit trails, rate limiting, CSRF/origin controls as applicable, secure OAuth token storage, consent/retention enforcement, and public-field allowlists. Use least privilege for Meta permissions. These are future backend requirements, not live vulnerabilities in an authenticated production service.

## C14 portfolio privacy update

The previous default-public portfolio behavior is superseded. New and unbound legacy profiles start unpublished with metrics private. Brand and print consumers receive only allowlisted projected values. On this local demo, storage may be edited by the browser user. Server role verification, tenant isolation, cache revocation, and protection of copies outside CCB remain production concerns. See [C14 privacy policy](../ccb-engineering/C14-portfolio/README.md).

## E01 shared platform extension

E01 adds local checks and exercises the demo reviewer session, scope and revocation. The DA handoff specifies the production RLS, server-only records, transaction boundaries, provider verification and retention work. [E01 implementation](../ccb-engineering/E01-trust-access/README.md)


### E02 local implementation

Pair authorization gates direct profile and media-kit reads for authenticated viewers. Block events stay internal. Anonymous published content follows existing C14 rules. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

E03 validates plain text and explicit HTTP(S) links. It filters blocked, inactive and cross-tenant actors before message projection and excludes bodies from generic event metadata. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

Pending stars and text are visible to the reviewing party only. Blocked review details and ordinary profiles are excluded without altering the completed business record. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

E05 records selected case evidence only. Reviewers require a current demo Admin principal and audited case access. Reporter and enforcement-notice projections exclude unrelated case fields. [Engineering package](../ccb-engineering/E05-moderation/README.md)


### E06 local implementation

Hypothetical E06 preview state carries no Brand actor or mutation credential. Publication and current consent still gate serialized profile fields. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

### E07 commercial access

Commercial entitlement composes with ownership, membership, C14 disclosure, blocks and moderation. Authenticated server checks and revisioned transactions are required for release. [Production handoff](../ccb-engineering/E07-entitlements/PRODUCTION-HANDOFF.md)


### E08 · Subscription payments

The local release verifies the signed raw body before schema parsing, rechecks current ownership, keeps provider secrets outside the client and isolates commercial release from simulator receipts. Production requires authenticated server sessions, restricted durable financial evidence and a transaction covering coverage and outbox publication. [Security and transaction handoff](../ccb-engineering/E08-billing/PRODUCTION-HANDOFF.md)

## E12 participant boundary

Typed pairs, membership checks, current blocks and active restrictions constrain social access. Agent and Creator-peer views use narrow professional cards. Brand-specific C14 releases retain their original recipient scope. [E12 handoff](../ccb-engineering/E12-participants/PRODUCTION-HANDOFF.md)

## E09 campaign financial authorization

Campaign obligations bind immutable accepted agreement, payer organization and Creator beneficiary. Financial access rechecks current identity and membership independently of subscription tier and social access. Cashfree order and webhook handling stays in server modules. Processor logs and financial events exclude raw provider and banking data. [E09 production handoff](../ccb-engineering/E09-campaign-payments/PRODUCTION-HANDOFF.md)

## E10 finance boundary

Finance uses explicit scoped grants and separate maker, checker and operator identities. Customer history is filtered by immutable owner or Creator beneficiary and current authority. Exports use a bounded, audited and formula-safe projection. [Finance handoff](../ccb-engineering/E10-financial-admin/PRODUCTION-HANDOFF.md)

## E11 notification access and data minimization

The local projection revalidates source state, typed participant, current identity, organization membership, entitlements and appropriate moderation conditions on read and navigation. Pending reviews, message text, private planner data, reporter details and provider payloads remain in their respective source boundaries. E08/E09 projection IDs omit native provider-reference inputs. Demo operator access exposes bounded failure categories, sanitized references and fictional replay. Production authentication, database policies, transport consent, private Realtime and operational controls remain pending. [E11 handoff](../ccb-engineering/E11-notifications/PRODUCTION-HANDOFF.md)


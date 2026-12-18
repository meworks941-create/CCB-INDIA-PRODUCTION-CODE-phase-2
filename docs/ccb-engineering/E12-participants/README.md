# E12 · Agent workspace and multi-participant networking

The [Brand and Agent parity correction](AGENT-BRAND-PARITY.md) records the current release scope, shared components, authorization checks and paired desktop and mobile screenshots.
The [account entry correction](../account-entry/README.md) documents the shared sign-in layout, the account switcher and Creator networking in the main workspace.

E12 runs inside the Creator–Brand application. Open **Demo accounts → Agent registration and sign-in**, register Meridian Talent Studio with the fictional credentials shown on the form, then sign in on the same browser origin. The commercial shell resolves the session’s immutable organization membership. The independent peer fixture enters through **Creator peer workspace**. Both share the existing connection, conversation, review, moderation and billing repositories.

## Capability and verification register

The final local run passed 722 workspace tests, 76 development Chromium checks and 74 optimized-build Chromium checks. Both browser runs exercised desktop and mobile. The controlled optimized build passed with TypeScript and route generation. [Run details and screenshots](VERIFICATION.md)

| ID | Implemented contract | Evidence |
|---|---|---|
| A01 | User, participant type and participant ID identify the acting party. An organization membership authorizes an individual user. | Typed-key collision, impersonation and membership tests in `tests/participants.test.mjs` |
| A02 | Separate registration and sign-in bind the controlled account to its directory identity. | Onboarding test and Chromium form |
| A03 | Registration, verified email, active identity, current eligibility and membership are independent of plan status. | Onboarding, E01 policy and E07 tests |
| A04 | Professional projection carries type, ID, display name, description and location. Empty location means unspecified. | Allowlist test and networking profile |
| A05 | Agent uses the shared commercial navigation, components and domain services. | Route parity test and Chromium |
| A06 | Retained commercial surfaces use the same feature IDs and calculation engines. | Parity table below and registry equality test |
| A07 | Owned campaign ID and org membership scope commercial operations. Agent tools have separate storage from other commercial workspaces. | Foreign execution projection denial and Agent draft |
| A08 | Canonical typed policy evaluates pair eligibility before checking state. | Four allowed pair families, prohibited pair and identity tests |
| A09 | Canonical pair ordering preserves the established Creator–Brand address. Extended keys encode both endpoint types. | Two-way and replay tests |
| A10 | Request, decline, withdraw, accept and remove reuse revision, attempt and operation checks. | Four lifecycle tests |
| A11 | Each endpoint controls its own block. Unblock leaves the relationship disconnected. | Independent reverse block and stale send tests |
| A12 | Peer discovery, narrow profile and incoming requests use the shared network UI. | Peer lifecycle and disclosure tests |
| A13 | Agent–Brand connection grants a social profile and connected messaging. | Agent–Brand lifecycle and foreign resource denial |
| A14 | Agent discovery uses labeled marketplace fixtures and a professional Creator card. | Projection tests |
| A15 | The professional card service checks relationship access and moderation before release. | Blocked and restricted projection tests |
| A16 | Brand-specific C14 releases cannot authorize Agent views, even with Pro. | Brand projection rejects Agent and peer contexts |
| A17 | E03 retains the same message model, validation and history for new eligible pairs. | Conversation encode/decode and two-way send tests |
| A18 | Send revalidates membership, connection and blocks. Per-member read state uses a typed actor key. | Stale send, unauthorized reader and unread tests |
| A19 | An independently owned, completed Agent agreement authorizes mutual reviews by its parties. | Agreement, exact-version approval, completion and review test |
| A20 | Existing E05 intake, restricted evidence, moderation and reviewer controls recognize Agent targets. | E05 regression suite and E12 verification |
| A21 | Owner preview offers an additional Agent professional card alongside E06 Brand preview. | Same card lookup as the real view, independent session and owner checks |
| A22 | Agent Free/Pro allocations are independent version-controlled Boolean rows. | Parity test checks registered pages and allocation object independence |
| A23 | Agent subscriptions reuse E08 ledger, verified funding, deduplication, renewal and expiry. | E12 simulated billing and management-authority tests |
| A24 | Subscription owner and campaign owner are distinct contracts. E09 can join participant and organization IDs when financial responsibility is approved. | Ownership and release-gate tests, production handoff |
| A25 | Shared journal events record actor, canonical target, revision, recipient where permitted and stable deduplication identity. | Lifecycle, message and E05/E08 event tests |
| A26 | Existing Creator–Brand keys, decoders and stores remain usable. | Legacy round trip plus baseline suite |
| A27 | Typed map lookups back relationship, membership, professional and conversation retrieval. Discovery evaluates candidate eligibility individually. | Repeated local benchmark |
| A28 | Production handoff covers authenticated data sources, transaction ordering and integrity. | [DA01–DA10 handoff](PRODUCTION-HANDOFF.md) |

## Commercial functionality parity

| Increment | Agent consumer | Reused behavior and evidence boundary |
|---|---|---|
| B01 | Overview | Dashboard projects owned campaigns, decisions, applications and saved creators. |
| B02 | Discover Creators | Indexed advanced search over eligible fictional listings. Private C14 analytical releases exclude Agents. |
| B03 | Recommended Creators | Campaign brief, candidate preparation, fit scoring, missing evidence and explanations. |
| B04 | Creator Comparison | Same comparison directory, four-person comparison and metric eligibility rules. |
| B05 | Creator Evaluation | Shared measurement and reliability engine, restricted to eligible evidence and the organization's delivery history. |
| B06 | Saved Creators | Saved membership, named lists, bulk operations and comparison entry points under the commercial owner. |
| B07 | Campaigns | Draft, validation, publication and transitions check commercial ownership. |
| B08 | Campaign Planner | Shared budget, currency, offer, coverage and planning constraints. |
| B09 | Applications | Owned campaign review, eligibility, shortlist and selection checks. |
| B10 | Collaborations | Invitations, offer revisions, explicit acceptance and agreement authority. |
| B11 | Collaborations and Content Approvals | Versioned deliverables, revision, approval, publication references and completion. Campaign analytics consume available evidence. |

Additional retained surfaces include Content Studio, Calendar, Drafts, collaboration management, notes, reporting, settings and subscription. The registration catalog lives in `lib/entitlements/catalog.ts`. The [release scope](../RELEASE-SCOPE.md) defers publishing history and advertising. The parity report links the evidence for released navigation, views and workflows.

## Relationship and disclosure policy

| Participants | Connect | Message after acceptance | Professional and analytical disclosure |
|---|---|---|---|
| Creator–Brand | Yes | Yes | Existing E02/E06 projection and Creator-controlled C14 release |
| Creator–Creator | Yes | Disabled by provisional policy | Public professional fields and permitted reputation |
| Agent–Creator | Yes | Yes | Narrow professional fields, explicitly fictional discovery metrics, independently owned commercial records |
| Agent–Brand | Yes | Yes | Professional fields and permitted reputation |
| Brand–Brand, Agent–Agent, self | Denied | Denied | No social access |

Blocking removes ordinary discovery and messaging. Moderation can restrict social access independently. Accepted obligations use separate agreement authority. An Agent connection grants no representation rights. Professional cards omit contact data, budgets, unpublished campaigns, lists, notes, private C08/C09/C17/C18 intelligence and C14 analytics. There is no migration of Brand consent into Agent consent.

## Persistence and events

The local E02 journal retains its original key. Version 1 records keep the two legacy slot names and the original JSON pair key. Version 2 records add the two endpoint types to the canonical address. Sender and directional-block fields refer to positions in that pair. Conversation IDs reuse the relationship key; history and read state stay in E03. A new typed address cannot alias a legacy address. Case and event consumers must use the canonical target to disambiguate participant-local IDs. Organization identity on a peer-to-peer event is empty. Each browser fixture is development evidence only. These stores are accessible to a person controlling that browser.

## Verification artifacts

Run `node --test tests/*.test.mjs`, `node scripts/benchmark-participants.mjs` and `node scripts/verify-participants-browser.mjs` from the project. Chromium uses the existing harness and `CCB_BRAND_DASHBOARD_URL`. Set `NEXT_PUBLIC_CCB_E07_FIXTURE=controlled` for both optimized build and start. The development run additionally exercises the development-only reviewer workspace.

[Measured benchmark samples](verification/benchmarks.json) · [Verification results](VERIFICATION.md) · [Production integration](PRODUCTION-HANDOFF.md)

## Owner decisions

Production Agent identity verification, individual versus agency onboarding, Agent-peer networking, Creator-peer messaging, final disclosure and consent, prices and allocations, delegated representation, campaign payment responsibility and commissions remain open. The local fixture represents one independent agency. Subscription simulation uses E08 with the existing pinned Cashfree schema. Merchant certification and release approval remain pending.

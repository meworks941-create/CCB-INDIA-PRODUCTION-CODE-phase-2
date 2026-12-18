# E01 · Brand verification, access requests and Admin foundation

The Brand entry is available at `/brand-access` from the workspace account menu and sign-in screen. It classifies a business email before sign-in. The applicant can submit an individual request, answer a reviewer, withdraw, check a decision and enter the approved organization. Existing FinEdge India and UrbanLeaf Studio accounts keep their campaign tenant IDs and dashboard. New fixture organizations have a tenant-scoped campaign home. Creator, Brand and demo Admin share the same E01 request repository on one browser origin.

Open **Demo Admin workspace** from the workspace account menu or sign-in screen. The development-only route at `/demo-admin` hosts **Trust & Access**. Its fictional reviewer sign-in has a separate tab session from the Creator and Brand accounts. The review adapter resolves that session before each read and after acquiring the shared write lock. The prior local route redirects to the new workspace. E05 moderation and E10 financial administration will extend this workspace in future increments.

[Verification and screenshots](verification/VERIFICATION.md) · [Benchmarks](verification/BENCHMARKS.md) · [Production handoff](PRODUCTION-HANDOFF.md) · [Shared roadmap](../SHARED-EXTENSION-ROADMAP.md)

## Capability inventory

| ID | Implementation and behavior |
| --- | --- |
| A01 | Typed auth identity, optional Creator profile reference, organization and membership, namespaced Admin identity. Public identifiers and editable applicant business labels grant no access. Existing campaign owner IDs and creator-owner are reused. |
| A02 | Creator entry uses the existing role/profile; Brand requires current identity, active account/tenant/membership, verified matching email and scoped domain evidence or individual grant. |
| A03 | One parser trims enclosing whitespace, preserves local-part case/dots/plus aliases, normalizes domain case and supported IDNs, rejects unsafe punctuation, controls, compatibility spoofing, empty labels and numerical addresses. |
| A04 | Versioned exact consumer and candidate sets, disposable domains and descendants, unknown default, invalid address and separately computed individual exception. Positive domain matches never inherit to subdomains. |
| A05 | Separate ownership, business proof, exception and application outcomes. A request can precede email verification. Approval binds current verified email to the submitted address. |
| A06 | Per-user/tenant membership with owner/member role. Fixtures include two users in one pending tenant and two owners on one domain in different tenants. Workspace reads resolve the exact organization. |
| A07 | Brand entry, classification explanation, fixture sign-in, separate status and workspace progression. Shared identity-provider boundary for future password and OAuth adapters. |
| A08 | Name, business, email, phone, industry, country, state, city, optional HTTPS reference, description, reason and consent. All validated on the command path. Fictional form example still requires explicit consent. |
| A09 | Stable request ID, snapshots, verified email reference, UTC timestamps and revision. All allowed transitions are enumerated below. |
| A10 | Actor-scoped operation identity binds normalized payload and expected revision. Active subject/tenant duplicate constraint. Eligible later applications receive fresh IDs. |
| A11 | Owner-only status and chronological public explanations. Private review notes, reviewer IDs and other applicants are omitted from the applicant projection. |
| A12 | The local demo Admin shell hosts the Trust & Access section. Name/business search, status filter, capped pagination, pending/completed counts, separately loaded detail, review history and actions. |
| A13 | Current reviewer authorization, no self-approval, confirm consequential decisions, applicant explanation and separate private note, immutable revision events. |
| A14 | Exception references source request, subject, organization, verified email and grant revision. Each access evaluates current validity independently of the original approval. |
| A15 | Revocation invalidates current exception. Account/membership suspension, email change and wrong tenant deny reads independently. Storage events and focus refresh local views. |
| A16 | Typed eligibility decisions from the centralized policy; service operations enforce ownership and actor permission before read/write. The workspace projection invokes authorization before evaluating its private data loader. |
| A17 | Requested, more information, approved, rejected and revoked events carry a stable aggregate/revision identity, actor, recipient, organization and timestamp. Notes/contact fields never enter event context. |
| A18 | Directory, identity provider, evidence provider and repository contracts separate policy and workflow from UI/storage. The production handoff covers RLS, receipts, durable events, rollout and privacy. |

## Verification states and email policy

The parser supports practical unquoted ASCII mailboxes and IDN domain labels through the URL host implementation. Mailbox internationalization and quoted local parts require explicit future provider support. Version 1 classifies common consumer providers and known disposable providers from maintained sets. Candidate domains are fictional. A deceptive suffix such as gmail.com.other.example is unknown. The trusted directory supplies separate evidence keyed to the exact tenant and ASCII host. No network verification or business-ownership claim follows from parsing.

Two active owners can share a domain without sharing data. A verified email without membership or proof remains ineligible. An individual grant can enable a consumer address for one organization; its separate business-proof state remains pending. Revocation of one exception leaves other independent eligible evidence subject to its own validation. Account suspension and membership removal deny access regardless of past decisions.

## Lifecycle

| Current state | Permitted next states | Actor and effect |
| --- | --- | --- |
| New | Submitted → pending review | Applicant submission commits both audit revisions and one requested event. |
| Submitted | Pending review, withdrawn | Normally queued atomically at submission. |
| Pending review | Under review, withdrawn | Admin begins review or owner withdraws. |
| Under review | Additional information required, approved, rejected, withdrawn | Admin records a reason and may record a private note. Owner may withdraw. |
| Additional information required | Pending review, withdrawn | Owner supplies the response or withdraws. A reviewer begins a fresh review of the response. |
| Approved | Revoked | Authorized Admin records a reason and invalidates the grant. |
| Rejected, withdrawn, revoked | Terminal | A fresh application is a separate record. |

The local request form supports Indian states/territories, Singapore regions and UK constituent countries. City is bounded text. Website/profile URLs are optional, never fetched, and must use public-looking HTTPS hosts without credentials, query strings or fragments. Local validation cannot determine a host’s actual DNS or ownership. File uploads and provider credentials are outside the form.

## Persistence and engineering review

The repository stores a narrow versioned index plus immutable per-revision detail objects. It publishes a new detail before replacing the manifest, which is the local commit point. A manifest write failure leaves the prior request, grant, history and events available. An interrupted write may leave an unreferenced detail object. A same-origin Web Lock serializes cooperating tabs. Applicant and reviewer sessions use separate session storage keys. Grants, notes and requests use one shared local storage repository. A person controlling the browser can inspect or alter that storage. Production authorization and staff confidentiality require the server and row/column controls in the handoff.

Warm membership, duplicate and receipt reads use maps. A cold index reads summaries/receipt metadata and sorts summaries; search scans narrow rows and slices one bounded page. Counts reuse the status histogram. A detail read incurs the selected request's history size only. Commits rewrite the manifest and the affected detail. Large production data sets require transactional indexed storage and cursor queries. Local preparation, lookup and projection measurements are recorded separately.

## Changed-file inventory

Paths below are relative to the Creator–Brand application. The reviewer shell owns sign-in, the review component consumes a typed source, and the local adapter connects that source to the existing request service and repository.

- Workspace domain: `lib/trust-access/{policy,verification,fixtures,requests,repository,browser,admin-browser,workspace}.ts`.
- Workspace UI and routes: `components/trust-access/{applicant,demo-admin-workspace,review,shared}.tsx`, `components/trust-access/access.module.css`, `app/brand-access/page.tsx`, `app/demo-admin/page.tsx`, `app/zadmin/trust-access/page.tsx` (local redirect), `components/ccb/{ccb-app,demo-login}.tsx`.
- Existing website/Admin application (`../ccb-india-main`): `app/brand-access/page.tsx`, `app/demo-admin/page.tsx`, `app/zadmin/trust-access/page.tsx` (local redirect), `app/api/zadmin/session/heartbeat/route.ts`, `zadmin/components/{admin-console,trust-access-section}.tsx`, `zadmin/lib/catalog.ts`, `components/auth/auth-form.tsx` (development Brand entry link). The heartbeat includes the validated Admin identity to detect an account switch before a local decision.
- Verification: `tests/{trust-access,trust-verification,trust-recovery}.test.mjs`, `scripts/{verify-trust-access-browser,benchmark-trust-access}.mjs`; measurement and screenshot files in `verification/`.
- Engineering records: this package, master progress, shared extension roadmap, shared/Brand functionality, dependencies, algorithm and verification inventories. The Creator–Brand project has no usable Git metadata, so this inventory comes from observed edits. A scoped Git comparison in the separate website checkout confirmed that the E01-only edits and files were restored and the worktree was clean.



## Boundary correction

A scoped Git comparison identified E01-only edits to the separate website's Creator auth form, Admin heartbeat, Admin navigation catalog and Admin console. Those four files were restored to their checked-in contents. The three E01-only website files for Brand access, Trust & Access and its console section were removed. The Creator?Brand app's prior cross-checkout fixture and verifier were retired in favor of the single-origin Chromium flow. The website checkout was clean after restoration.

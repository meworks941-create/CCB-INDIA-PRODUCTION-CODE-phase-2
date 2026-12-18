# C13 — Collaboration Management and Creator Availability

**Scope:** CR17 and CR18. **Status:** implementation complete; independent review pending. C13 is not formally accepted.

## Delivery summary

C13 adds a creator-owned collaboration workflow and creator availability/capacity view. It reuses the existing `CollaborationRecord` in professional state, accepted C12 applications, the C11 content records by reference, the existing Creator calendar, and the approved CCB presentation components. It adds no media upload, brand dashboard redesign, Meta/Supabase connection, production authorization, or new dependency.

The collaboration screen keeps internal CCB-originated work distinct from creator-entered external work. Internal records are created only from accepted applications, and acceptance alone leaves scope, dates, and deliverables unconfirmed. External records are marked as manually managed and creator-reported. Creator-entered amounts and notes remain local demonstration data.

## Architecture and responsibilities

| Module | Responsibility |
| --- | --- |
| `lib/collaborations/contracts.ts` | Typed workflow, deliverable, submission, availability, commitment, conflict, progress, capacity, and result contracts. |
| `lib/collaborations/scheduling.ts` | Pure date/time normalization, availability resolution (A01), conflict detection (A02), and workload/capacity assessment (A03). |
| `lib/collaborations/workflow.ts` | Lifecycle and actor rules (A07), scheduling operations, deadline priority (A04), progress (A05), dependency graph validation (A06), submission/review/publication, and accepted-application adapter. |
| `lib/collaborations/calendar.ts` | Derives calendar entries from C13 records with confirmed scope; it does not persist a duplicate event collection. |
| `lib/collaborations/persistence.ts` | Validates and recovers optional C13 metadata and availability in existing professional demo state; synchronizes accepted applications idempotently. |
| `components/ccb/collaboration-workspace.tsx` | Creator-facing collaboration, deliverable, availability, conflict, deadline, and capacity interactions. |
| `components/ccb/collaboration-workspace.module.css` | C13-specific layout using the approved shared CCB visual language. |
| `components/ccb/workspace-pages.tsx`, `ccb-app.tsx`, `creator-business-workspace.tsx` | Creator navigation, shared-state wiring, calendar and legacy deal integration; the brand workspace receives no C13 private exception/reason data. |

Domain rules are kept outside React and browser storage. Workflow operations are immutable, validate before mutation, use caller-supplied operation IDs, and keep a deterministic event history. Persistence can be replaced behind the existing state boundary without changing the statistical/scheduling functions. There is no database transaction or multi-tab compare-and-swap guarantee in this local-storage demonstration.

## Workflow and ownership rules

Collaboration states are `awaiting-agreement → confirmed → in-progress → completed`, with cancellation allowed from active states. Completed and cancelled records are terminal. Confirmation requires creator-confirmed scope and, for internal work, an eligible accepted application status. A C12 application becoming accepted does not populate agreement dates or deliverables.

Deliverables have independent states: pending, in progress, submitted, changes requested, resubmitted, approved, completed, published, or cancelled. Required approval and publication conditions are enforced by transition validators. Internal review actions require the related brand actor at the domain boundary. The existing Brand application review path calls that service when the brand marks the submitted application approved or requests a revision; C13 adds no separate Brand approval button. External feedback/review is owner-recorded and labelled manual. Valid HTTP(S) references are stored as text only; `javascript:` and `data:` URLs are rejected; C13 never fetches the submitted URL or stores image/video bytes. Duplicate operations and duplicate unchanged submissions are rejected while revision history is retained.

Creator ownership is checked at workflow boundaries and on restore. Brand identity is scoped to internal records. Scope removal for internal work requires both existing collaboration actors; external scope removal is owner-confirmed. Browser-side role checks improve the demonstration workflow but are not production authorization.

## Algorithm contracts and policy

| Algorithm | Implemented behavior | Consumer / fixture evidence | Data limitation |
| --- | --- | --- | --- |
| A01 Availability resolution | Resolves date overrides before recurring availability; preserves unknown when configuration is insufficient; combines explicit unavailability and scheduled commitments, expands configured buffers, and subtracts the union of blocked intervals once. Timed ranges use timezone-aware local boundaries and half-open intervals. | Creator availability view; `resolveAvailability` cases include partial/unknown/unavailable, overlapping blocks, owner filtering, weekly and overnight intervals. | Only creator-declared local settings and recorded commitments are known. Day-only settings cannot produce exact free minutes. |
| A02 Scheduling conflict detection | Detects invalid/duplicate IDs, confirmed/tentative overlaps, explicit unavailability, work outside configured hours, after-deadline work, proposed conflicts, and dependency ordering. Adjacent intervals do not overlap. Deadline checking works even when availability is unconfigured. | Schedule preview and persisted schedule; controlled overlap, buffer, date, deadline, dependency, and terminal-record cases. | Conflict detection is advisory and never edits or cancels records. No external calendar feed exists. |
| A03 Workload and capacity | Sums valid scheduled allocations or time falling in the requested local interval; separates confirmed and tentative minutes, estimates, and unknown effort. Reports configured day/week limits, remaining/overload, and concurrency independently. Weekly results use local Monday–Sunday buckets; a multiweek summary selects the busiest bucket. A zero capacity has no percentage (null), while overload remains calculable. | Capacity panel; numeric fixture totals, zero/missing limits, duplicate IDs, foreign owner, terminal commitments, unscheduled effort, and week rollover. | Unscheduled estimates stay separate and are not spread over dates. Unknown effort is never treated as zero. |
| A04 Deadline prioritization | Ranks actionable creator work, then urgency, date, collaboration ID, and deliverable ID deterministically; review waits and blocked prerequisites are not actionable; terminal work is omitted. Block state is keyed by collaboration plus deliverable ID so local identifiers cannot leak between records. Dates are interpreted in the supplied timezone. | Deadline list; overdue/today/tie/blocked/review/no-date, duplicate local IDs across collaborations, and owner-scope fixtures. | No predictive probability or deadline-risk score is inferred. |
| A05 Collaboration progress | `requiredCompleted / requiredTotal × 100`; optional work is reported separately. Approval-required work completes only on approval/completion/publication as permitted; publication-required work completes only when published. Valid mutually confirmed scope removal leaves the denominator; incomplete required scope does not. | Collaboration overview and completion guard; numerical required-vs-optional and publication-pending fixture. | Progress is deliverable completion, not content performance or contractual acceptance. With no required scope, percent is null/unassessable. |
| A06 Dependency validation | Validates identifiers, missing/self/duplicate/cross-collaboration edges, prerequisite state, and schedule order; Tarjan strongly connected components identify cycles, and deterministic traversal emits a stable order. Adjacency is appended in place and planned interval extents are computed once per vertex; graph validation is O(V + E) plus the interval scan and diagnostic output. | Add/submit validation, deadline blocked state, and end-to-end fixture; tests cover a 500-node chain, 1,000-edge fan-out, and malformed/cyclic graphs. | Dependencies are collaboration-local; this does not model external project systems. |
| A07 Lifecycle and authorization | Central transition validators enforce state graph, actor ownership, accepted application status, confirmed scope, required deliverables, review/publication policy, and idempotency before updates. Availability updates are creator-owned and reject contradictory date exceptions and invalid ranges. | All Creator operations; unauthorized actor, invalid jump, terminal, invalid time/URL, scope, duplicate operation, and persistence recovery fixtures. | Local actor identity is passed by the demo shell and can be forged by a client; server-side authorization remains deferred. |

Time intervals are represented as instants with explicit offsets. Date-only deadlines are compared in the relevant local timezone. Date ranges are validated and capped at 366 local dates. No missing dates or historical work periods are fabricated.

## C12 and calendar integration

`syncAcceptedApplication` maps only accepted applications for the current creator into a stable internal collaboration ID, links application/opportunity/brand/campaign references where available, and updates that record on repeated synchronization. New records start `awaiting-agreement` with empty dates and deliverables. C12 matching, evidence scoring, and application decisions are not changed.

The existing Creator calendar derives start/end, deliverable deadline, and scheduled work events from scope-confirmed C13 records. C13 events are not duplicated in content storage. The Brand workspace does not receive C13 records or private availability exceptions/reasons. Existing C11 publishing is referenced by URL/content ID only and remains a separate workflow.

## Persistence, privacy, and security boundary

C13 state is browser-local in the existing professional state. Restore validation drops malformed optional workflow metadata without dropping a valid legacy deal, filters cross-owner workflow records, validates date/time/URL/enumerated fields, and synchronizes accepted application records idempotently. Submission/revision and workflow histories are retained as business records; the 60-day analytics retention policy is not applied to them. LocalStorage history size can therefore grow with continued use, and a future server migration should define archival/retention and transactional append rules. No auth tokens, provider requests, permanent media, or live Meta validation are added.

The current owner and actor checks are domain/UI safeguards for a single-user demonstration. They do not protect localStorage from browser users, provide tenant isolation on a server, or substitute for authentication, server-side authorization, RLS, concurrency control, migrations, or audit retention. Browser tab races are not transactionally resolved.

## UI and visual system

The Creator module uses the existing CCB workspace/navigation and `components/ccb/insight-kit.tsx` primitives, with C13-specific styles rather than a new design system. It presents collaboration status, next actions, deadlines, deliverable progress, configuration, conflict preview, and capacity in focused sections. Financial indicators are explicitly creator-reported/demo and not verified settlement data. Screenshot-based desktop/mobile review could not be performed because the browser access host was unavailable and the only Chrome window was minimized; visual conformance is based on source review and remains unverified at runtime.

## Verification evidence (2026-12-09, local time)

- Focused C13: `node --test tests/collaborations.test.mjs` — 21 passed, 0 failed.
- Full suite: `node --test tests/*.test.mjs` — 271 passed, 0 failed (250 prior tests plus 21 C13 tests).
- TypeScript: `node node_modules/typescript/bin/tsc --noEmit --pretty false` — exit 0, no diagnostics.
- Development server: existing server at `http://localhost:3000` compiled C13 pages; `Invoke-WebRequest http://localhost:3000` returned HTTP 200. This verifies a response, not Creator/Brand browser interactions or hydration.
- Production build: `node node_modules/next/dist/bin/next build` attempted once and failed because the restricted environment could not fetch the existing Geist and Geist Mono fonts from `fonts.googleapis.com` in `app/layout.tsx`. The global font setup was left unchanged as directed. No build success is claimed.
- Browser verification: unavailable; browser access host reported unavailable and Chrome was minimized. Workspace navigation, form interaction, reload persistence, and desktop/mobile screenshots remain unverified.
- Node direct-TS test invocation prints a `MODULE_TYPELESS_PACKAGE_JSON` warning for existing project imports. The root module format was not changed because doing so would affect the entire app.
- No performance benchmark was rerun; C13 graph coverage includes a 500-node controlled chain.

## Previous-module protection and limits

No C01–C12 algorithm engine/formula or C08 implementation was changed. C13 adds only integration/state fields required for collaboration/calendar rendering. The 250-test previous baseline remains passing within the 271-test full suite. Existing test assertions were not removed or weakened; new fixture setup now aligns each commitment to its owning collaboration record.

Remaining limitations are environmental or production-boundary items, not omitted C13 algorithms: no browser-access host for interaction/screenshots; Google Fonts network failure blocked production build; no real collaboration/availability account data; no backend authentication, database transactions, RLS, server authorization, production concurrency, external calendar, or live Meta verification. C13 implementation status remains **complete, independent review pending; not accepted**.

# C12 — Opportunity Discovery, Intelligence and Applications

**Scope:** CR14 Opportunity Discovery, CR15 Opportunity Intelligence, CR16 Application Management  
**Status:** Implemented in the local demonstration workspace; provisional review pending. C12 is not accepted.

## Product flow and reused functionality

The existing Creator **Brand Opportunities / Campaigns** route now uses the existing marketplace campaign records and application store. It is not a second marketplace. The existing Creator **My Applications** route remains the application history view. The Brand workspace continues to manage its campaign records and application decisions through the established workflow.

The available source is `initialCampaigns` in `lib/ccb-data.ts`, combined with the current shared demo state. These are demonstration listings, not live or published opportunities from real brands. Creator discovery is available from both established Creator navigation entries. Open listings are shown for new applications; closed, draft, active, completed and expired listings are not offered as actionable opportunities. Historical applications retain their campaign reference if a listing closes or disappears.

## CR14 — Discovery

- Normalized, case-insensitive search covers title, brand, category, required formats, description and city. Category, city, format and saved-only filters combine predictably; empty search is unfiltered, and invalid selector values are ignored safely.
- The existing campaign contract is reused. Cards and details identify the brand, title, category, city, formats, deadline and any available campaign objective, audience focus, dates, guidelines and deliverables.
- The contract has a total campaign budget and creator-slot count, not creator compensation. The UI calls these out separately and shows creator compensation as unspecified; it never divides total budget into an asserted creator fee. The application form asks for a creator-proposed fee.
- City is displayed with remote terms marked unspecified. No remote filter or eligibility exclusion is inferred because the canonical campaign type has no remote rule.
- Saved opportunity identifiers reuse `ProfessionalDemoState.savedOpportunityIds`. Recommendations, open listings, current application state, details and My Applications are presented within the existing Creator workflow. No fake brand logos or stored creator media were added.
- Demonstration state and every application action are explicitly described as local and non-transmitting.

## CR15 — Compatibility and ranking

`lib/opportunity-intelligence.ts` implements deterministic eligibility, compatibility scoring and ranking; `lib/opportunity-factors.ts` contains the seven independently testable factor calculators and their result contract. This is a product heuristic, not a selection or success probability. The centralized weights remain category 0.25, skills/formats 0.20, audience 0.15, performance 0.15, location 0.10, language 0.10 and budget 0.05. Each known factor is scored in [0, 1]; confirmed mandatory mismatches contribute zero, unavailable evidence reduces weighted coverage, and non-applicable factors are excluded. Empty evidence returns unavailable rather than a perfect score. Strong-match still requires a score of at least 80%, coverage of at least 60%, two known factors and confirmed eligibility.

`lib/opportunity-contracts.ts` defines backward-compatible optional campaign criteria and account-bound creator evidence. The local campaign restore boundary normalizes these fields and drops a malformed criteria record rather than silently treating it as compatible. `lib/opportunity-adapters.ts` projects validated C02 follower audience shares, dated C01 follower snapshots, and current C03 account-level reach and interactions-per-reach values. The growth adapter requires an account-bound source envelope because C01's result does not itself carry an account identifier.

| Factor | Calculation and evidence behavior | Real account evidence in this workspace |
|---|---|---|
| Content category (25%) | Normalized exact set match; structured required/preferred criteria; required mismatch is ineligible and scores zero. | Existing creator category only; structured campaign criteria remain optional. |
| Skills and format (20%) | Required and preferred set coverage; declared supported formats can verify capability. Saved format preferences can inform direction but never verify hard delivery requirements. | No skills or supported-format evidence is populated on the demonstration creator. |
| Audience (15%) | Country, city and age follower shares; required minimum-share thresholds; incomplete reports do not treat absent categories as zero; fresh data is limited to 60 days. | C02 adapter implemented. No measured match dataset is loaded into the demonstration creator. |
| Performance (15%) | Dated follower minimums plus exact-window reach and interactions-per-reach thresholds; checks account, provenance, dates, window, paid scope and freshness. | C01/C03 adapters implemented. The Wealthcrafter 1,794-follower snapshot has no date and is never used as performance evidence. |
| Location and remote eligibility (10%) | City/state/country match plus explicit remote or on-site creator capability. Remote-allowed alone is non-applicable; missing required evidence is unconfirmed. | Existing city is available; country and remote/on-site capability are optional evidence fields and are not populated. |
| Language (10%) | Exact normalized matching; supports required any/all semantics and preferred values; known mandatory mismatch is ineligible. | Existing primary language only; additional languages are optional account-bound evidence. |
| Budget (5%) | Compares only per-creator or per-deliverable ranges with the same currency and basis; finite overlap is prorated against the offer range. Open-ended comparisons that cannot be scored remain unknown. | Creator preference and per-creator campaign offer fields are optional and not populated. Total campaign budget is never divided into an assumed creator fee. |

All seven factors are exercised by controlled, explicitly simulated fixtures through the same `evaluateOpportunity` engine used by Creator matching. These fixtures verify algorithms; they are not customer results. Simulated analytics require explicit opt-in, are not mixed with measured analytics, and remain account-bound. No historical audience or performance observations are manufactured for Wealthcrafter. Opportunities with missing or invalid deadlines remain visible only as unconfirmed and cannot accept applications. Ranking retains eligibility, score, evidence coverage, valid deadline and stable campaign-identifier ordering; duplicate IDs are suppressed. No external service, vector database, embedding, runtime LLM, new analytics request, recommendation dependency or UI redesign was added.

## CR16 — Application management

- The detail drawer exposes listing terms and uncertainty before submission. Submission requires a separate review, a valid proposed whole-number fee and acknowledgement of unconfirmed listing information. Opening a listing never submits an application.
- `lib/opportunity-applications.ts` rechecks the current campaign ID, open status, strict calendar deadline, fee range and creator/campaign duplicate before constructing a stable logical application ID. Ordinary repeated submissions are also guarded while the state update is pending. The stored payload contains only the existing application fields and the creator's submitted fee; it does not include follower, audience, performance, raw provider or analytics data.
- My Applications shows listing, brand, recorded submission/invitation date, status, listing deadline/state and existing permitted next actions. Status filters and relevant details/history are available. Creator views cannot set Shortlisted, Accepted, Rejected or other brand-controlled decisions.
- The existing lifecycle transition map is centralized and checked in the UI handler and state updater, with ownership checks for Creator and Brand contexts. Brand decision actions remain in existing Brand views; no new Brand dashboard was added. A Creator can only perform existing creator transitions. Withdraw is not supported by the established status contract, so no withdrawal control was added.

## Persistence, privacy and security

`lib/opportunity-persistence.ts` validates and bounds campaign, application, status-history and saved-ID records read from the existing workspace storage. Malformed records are skipped, duplicate IDs/logical applications are suppressed and unknown saved campaign IDs are dropped. The existing workspace persistence effect remains the only persistence framework; only the needed saved IDs, application fields and stage history are stored. Refresh persistence is part of that existing local demo architecture. Creator applications are logically scoped by creator ID and campaign ID, and action guards check current workspace role/owner.

These are frontend and local demo safeguards, not production authorization. A user controlling browser storage can alter local records; localStorage cannot provide atomic cross-tab or transactional uniqueness guarantees. Server-side authentication/authorization, production ownership checks, database uniqueness and transaction safety remain deferred. No analytics-sharing control is claimed; the default application projection is conservative and private analytics are not attached. Opportunity descriptions and form values render as React text (no unsafe HTML path was introduced). Stored money, text, dates and lifecycle values are bounded/validated. No access token, provider payload or secret is added.

Matching prepares only bounded campaign/profile factors and applies inexpensive status/deadline filtering before scoring; overall ranking is O(N × K) plus sorting. The current demonstration set is small and no prior indexed pagination contract exists, so no speculative pagination or backend search was introduced. Scores and weights are not shown to customers; the detail view explains directional fit and the evidence limits in plain language.

## Presentation

The existing C01–C06 UI-PRESENTATION system and `components/ccb/insight-kit.tsx` are reused for shared sections, empty states, explainers and footnotes. New opportunity styling is scoped in `app/globals.css` and uses the approved navy `#111A34`, purple `#6945ED`, blue `#438BEE`, canvas `#F7F8FC` and white `#FFFFFF` palette, existing typography tokens, compact cards and responsive drawer/form treatment. The Creator detail drawer supports close, Escape, focus return and basic Tab containment. No engineering-oriented diagnostics or raw match vectors are shown.

## Verification performed

- Current full suite: `node --test tests/*.test.mjs` — **250 passed, 0 failed** (includes 25 focused opportunity tests). Node emits the pre-existing `MODULE_TYPELESS_PACKAGE_JSON` warning for TypeScript modules; no package-module configuration was changed.
- Focused suite: `node --test tests/opportunities.test.mjs` — **25 passed, 0 failed**. Coverage includes a seven-factor independently calculated 95.5% weighted match, set coverage, mandatory mismatches, missing/partial/stale/invalid evidence, account isolation, mixed provenance, audience/performance adapters, 60-day freshness, compensation range comparison, application workflows and persistence recovery.
- TypeScript: `node node_modules/typescript/bin/tsc --noEmit` — **passed**.
- Local development server: started at `http://localhost:3000`; `GET /` returned **HTTP 200** and the CCB India Creator & Brand Intelligence title.
- Production build: `node node_modules/next/dist/bin/next build` — **blocked** because this environment cannot fetch Geist and Geist Mono from `fonts.googleapis.com` through existing `next/font` imports in `app/layout.tsx`. Existing font and UI configuration were preserved.
- Focused browser interaction/responsive screenshots: **not verified**. The previous browser host check returned unavailable; visual screenshot verification was not repeated under the C12 directive.
- No performance benchmark was rerun; the factor work is bounded to small typed criteria/evidence lists and adds no benchmark-sensitive dependency or external request.

## Remaining limitations and review readiness

The algorithms and optional typed inputs/adapters are ready for eligible future data, but current demonstration listings and profiles do not populate most new fields. Live brand identity/publication checks, measured match data and the Creator-facing analytics-sharing controls are therefore not verified. Adapter verification uses labeled synthetic fixtures only. The undated Wealthcrafter follower snapshot remains excluded.

The production build and focused browser verification remain outstanding for environmental reasons above. C12 is documented as implemented for local demonstration and data readiness, but it is **not** marked accepted. Production authentication, Supabase storage/migrations/RLS, server-side authorization, live Meta data, creator-controlled analytics-sharing enforcement, production concurrency and live listing validation remain explicitly deferred.

## Files changed for C12

- `lib/opportunity-intelligence.ts`
- `lib/opportunity-factors.ts`
- `lib/opportunity-contracts.ts`
- `lib/opportunity-adapters.ts`
- `lib/opportunity-applications.ts`
- `lib/opportunity-persistence.ts`
- `components/ccb/ccb-app.tsx`
- `components/ccb/creator-business-workspace.tsx`
- `components/ccb/workspace-pages.tsx`
- `app/globals.css`
- `tests/opportunities.test.mjs`
- `docs/ccb-engineering/C12-opportunities/README.md`
- `docs/ccb-engineering/MASTER-PROGRESS.md`
- `docs/ccb-complete-audit/17-IMPLEMENTATION-TRACKER.csv`
- `docs/ccb-complete-audit/18-FUNCTIONALITY-INVENTORY.csv`

# C14 — Creator Portfolio, Portfolio Analytics and Media Kit

CR29, CR30 and CR31 are implemented for the browser-local demonstration. Independent acceptance is pending. The master tracker retains the previous formal acceptance count.

## CR29 — Portfolio Builder

The existing Creator navigation, identity source, six portfolio template choices, published profile route, and local enquiry inbox are reused. The editor supports a draft display name, headline, biography, location, categories, languages, skills, collaboration formats, project descriptions, professional achievements, HTTPS links and contact. The connected Instagram handle comes from the canonical creator account. Achievements and project descriptions are creator declarations. Neither template images nor example performance numbers are attached to editable project titles.

Publish validates the draft and saves an owner-bound configuration with a revision. Editing the draft preserves the published copy. Publishing the same draft twice does not create a second record or increment the revision. Sections, featured work and collaboration selections need publication before first appearance. Removing permissions takes effect through the current configuration. Unpublishing clears the published copy and advances the revision. Legacy records without an owner-bound publication migrate as drafts.

Featured work supports same-owner published C11 activity, eligible canonical C04 references, and creator-provided Instagram post links. The latter are explicitly labeled and have no ownership guarantee or attached analytics. URLs allow HTTPS Instagram post, Reel, or video paths, remove query strings and fragments, and reject deceptive hosts, credentials and unsafe schemes. Nothing fetches or stores media. Only selected completed C13 records appear, with anonymous summaries. Internal records require accepted-application provenance. External summaries indicate creator-reported provenance. Private case studies remain in the business workflow. Agreements, notes, rates, outcomes, submissions and brand names do not enter portfolio projections.

## CR30 — Analytics and disclosure

The registry identifies metric source, label, measurement shape, unit and definition. Eligibility applies account ownership, source provenance, measurement context, paid scope and the existing 60-day retention. C01 follower and growth, C02 complete dated follower country/city/age shares, C03 dated account reach/views/interactions and supported component counts, and C04 comparable seven-day observations are mapped from canonical outputs. The C13 selected completed count reflects explicitly selected internal records. Canonical calculations remain in C01–C04. Zero counts remain values. A derived rate requires a positive safe-integer denominator from the same source. The decimal rate is carried from the source and can exceed 100% for interactions per reached account. C04 format summaries require at least three usable observations. C04 post values are bound to the selected canonical post.

The C14 policy starts with an empty metric list. Runtime authorization requires a supported surface, Brand view, expected owner, explicit selection, publication and eligible evidence. Draft preview builds an isolated proposed document using the same projection as Brand views. Metric choices can be saved when a compatible observation is absent. The editor identifies unavailable metrics and shows measurement context on the private review surface.

The projection explicitly returns only authorized profile fields and values. Brand overview, discovery, saved and recommended views, comparison, command search, and related application views receive that projection. The Brand-side offer for an actual creator is entered by the Brand on an existing published campaign, then handed to the existing invitation workflow. This avoids deriving an offer from a creator's private rate. Legacy Brand score and budget demos use fictional profiles. The real creator remains separate from these modeled figures and may appear as an authorized profile rather than a modeled ranking. C12 matching weights, coverage and evidence eligibility are untouched. The Creator retains their private analytics routes. Brand Copilot no longer answers private Creator metric requests from the seed data.

### Supported inference protections

- Suppress interactions per reach when only one of reach or interactions can be disclosed. Both can accompany the rate only for a matching observation context. Kit narrowing reapplies that rule.
- Suppress growth percentage when a follower endpoint or net change is disclosed. Suppress net change alongside follower endpoints.
- Suppress audience shares alongside follower totals. Distribution output omits counts and population totals, and incomplete distributions are excluded.
- Suppress individual interaction components when sharing total interactions. Suppress format medians alongside selected post values.
- Internal rate inputs, diagnostic scores, strengths/weaknesses, raw analytics records, private matching inputs and source rejection details are absent from the Brand object and kit. These rules cover the registered combinations. Previously distributed data and arbitrary external information can still be combined by a recipient.

The supplied Wealthcrafter data lacks eligible dated observations. In particular, 1,794 is an undated snapshot and does not appear as a current number. Controlled tests use engine-validated inputs in an isolated fixture context. The running demo uses its supplied data independently.

## CR31 — Media Kit Builder

The existing Media Kit entry opens a dedicated editor. The creator can save a title, one of two layouts, an ordered section list and a metric subset. Configuration is persisted as choices. Opening the kit regenerates a sanitized document from the latest published profile, disclosure permissions, account evidence and currently eligible selected records. Both preview and print use the same composition. Unpublished portfolios cannot generate a kit through the existing route.

The printable route re-reads current storage at print time and on the browser's beforeprint event. It uses browser Print / Save as PDF, a normal flowing document and print-specific styling. It has no direct PDF download service. Preview links and QR codes point to the existing route and work with data in the same browser. The interface explains that externally saved and forwarded copies cannot be recalled.

## A01–A07 acceptance checklist

| Family | Source and consumer | Controlled result | Real data and limits |
| --- | --- | --- | --- |
| A01 Validation and completeness | portfolio-projection.ts validates editor and publish operations | Six of eight = 75%, zero applicable = undefined percent, invalid identity/URL/selection rejected | Completeness measures profile fields only |
| A02 Eligibility | portfolio-disclosure.ts and portfolio-analytics.ts normalize source values into eligible view models | C01/C02/C03/C04 engines exercised, positive denominator required, 120% carried as 120, stale and undated records excluded | No eligible dated Wealthcrafter data |
| A03 Disclosure | portfolio-projection.ts, portfolio-consumers.ts and portfolio-storage.ts enforce the policy on profile and kit paths | Default private, current consent, owner, role, unsupported surface, malformed restore and serialized omission verified | Authorization inside the demo only |
| A04 Inference | portfolio-disclosure.ts applies dependency rules before projection and after kit narrowing | Reach/rate, interactions/rate, follower/growth, follower/audience and format/post combinations tested | Prior external copies cannot be recalled |
| A05 Selection | portfolio-references.ts and portfolio-projection.ts index and validate selected records | Ordered deduplication, foreign/draft/deleted references, anonymized completed records and hidden private fields tested | Manually supplied links are unverified |
| A06 Kit composition | portfolio-projection.ts and portfolio-consumers.ts share model logic across preview and print | Subsets, empty/partial/revoked metrics, ordered sections, context and long text covered | A browser handles actual PDF output |
| A07 Lifecycle and restore | portfolio-projection.ts and portfolio-storage.ts publish, revoke and regenerate | Idempotency, draft separation, unpublish, stale data, stale write rejection and malformed recovery checked | Same-browser optimistic protection, no transactional storage guarantee |

## Architecture and performance

The React editor calls pure validation and publication operations. A typed adapter accepts existing engine results, which makes it possible to swap local sources for a future authorized server repository. The registry and policy own disclosure decisions. The document renderer accepts only the result and is shared by profile, preview and print. Storage is a small injected reader/writer interface. It uses a portfolio subkey under the existing demonstration namespace so an unrelated workspace write cannot regrant old consent. No analytics values or media are added to portfolio storage. Corrupt entries recover privately. Profile data and publication revisions are distinct from analytics retention.

Source adapters reuse canonical outputs and the local dated evidence decision is memoized by account and report date. Lookups and selection use indexed IDs and sets. Eligibility scans observations once, followed by ordering of disclosed outputs. Coverage tests include 5,000 mixed-account records and deterministic deduplication. No latency benchmark is claimed. Boundaries follow the existing functional TypeScript architecture rather than adding a class hierarchy.

For production, move access control, trustworthy data provenance, tenant keys, version checks and revocation into an authenticated repository. Server authorization, RLS, transactional update and concurrency, server-generated share tokens or PDFs, cache invalidation and retention jobs remain deferred. Browser storage is editable by a local user and does not enforce tenant isolation. No Meta or Supabase connection, production backend, runtime AI or package dependency was added. C08 and the C01–C13 intelligence engines remain unchanged.

## Verification

Use node --test tests/portfolio*.test.mjs and node --test tests/*.test.mjs. TypeScript uses the installed node_modules/typescript/bin/tsc. The focused suite covers all seven algorithm families and a composed publication/revocation scenario. The browser harness in scripts/verify-portfolio-browser.mjs opens the local development app in a temporary headless Chromium profile, exercises the creator editor and Brand discovery, then renders PDF output using Chromium's print compositor. The headless harness requires permission to launch Chrome's subprocesses on this Windows host. The interactive browser access host is unavailable.

The production build attempt reached Next.js's existing next/font fetch in app/layout.tsx and failed to retrieve Geist and Geist Mono from fonts.googleapis.com. The local development server serves the application with its font fallback. Build success is pending. See VERIFICATION.md for recorded counts and print evidence.


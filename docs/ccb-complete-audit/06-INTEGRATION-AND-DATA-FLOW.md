# Integration and data flow

## Current topology

```mermaid
flowchart LR
  Seed[Typed seeded records] --> Shell[CcbApp shared React state]
  Shell --> Browser[(localStorage)]
  Shell --> Creator[Creator pages]
  Shell --> Brand[Brand pages]
  Creator --> Apps[Application callbacks]
  Apps --> Brand
  Brand --> Status[Status callbacks]
  Status --> Creator
  Brand --> Saved[Brand-scoped B06 shortlist IDs]
  B02[B02 current directory and C14 projection] --> Saved
  Saved --> B01[B01 distinct operational aggregate]
  Saved --> B03[B03 current brief]
  Saved --> B04[B04 comparison]
  Saved --> B05[B05 evaluation]
  Portfolio[PortfolioProfile state] --> Public[Public portfolio / media-kit]
  Enquiry[Public enquiry event] -. local event path .-> Shell
```

## Integration matrix

| Source → destination | Shared record / expected behavior | Current behavior | Status / evidence |
| --- | --- | --- | --- |
| Brand campaign composer → campaign list | `Campaign` created with requirements and dates | Callback updates shell campaign state | Functional simulation; `action-dialogs.tsx`, `ccb-app.tsx` |
| Campaign list → Creator opportunities | Open campaign discoverable by Creator | Same campaign array passed into workspace | Static integration evidence |
| Creator application → Brand applications | `Application` added and reviewed | Same applications collection and status callback | Functional simulation; browser flow pending |
| Brand status update → Creator applications | Status persists to same application | Shared record mutation in shell | Static evidence, full lifecycle unverified |
| Content submission → Brand approvals | `ContentItem` with application/campaign reference | Shared content / brand content maps | Partial; record identity paths differ by brand content map |
| Approval → Creator publishing | Approval status gates schedule/publish | Composer checks approval status | Static only |
| Creator deal ↔ application | `applicationId`/`campaignId` relationship | Mapping exists for seeded and generated records | Partial; duplication/update cases unverified |
| Quotations → deals | Accepted quotation should update agreed collaboration | Local handlers exist; consistency not exhaustively verified | Partially implemented |
| Invoices/payments → earnings | Invoice `paid` should affect received totals | Business summaries derive local invoice/deal values | Defect risk: dual `paid` fields can diverge |
| Expenses → profitability | Deal expense affects profit | Expense and deal values coexist | Potential duplicate source of truth |
| Deadlines → calendar/action center | Deal dates should appear as actions | Calendar and action center derive from multiple records | Partial; no one normalized task record |
| Portfolio enquiry → creator notifications | Enquiry appears in action center | Local custom event and separate enquiry storage | Integration unverified; persistence path may be disconnected |
| Authorization → amplification | Only approved, unexpired content eligible | Status and expiry fields are modeled; create button checks Approved in render | Expiry check may not be consistently applied to creation path |
| Public portfolio → metrics | Basic, explicitly selected stats only | `visibleStats` + public definitions | Static evidence; runtime privacy check pending |
| B02/C14 current eligibility → B06 | Canonical Creator ID and current authorized projection | B06 stores only Brand-scoped creator references; it re-resolves through the current directory and does not retain measurements | Locally verified; browser permission/unpublication workflow blocked in this environment |
| B02/B03/B04/B05 → B06 | Existing creator identity, current brief output, comparison selection and multidimensional evaluation | Save actions share the same Creator ID; match/evaluation output is not copied into the shortlist; B04 limit remains four | Domain and integration fixtures pass; full B06 Chromium workflow unavailable |
| B06 → B01 | General saved IDs, named-list membership IDs and application status | B01 uses the distinct Brand-owned union for its operational `Shortlisted creators` metric and includes current application `Shortlisted` IDs | Controlled B01/B06 fixture reports three distinct creators |

LocalStorage is the only durable shared state in this prototype. It is not safe or sufficient for production multi-user state. Cross-device persistence, server authorization, conflict resolution and audit logs require backend contracts.

## C13 collaboration flow

Accepted C12 application records are synchronized idempotently into the existing Creator professional-state deal collection. The new collaboration begins with unconfirmed scope and dates; explicit creator confirmation is required before its derived start/end/deadline/scheduled items enter the existing Creator calendar. Availability and workload engines consume only creator-owned C13 records and declared capacity. The Brand workspace does not receive private availability exceptions or their reasons. Submission records keep URL/text references rather than media bytes; the internal brand-review service requires a brand actor but no new customer-facing Brand review controls were added. These paths are local demonstration integrations. They do not supply backend authentication, server-side authorization, transactional persistence, real calendar data, or live content ownership verification. Detailed contracts and seven algorithm paths are in `../ccb-engineering/C13-collaborations/README.md`.

## C14 portfolio disclosure

Owner-bound profile drafts publish to the existing portfolio route. The canonical adapters read account-bound C01-C04 results. C11 published references and selected completed C13 records enter the document only through safe selection. The Creator preview, Brand directory and applicant profile, and media kit share a single projection policy. Browser Print / Save as PDF refreshes that projection before composing the current document. The production authorization boundary remains deferred. See [C14 engineering](../ccb-engineering/C14-portfolio/README.md).

## C08 and C18 integration update

C08 uses C13 availability and owned content references. C18 resolves compatible canonical evidence and uses C08 and C09 only after review and confirmation. Current authorization separates creator findings from Brand and export consumers. See the [C18 privacy and integration boundaries](../ccb-engineering/C18-private-improvements/README.md).

## B05 Brand creator evaluation

Brand discovery resolves current identity. Published C14 releases and explicit evaluation grants supply qualified analytics. B01 verifies campaign, application and Creator ownership before C13 outcomes are aggregated. Creator Evaluation and the existing profile, shortlist and comparison actions share identity references. The example has an isolated directory. [Design and privacy boundary](../ccb-engineering/B05-creator-evaluation/README.md)

## B06 Brand creator shortlisting

FUN-023's general saved list remains separate from named collection membership. The B06 model validates Brand, campaign and current creator-directory ownership on mutation and read. The Brand page uses B02-normalized search and its current authorized rows; current C14 withdrawal and expiry remove metric values while eligible membership remains. Unpublished creators are removed from the active local membership state. B03 outputs remain tied to the current brief/policy, B04 selection limits are preserved, and B05 dimensions are opened through their existing workflow. B01 counts the distinct union of general and named-list memberships together with application-shortlisted identities, never equating the underlying records. Local state is stored in localStorage; production authentication, immutable tenant identity and RLS are still required. [B06 contracts and verification](../ccb-engineering/B06-creator-shortlisting/README.md).

## B08 campaign planning

B07 supplies current campaign requirements and Brand limits. B02/B03 supply authorized candidates and matching checks, B05/C14 supply compatible historical measurements, and B06 supplies optional campaign-specific membership. The planner computes a nonbinding allocation in a worker. Restoring settings revalidates consent, identity and revisions. [B08 report and downstream contract](../ccb-engineering/B08-campaign-planning/README.md)

## E01 shared platform extension

A signed-in applicant creates a request for their own organization. An authorized reviewer changes its revision. The repository atomically publishes the new local request, grant, audit, receipt and event revision. The organization workspace consumes current eligibility. [E01 implementation](../ccb-engineering/E01-trust-access/README.md)


### E02 local implementation

E01 resolves the actor and tenant, E02 decides pair eligibility, C14 projects currently shared evidence and B02 through B06 consume the authorized directory. B10 and B11 own existing commercial commitments. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

Messaging resolves the current E01 session and E02 pair before showing inbox, history or unread state. C14 governs published profile details. B10 and B11 remain the sources of commercial commitments. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

E04 verifies B10 and B11 evidence and E01 actor membership at submission. E02 scopes ordinary profile reputation and C14 controls analytical consent. B05 measured evaluation remains independent. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

E05 validates current E01 authority and exact E02 through E04 and B10/B11 sources. Social policy gates new interactions, while E04 projects review restrictions without mutating originals. [Engineering package](../ccb-engineering/E05-moderation/README.md)


### E06 local implementation

E06 validates current E01 ownership and current E05 subject eligibility before invoking shared C14/E04 projection. Actual Brand reads continue to resolve E02 permission for the real pair. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

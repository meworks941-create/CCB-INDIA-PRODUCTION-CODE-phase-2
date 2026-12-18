# B10 verification record

## Execution results

| Check | Result | Evidence |
| --- | --- | --- |
| Focused B10 domain tests | **12/12 pass** | `node --test tests/negotiation.test.mjs`; includes A01–A16 grouped fixtures, exact INR arithmetic, stale/idempotent transitions, restored expiry, privacy projections and C13 scheduling. |
| Focused B10 + C13 suite | **33/33 pass** | `node --test tests/negotiation.test.mjs tests/collaborations.test.mjs`. |
| Full automated suite | **487/487 pass** after the added B10 retry and restored-expiry assertions | `node --test tests/*.test.mjs`; preserves the 475-test takeover baseline, adds 11 B10 cases and one C13 10,000-interval regression. |
| TypeScript | **Pass** | `node node_modules/typescript/bin/tsc --noEmit`. |
| B10 Chromium workflow | **58 checks pass** | `node scripts/verify-negotiation-browser.mjs`; 1440px and 375px, Brand invitation, missing-input rejection, Creator accept/decline and unconfirmed-availability gating, offer/counteroffer, explicit same-version acceptance, B09 budget conflict, B01 sync, reload, owner isolation, C14 unpublication, focus labels, overflow, console errors and external requests. |
| B01–B09 browser regressions | **410 checks pass** | Current runs: B01 25; B02 46; B03 42; B04 52; B05 58; B06 61; B07 31; B08 46; B09 49. B10 also verifies selected application starts at zero accepted commercial terms and reuses the existing C13 record. |
| Benchmarks | **36 measurements complete** | `npm.cmd run bench:negotiations`, 100/1,000/10,000 records; preparation separated from warmed operations, median and p95 saved to `benchmark.json`. Correctness assertions verify each generated pool's unique relationship count, agreed count, exact committed total and replacement headroom before timing. |
| Lint | **No configured project lint command** | `package.json` has no lint script. No substitute lint result is claimed. |
| Production build | **Not rerun** | The existing Google Fonts network-fetch build failure was already documented in the takeover context; domain, test and browser work does not depend on retrying it. |

The full test count is 487: 475 baseline tests plus 11 B10-focused cases and one C13 10,000-interval regression. The 12-case focused file includes those eleven B10 tests and the C13 stress case. Two additional idempotency/restore assertions were added inside existing cases without increasing the test-case count. No previous assertion was removed or relaxed.

## Fixture coverage F01–F58

The specification says these behaviors need independent fixtures, not one test per row. Domain fixtures are grouped to keep related invariants together. Browser results are reported separately from pure domain tests; local role projections are not authentication evidence.

| Fixture | Verification evidence |
| --- | --- |
| F01 | Foreign Brand read returns `null` in `tests/negotiation.test.mjs`, A14–A16 persistence/projection case; B10 browser switches to UrbanLeaf and confirms the FinEdge relationship is absent. |
| F02 | Foreign Creator projection returns `null` in the A14–A16 case; Brand/Creator switching is also exercised in B10 Chromium. |
| F03 | Foreign application/participant offer mutation and foreign invitation withdrawal are rejected in the A01–A03 and source-mapping fixtures. |
| F04 | Duplicate active invitation returns the same relationship with `changed: false` in the A01–A03 fixture. |
| F05 | Invitation expiry at its exact boundary and response denial are checked in the A01–A03 fixture; restored pending invitations derive as expired. |
| F06 | Invitation response is idempotent; C13 record resolution is by application index, and browser acceptance confirms only the one linked canonical record. |
| F07 | Source-mapping fixture asserts existing C13 remains the negotiation source; browser B09 selected deal is opened in place without creating a second record. |
| F08 | Domain lifecycle fixtures and browser path cover invitation, proposal, counterproposal, one-side acceptance and mutual agreement. |
| F09 | Stale revisions, foreign participants, invalid invitation revisions, unsupported amounts and blocked budget preserve the prior record by returning a failed result without a value. |
| F10 | Declined negotiation rejects reopening; agreed offer is immutable; terminal states are not reopened. |
| F11 | Exact INR arithmetic is asserted: 2 × ₹12,500 + 3 × ₹2,000 = ₹31,000.00. |
| F12 | Package amount fixture uses exactly `packageAmount`; itemized/package ambiguity is rejected. |
| F13 | Negative itemized minor amount is rejected by normalization. |
| F14 | Mixed currency line is rejected and campaign/offer currency mismatch is reported. |
| F15 | Missing itemized/package amount fails; no missing price is normalized to a free offer. |
| F16 | Zero deliverable quantity fails normalization. |
| F17 | Per-Creator amount and per-deliverable unit caps are exercised independently. |
| F18 | Counteroffer appends version 2 with the previous offer reference. |
| F19 | Version 1 remains in immutable history and is shown as superseded in Chromium. |
| F20 | A stale expected revision after a counteroffer is rejected; only the last offer is the current acceptance target. |
| F21 | First participant acceptance leaves `agreement` absent. |
| F22 | Acceptance with stale/different offer context fails; only two acceptances referencing the same current offer establish agreement. |
| F23 | A material counteroffer leaves the earlier acceptance historical but not applicable to the new offer. |
| F24 | Repeated invitation response and repeated offer acceptance with the same operation ID return unchanged state; acceptance count stays one. |
| F25 | Stale invitation campaign/requirements revisions and stale negotiation revision fail safely. |
| F26 | ₹100,000 budget less ₹70,000 existing canonical commitment yields ₹30,000 remaining. |
| F27 | ₹35,000 proposal is rejected with ₹5,000 overage. |
| F28 | ₹30,000 exact remaining amount passes. |
| F29 | ₹30,000.01 fails with one minor unit of overage. |
| F30 | Duplicate record references to one existing commitment count once; ambiguous separate records fail as unavailable. |
| F31 | The replacement-headroom fixture subtracts the current relationship's ₹20,000 legacy obligation; an authorized Brand/Creator agreement flow accepts ₹25,000 and calculates ₹5,000 incremental. No post-agreement B10 amendment endpoint is implemented. |
| F32 | C13 explicit same-Creator half-open work intervals overlap and are detected as blocking. |
| F33 | Adjacent intervals (`12:00` start at prior `12:00` end) are not overlapping. |
| F34 | B10 does not pass broad campaign date ranges to the exclusive interval checker; date overlap alone is not treated as a booking conflict. |
| F35 | Creator availability is not presumed: absent explicit confirmation, offer acceptance returns `creator-capacity-confirmation-required`. C13 tests separately distinguish unknown from confirmed availability. |
| F36 | B09 selection is asserted to have `rate: 0`, no accepted offer and no agreement; B08 planning price is not an offer input. |
| F37 | Final mutual acceptance revalidates campaign scope, exact offer, confirmations, budget and required campaign state. Budget and confirmation failures return no mutated record. |
| F38 | Agreement fixture verifies `offerId` and `offerVersion` exactly match the accepted current offer. |
| F39 | Repeated final confirmation after agreement returns `changed: false`; C13 deliverables originate from the canonical agreement once. |
| F40 | Mutating the current campaign draft after acceptance leaves the deep-cloned offer snapshot unchanged; immutable agreed state rejects new offers. |
| F41 | An attempted post-agreement offer mutation returns `agreed-terms-immutable` with no changed record; invalid normalization, incompatible campaign scope and stale revisions also fail without replacing the snapshot. |
| F42 | An offer serialized and restored through `restoreNegotiation` is rejected at expiry; reload browser fixture also restores the same agreement reference. |
| F43 | `now === expiresAt` is expired for invitations and offers. |
| F44 | Agreement explicitly records `legalSignature: false`; UI says no legal signature is represented. |
| F45 | Campaign projection test asserts budget, total budget and caps are absent; Creator browser view contains no campaign budget values. |
| F46 | Creator browser view excludes other Creator negotiated amounts and private Brand budget; projection strips generic C13 commitments and notes. |
| F47 | Negotiation service consumes typed campaign/application/C13/offer facts only; analytics-sharing state is not a terms input. `projectNegotiationCampaign` is an allowlist. No analytics query is made in the B10 browser workflow. |
| F48 | B10 has no C18 import or private finding input. Terms normalization drops unsupported extra fields; privacy boundary is structural and documented, not server authorization. |
| F49 | Brand and Creator browser views observe the same current version and confirmed snapshot from one canonical C13 record. |
| F50 | Browser reload restores current offer/agreement identifiers and B01 confirmed amount. |
| F51 | Role-switch fixture confirms foreign Brand cannot see the relationship; Creator projection keeps Brand-only fields empty. |
| F52 | C14 portfolio unpublication is dispatched while the agreement remains readable; revoked follower analytics are absent. |
| F53 | Summary unit fixture deduplicates duplicate application and canonical record inputs; B01 browser shows one agreed relationship and ₹31,000.00. |
| F54 | Domain, browser and restored snapshot assert `actualPayment: false` and `paid: 0`. |
| F55 | B09 selected application has no offer/agreement until B10 participants negotiate and accept; tested in the browser handoff fixture. |
| F56 | Benchmark preparation asserts exact unique relationships, confirmed agreements and currency totals for 100, 1,000 and 10,000-record fixtures before timing. |
| F57 | Full 487-test suite passes; B01–B09 browser regressions pass (410 combined checks); B10 uses the shared B01/B02/B09/C13 consumers. |
| F58 | Agreement handoff holds canonical collaboration/agreement/offer/application/campaign references and immutable agreed deliverables; browser copy explicitly says B11 execution/review has not started. No B11 code was started. |

## Browser coverage notes

The B10 harness uses an isolated Chromium profile, collects JavaScript exceptions and console errors, records HTTP(S) origins outside the configured local app, and fails on any such errors/requests. It creates controlled campaigns and C14 publication fixtures, then exercises invite via the current B02 creator directory, invitation decline and accept, a B09 pre-existing negotiation record, Brand offer, Creator counteroffer, historical version display, two-party acceptance, exact agreement snapshot, budget rejection without second acceptance, B01 summary, localStorage reload, Brand/Creator isolation, and C14 unpublication. It verifies all visible offer form controls have labels, moves keyboard focus with Tab, checks document width at 1440 and 375 pixels, and saves current agreement screenshots.

No screenshot depicts a live Creator account, actual payment, external message, legal signature or B11 execution. The local browser has only date deadlines, not exclusive work-time intervals or a quantified effort estimate. Therefore date overlap is not presented as a real schedule conflict; the browser verifies explicit Creator availability confirmation gating, while C13's explicit interval conflict behavior is covered by the domain fixture. A real booking conflict requires a future explicit, authorized schedule/workload contract.

## Numerical and performance evidence

The exact commercial and budget fixture results are stated in [README.md](../README.md). Benchmark workload, environment, preparation cost, warm repetitions, median and p95 are available in [BENCHMARKS.md](BENCHMARKS.md) and raw [benchmark.json](benchmark.json). The benchmark is a single-process controlled demo fixture; no production or concurrent-load guarantee is inferred.

## Genuine remaining boundaries

- No authenticated server identity, RLS, remote persistence or concurrent transaction has been implemented. Client-local role checks are not a security boundary.
- A post-agreement amendment UI/domain mutation is not available. B10 snapshots are immutable; the replacement calculation prevents double-counting an existing same-application obligation, but modifying a confirmed B10 agreement requires a separately designed authorized amendment/replacement contract.
- Date-only deadlines do not prove calendar availability. A Creator confirmation gate is used and does not expose a private C13 calendar. Exact time-slot conflicts and quantitative workload remain unavailable unless an authorized work interval/effort is supplied.
- There is no legal signature, payment, escrow, external messaging, live campaign/provider feed or stored creator media.
- No configured lint command exists. The previous Google Fonts build-network limitation was not retried. Usable Git metadata is unavailable; no authoritative source-code diff is asserted.
- Independent review and formal B10 acceptance remain pending. B11 remains untouched and not started.

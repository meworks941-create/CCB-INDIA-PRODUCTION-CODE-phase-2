# Algorithm and intelligence inventory

The 19 algorithm records and extracted formulas are in `19-ALGORITHM-INVENTORY.csv`. Key source formulas follow.

| ID | Location | Actual calculation / rule | Assessment |
| --- | --- | --- | --- |
| ALG-01 | `workspace-pages.tsx`, `CreatorCard` | Category 35/10 + engagement 20/10 + median views 20/10 + availability 15/0 + language 10/0 | Hardcoded 0–100 demonstration score; score does not use campaign budget or complete brief |
| ALG-02 | `brand-intelligence-workspace.tsx`, candidate scoring | Factor score normalized by each factor maximum, multiplied by user weight, divided by sum of weights, ×100 | Deterministic; includes 8 factor groups; incomplete target/audience factors; fixed coverage values |
| ALG-03 | `computeHealth` | committed = sum of rates for Accepted/In progress/Submitted/Revision requested/Approved/Published/Completed | Pending/rejected/shortlisted/negotiating excluded; campaign confirmed-contract semantics remain inferred |
| ALG-04 | `computeHealth` | estimated spend = full rate for Approved/Published/Completed + 0.7 for In progress/Submitted/Revision requested + 0 otherwise | Heuristic only; does not equal recorded cash spend |
| ALG-05 | `computeHealth` | utilization = committed / budget ×100, uncapped when budget >0 | Correct display of overruns; zero/nonpositive budgets return 0 |
| ALG-06 | `computeHealth` | delivered count = Approved/Published/Completed; completion = min(100, delivered/slots ×100) | Delivery ratio, not marketing performance |
| ALG-07 | Brand budget planner | B08 groups qualified packages by creator, applies exact financial constraints and compares verified alternatives. Historical Reel scenarios use C14/B05 evidence. | Exact for completed scoped search. Bounded incumbents verified separately. Detailed CSV records ALG-09 and ALG-10 cover these paths. |
| ALG-08 | Forecast panel | scenarios = expected ×0.72, ×1, ×1.28; unit cost = budget/views | Arbitrary scenario spread; selected creator/campaign coupling incomplete |
| ALG-09 | Pricing assistant | Base fee from selected format/rate × quantity × complexity; modifiers for rights/urgency/exclusivity/raw/travel; profit subtracts expenses | Deterministic, creator assumptions; modifiers are illustrative |
| ALG-10 | Ads panel | CTR=clicks/impressions×100; CPM=spend/impressions×1000; CPC=spend/clicks; CPA=spend/conversions; ROAS=value/spend | Correct standard ratios with some but not all table cells guarding zero |
| ALG-11 | Cohort rates | Sorted rates, index-based median/percentile and follower-tier mean | Index definitions vary; even sample median may select upper middle |
| ALG-12 | Discovery query | Lowercase tokenization, stop-word removal, local field matching | Keyword match, not natural-language understanding |
| ALG-13 | Goals | Current value vs target and start value; UI progress/projection | Projection assumptions and minimum sample evidence need review |
| ALG-14 | Experiments | Associated content values compared with baseline/metric | Sample-size and variability treatment limited |
| ALG-15 | Portfolio conversion | enquiry/event/download counts divided by visits where available | Simulated denominator; not real traffic analytics |
| ALG-16 | Passport | Derived deal completion/on-time/revision/response/satisfaction signals | Demo evidence only; insufficient-data treatment requires careful audit |
| ALG-17 | Finance | received, outstanding, expenses and profit from deal/invoice records | Separate mutable paid fields risk divergence |
| ALG-18 | Revenue planning | revenue goal / average deal assumptions and available capacity | Planning estimate, not actual earnings |
| ALG-19 | Growth series | deterministic 90-point generated daily metric series | Simulated history; incompatible with rolling 30-day detailed retention if presented as actual |

No LLM, learned ranking model, validated causal inference or production-validated algorithm was found.

## C13 collaboration and availability algorithms

The C13 increment adds seven typed, deterministic domain algorithms: A01 availability resolution; A02 half-open scheduling conflict detection; A03 creator-declared capacity; A04 stable deadline prioritization; A05 required-deliverable progress; A06 dependency validation with Tarjan strongly connected components; and A07 lifecycle/actor validation. Their inputs, formulas, consumers, assumptions and controlled fixture status are recorded as ALG-20–ALG-26 in `19-ALGORITHM-INVENTORY.csv` and detailed in `../ccb-engineering/C13-collaborations/README.md`. C13 uses no statistical or paid dependency and has no real account-level collaboration or schedule observations.

## C14 portfolio algorithms

ALG-27 through ALG-33 in the algorithm CSV document validation, metric eligibility, disclosure, inference protection, reference selection, media-kit composition, and publication consistency. All seven are exercised by the C14 tests. Canonical measurements remain in the previous engines. See [C14 engineering](../ccb-engineering/C14-portfolio/README.md).

## C08 correction and C18 diagnostic algorithms

The algorithm register now records five targeted C08 scheduling and content-selection responsibilities and twelve C18 diagnostic families. C18 consumes canonical measures and keeps its qualification and priorities private. See the [combined fixtures and verification](../ccb-engineering/C18-private-improvements/VERIFICATION.md).

## B05 Creator evaluation

The [A01–A18 register](../ccb-engineering/B05-creator-evaluation/README.md) records eligibility, compatible cohorts, robust content and engagement, consistency, contribution concentration, dated growth, unusual observations, audience partitions, operational history, uncertainty, benchmarking, explanations and invalidation. [Numerical and sensitivity results](../ccb-engineering/B05-creator-evaluation/VERIFICATION.md)

## B06 Creator shortlisting

The [A01–A10 register](../ccb-engineering/B06-creator-shortlisting/README.md) covers current B02/C14 eligibility, stable identity and idempotent membership, Brand/campaign scoping, lifecycle separation, normalized discovery filters, deterministic ordering, B02–B05 reuse, C14 invalidation, membership-versus-distinct aggregates and atomic bounded additions. B06 adds no creator-performance model or quality score. Controlled fixtures and measured 100/1,000/10,000-row timings are in the [B06 verification record](../ccb-engineering/B06-creator-shortlisting/VERIFICATION.md). The local browser harness could not run because the Chromium environment failed to establish a session.

## B09 application decisions

FUN-026 uses application and campaign identity indexes, B03 evidence-aware ranking, B05 release gates and B08 feasibility verification. The review service independently applies exact money, remaining slots and actor stages to the proposed batch. [B09 implementation and verification](../ccb-engineering/B09-application-review/README.md)

## B10 invitations, negotiations and agreements

B10 adds sixteen deterministic workflow capabilities to existing FUN-026/C13/FUN-049 records: participant eligibility; invitation deduplication and transitions; negotiation state transitions; offer normalization; exact minor-unit totals; immutable versioning; same-current-offer mutual acceptance; budget headroom and replacement deltas; C13 interval/capacity reuse; deliverable compatibility; immutable agreement snapshots; expiry; idempotency; participant projections; and unique owner summaries. The specific input, formula, output, limitation and complexity for each A01–A16 responsibility is in [`19-ALGORITHM-INVENTORY.csv`](19-ALGORITHM-INVENTORY.csv) and the [B10 implementation report](../ccb-engineering/B10-invitations-negotiations-agreements/README.md). These are workflow algorithms and deterministic contract rules, not statistical predictions or an inferred Creator quality score.

## B11 execution and content approval

B11 records eighteen capabilities under the existing content approval and execution scope. It uses deterministic agreement and lifecycle checks, separate delivery measures, observed review and reliability statistics, and qualified C15 evidence. The registry records the input, output, limitations and complexity for A01–A18. [B11 engineering and verification](../ccb-engineering/B11-campaign-execution/README.md)

## E01 shared platform extension

E01 classifies bounded email input, evaluates scoped evidence and membership, validates revisioned lifecycle transitions and constructs private/public projections. See the A01-A18 inventory and benchmark report. [E01 implementation](../ccb-engineering/E01-trust-access/README.md)


### E02 local implementation

Indexed pair and participant lookup, revisioned transitions, idempotency validation and field-limited profile projection precede existing ranking and evaluation. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

E03 orders by canonical sequence, checks actor-scoped send idempotency, and uses binary search over incoming sequences for unread counts. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

E04 aggregates integer ratings from currently eligible published reviews. Confidence labels describe visible review counts and do not adjust the mean. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

E05 indexes case, tenant, receipt, incident and active restriction state. Queue sorting is stable and review restriction uses the current E04 aggregation input. [Engineering package](../ccb-engineering/E05-moderation/README.md)


### E06 local implementation

E06 reuses selection and disclosure instead of introducing another analytics algorithm. Measurements cover one profile and warm E04/E05 lookups. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

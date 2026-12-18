# B11 verification

## Executed checks

- **Automated:** 493 total cases, including the 487-case takeover baseline and six B11 cases. The combined B11, B10, C13 and C15 run passed 43 cases. The scenario labels below describe assertions and workflows rather than a one-test-per-row requirement.
- **Browser:** B11 passed 86 Chromium checks on 1440 px and 375 px viewports. The harness asserts zero JavaScript exceptions or console errors, zero unexpected external HTTP requests, and no document overflow. [Desktop review screenshot](execution-desktop.png) · [Mobile overdue screenshot](execution-mobile.png)
- **Brand regressions:** 468 checks passed across B01–B10. Counts by increment were 25, 46, 42, 52, 58, 61, 31, 46, 49 and 58. B05 needed an isolated rerun after its portfolio action missed a render. B10 now waits for its summary to mount before checking the agreed total after reload.
- **Creator-side C15 regression:** 31 Chromium checks and three pages printed successfully. The C15 harness gained the same local Windows Chromium startup flags used by the Brand harness after the GPU subprocess failed to start.
- **TypeScript:** `node node_modules/typescript/bin/tsc --noEmit` passed. The package has no configured lint command.
- **Benchmark:** `npm.cmd run bench:execution` measures 36 warm operations and three cold preparations at 100, 1,000 and 10,000 records. See [workloads and recorded results](BENCHMARKS.md) and [raw JSON](benchmark.json).

## End-to-end evidence

The browser starts by creating and publishing a controlled campaign through B07. The Creator finds it in Brand Opportunities and applies with a ₹20,000 proposal. Brand Applications opens the review, current evaluation, shortlist and selection, which leads to the existing C13 negotiation. The Brand proposes explicit terms and each role accepts offer v1. The Creator starts the agreed assignment, submits a reference, and responds to two distinct Brand revision requests. Chromium sees only the current v3 approval action after both rounds are consumed. Brand approval leaves publication pending. The Creator records a labelled public reference and completes the collaboration. The owning Brand reads the completed record after reload. B07 blocks campaign closure before the end date. A separate overdue agreement demonstrates a blocked closeout and an overdue action at mobile width. The Creator submits the overdue work from that mobile view. After Brand approval and Creator completion, B07 closes the eligible past-end campaign.

The browser also exercises B01 review routing, B05 evaluation navigation, role isolation and business-history recovery after C14 unpublication. The domain suite separately supplies dated C13 outcomes to B05 to verify numerical punctuality. The C15 authorization fixture supplies controlled provider-shaped measurements to verify immediate grant revocation, expiry, and hidden-data noninterference. Live provider measurements are unavailable in the demo. Stale request rejection is asserted directly in the domain suite. Chromium verifies that superseded versions remain historical and have no approval action.

## F01–F64 fixture ledger

- **F01** Foreign Brand projection returns null. Chromium switches to UrbanLeaf and finds no FinEdge collaborations.
- **F02** Foreign Creator projection returns null in the identity fixture.
- **F03** Wrong participant action fails the role guard before mutation.
- **F04** A pending offer produces no execution projection.
- **F05** The two-Reel and three-Story agreement produces five distinct units.
- **F06** Repeated initialization returns the same stored collaboration. An incomplete previously materialized assignment set fails closed.
- **F07** A mutable campaign edit leaves the agreement-derived scope and quantity unchanged.
- **F08** The start, submit, review, revise, approve, publish-reference and finish sequence runs against shared records.
- **F09** Stale expected revision and invalid stage requests leave the prior canonical version intact.
- **F10** Completed workflow cannot be restarted.
- **F11** Submission with an unmatched deliverable ID fails.
- **F12** A Brand cannot use the Creator submission action.
- **F13** Material revised submissions create new versions.
- **F14** Earlier versions remain visible with predecessor references and historical feedback.
- **F15** Domain review with the old submission ID rejects. Browser v3 has the only approval action.
- **F16** Creator cannot approve a submission as the Brand.
- **F17** Missing submission produces no valid review.
- **F18** Submission retry returns the identical record without a new version.
- **F19** Review retry returns the identical record without a new decision.
- **F20** Approved content still has zero publication evidence until the Creator records an applicable reference.
- **F21** Invalid protocols, private network literals, embedded credentials and query tokens are rejected by the reference validator.
- **F22** Checkout stores URLs and text only. Browser review triggers no external requests. There is no media upload or archive path.
- **F23** One consumed revision round leaves one of two.
- **F24** Repeating the review operation consumes no additional round.
- **F25** A third request is denied by the domain and disabled in Chromium after two rounds. Approval remains available.
- **F26** An unspecified allowance returns unavailable.
- **F27** Date-only obligations use the agreement timezone. The Kolkata midnight boundary is exercised in the focused fixture.
- **F28** An equal absolute timestamp has zero time remaining and is not overdue. The agreed local date remains inclusive.
- **F29** A timely first submission remains timely after a late Brand review.
- **F30** Fulfilled and cancelled units are closed for deadline purposes.
- **F31** A missing deadline yields unavailable and no estimated lateness.
- **F32** Without a recorded state-entry event, pending duration is unavailable.
- **F33** Three fulfilled of five required units produce 60%.
- **F34** Four submitted of five required units produce 80%.
- **F35** Multiple versions preserve one unit in the progress count.
- **F36** Empty denominator yields unavailable.
- **F37** A future required unit does not enter the due denominator.
- **F38** Eight timely of ten eligible obligations produce 80% punctuality.
- **F39** B01 review action and B05 first-submission timing distinguish later Brand review from Creator timeliness.
- **F40** Pending or missing evidence does not attribute responsibility for overall lateness.
- **F41** Duplicate associations produce one media result. Single-unit compensation requires one-to-one coverage.
- **F42** A cumulative snapshot is selected on the compatible measurement basis and is not added to the interval total. The benchmark explicitly exercises many cumulative observations on one media ID.
- **F43** The incompatible interval in the controlled qualified fixture does not change gross views.
- **F44** Missing reach removes the corresponding weighted interaction result.
- **F45** The output and browser UI label totals gross content views. No unique campaign audience is derived.
- **F46** ₹20,000 over 100,000 views produces ₹0.20 per view.
- **F47** The same fixture produces ₹200 per thousand gross views.
- **F48** Zero or missing views yield unavailable ratios.
- **F49** Agreement and completed record retain zero payment. Cost inputs are agreed compensation.
- **F50** Incomplete required work disables Creator completion and blocks campaign closeout.
- **F51** Open mandatory revision blocks completion.
- **F52** One finished collaboration leaves a second incomplete agreement open and blocks campaign completion.
- **F53** B07 end date, lifecycle and existing dependency guards are exercised. A fully completed owned campaign can close after its end date.
- **F54** Repeated completion does not append another transition or increase the campaign revision.
- **F55** Current grant, release and expiry checks remove qualified analytics while the authorized agreement remains visible.
- **F56** C14 unpublication and reload preserve the legitimate agreement and v3 business history.
- **F57** Changing unshared interaction data leaves the released execution measurement unchanged.
- **F58** Private notes and payment changes leave the execution view unchanged. The service has no C18 input or adapter.
- **F59** Allowlisted Creator execution output omits the campaign budget, unrelated compensation and contact fields.
- **F60** Browser reload restores the canonical completed application and v3 submission. A separate persistence fixture compares both participant views.
- **F61** Foreign Brand switching fails closed in Chromium. Foreign Creator and duplicate joins fail in the domain fixture.
- **F62** B01 directs review to Content Approvals, B05 reads authorized delivery facts, B07 guards campaign closure, and the B10 agreement remains the execution source.
- **F63** Benchmark preflight verifies distinct unit IDs, 100/1,000/10,000 exact totals, qualified cumulative views and revocation.
- **F64** The full baseline suite and applicable Brand and Creator browser regressions verify existing paths.

## Fixture limits

The execution browser covers no live media, signed agreement, actual payment, provider-verified publication, or authenticated tenant. Two separate fixtures cover live-shaped analytics and overdue work using controlled facts. Browser-local state does not prove cross-tab or cross-user concurrency. The production Google Fonts build limitation was not rerun. This checkout has no usable Git metadata.

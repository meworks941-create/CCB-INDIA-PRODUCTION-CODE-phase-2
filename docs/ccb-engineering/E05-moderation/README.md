# E05 — Reporting, Moderation & Admin Trust and Access

Creator and Brand participants can report from professional profiles, private messages, conversation evidence selection, published reviews and agreed collaborations. **Account → Safety reports** shows their own reports, requests for information and applicable notices. It also provides a narrow selection path for previous interactions after a block. **Reports & Moderation** sits beside **Brand Access Requests** in the development-only `/demo-admin` Trust & Access workspace.

## Capabilities

1. **A01 · Identity.** Reports have an immutable local reference, canonical actor and party, target, category, explanation, timestamp, revision and scoped operation identity.
2. **A02 · Targets.** The typed registry resolves Creator and Brand profiles, exact messages, conversations with selected message IDs, eligible published reviews and agreed B10/B11 collaboration conduct.
3. **A03 · Eligibility.** Current E01 approval and membership gate reporting. Ordinary social access or verified historical participation authorizes the corresponding source. Blocking leaves the narrow safety route available.
4. **A04 · Content.** Categories have target-specific eligibility. Explanations accept meaningful Unicode and multiline text up to 2,000 UTF-16 units. UI renders literal text.
5. **A05 · Receipts.** The actor and operation bind the command. Exact retries and materially identical open incidents reuse the case. An open incident fingerprint combines reporter party, canonical evidence selection, category and normalized explanation. Distinct content or evidence can open another case.
6. **A06 · Evidence.** Store source type and reference, narrow fact, optional selected text and source time. Capture time is the case submission time. Separate explanation, validated source facts and reviewer decisions.
7. **A07 · Message evidence.** Selection only shows the opposite party's previously received messages, ten per page, with up to three selected on one page. Exact-reference validation uses the original thread and sender side. A reviewer reads only persisted case evidence and each evidence opening creates a body-free audit event.
8. **A08 · Confidentiality.** Reporter views contain no notes, assignments or unrelated cases. Reported parties see applicable notices through their party scope. The reviewer queue excludes allegations and evidence. Technical controls cannot prevent inference about who reported an incident.
9. **A09 · Lifecycle.** Submitted cases can begin review or be withdrawn. A reviewer can request information during review. A reporter response resumes review. A reviewer can dismiss, resolve, warn or apply an eligible restriction. Resolved or dismissed cases can reopen. Case state and enforcement remain separate.
10. **A10 · Reporter history.** Show paginated cases, reference, category, date, status, submitted explanation, own responses and safe resolution labels. Permit withdrawal of unreviewed cases without erasing evidence or history.
11. **A11 · Trust & Access.** Extend the existing demo reviewer session with an adjacent moderation tab. Brand Access Requests retain their principal and workflow.
12. **A12 · Queue.** Filter by reference, status, target type, category and assignment. Sort by submission time and stable reference. Counts derive from maintained status buckets and the queue returns ten narrow summary rows.
13. **A13 · Review detail.** Show allegation, source reference context, explicit evidence access, findings, decision controls and paginated audit history. Reviewers can request evidence clarification through the reporter response workflow.
14. **A14 · Reviewer access.** Every query and command revalidates the independent demo reviewer. Mutations check the case revision and operation identity. The UI freezes the intended revision when a decision is selected.
15. **A15 · Decisions.** Start and assign, request information, resolve, dismiss, warn, restrict social access or review visibility, reverse, reopen and add notes. Reasons are required for material decisions and the UI confirms enforcement, dismissal, resolution and reversal.
16. **A16 · Enforcement scope.** Reversible social restrictions suppress new professional interactions while review restrictions suppress the exact review. Multiple active restrictions are evaluated together. The local policy has manual reversal and no expiry or permanent penalty.
17. **A17 · E01–E03.** Social restrictions are separate from underlying workspace approval. They affect E02 discovery, connection actions, commercial initiation and E03 access or sending. Reporting, blocking, existing business obligations and the workspace remain available.
18. **A18 · E04.** Current restrictions invalidate the cached E04 summary and exclude the affected review from visible counts, sums, averages and distribution. Reversal restores a review only if its existing publication and completion remain valid.
19. **A19 · Commercial access.** The case journal is separate from B10/B11 agreements, compensation, commitments, deliverables, approvals and history. The local restriction does not change any balance or settlement.
20. **A20 · Audit.** The append-only application journal records actor, case, operation, revision and timestamp. Records distinguish notes, decisions, information requests and evidence access. Prior findings are preserved when a restriction is reversed.
21. **A21 · Events.** Derive stable submission, information, resolution, restriction and invalidation metadata. Submission and enforcement events stay internal. Safe status notices route to the reporting party. Future notification projections must remove internal actor and routing metadata before delivery.
22. **A22 · Persistence.** Creator, Brand and demo Admin share one versioned journal. Replay validates schema, historical actor bindings and transitions. New commands serialize on the existing E01 Web Lock and refresh same-origin subscribers after successful persistence.

## Authorization and disclosure

- **Reporter.** Current scoped authority before each command; own party report history and responses only. Can withdraw while submitted. Historical message selection rechecks the conversation pair and selects counterpart-authored rows only.
- **Reported party.** Applicable own notices and current restriction scope. No case allegation, reporter identity, message evidence, internal note or case assignment.
- **Reviewer.** Independent, current demo reviewer session on every access. Queue summaries have no text. Opening detail exposes the allegation and reasoned case history. A separate, revision-checked and audited action exposes selected evidence.
- **Underlying source.** The E03 message, E04 review, E01 grant and B10/B11 commercial record remain independent. This makes restriction reversal an access decision rather than source-record reconstruction.

## Files and local policy

- Domain and persistence — `lib/moderation/{model,storage,local}.ts`.
- Shared authorization and evidence consumers — `lib/{connections,messaging,reputation}/{model,local}.ts` and `lib/trust-access/browser.ts`.
- Participant UI — `components/ccb/{reporting.tsx,reporting.module.css,ccb-app.tsx,sidebar.tsx,connections.tsx,workspace-pages.tsx,execution-workspace.tsx,messaging.tsx,reputation.tsx,organization-networking.tsx}`.
- Demo Admin — `components/trust-access/{demo-admin-workspace,moderation}.tsx`.
- Verification — `tests/moderation.test.mjs`, `scripts/{verify-moderation-browser,benchmark-moderation}.mjs` and the evidence directory.
- Engineering — master progress, shared extension roadmap and applicable audit inventories. Inventory is based on observed edits in the local application. Git metadata is unavailable.

Category applicability, selection limits, manual reversal, social scope and unreviewed withdrawal are provisional. The local demo shares storage on one browser origin. Production requires server-side authorization, transaction locking and policy approval for retention, suspended-user safety access, appeals and reviewer role separation. [Verification](verification/VERIFICATION.md) · [DA01–DA10 handoff](PRODUCTION-HANDOFF.md)

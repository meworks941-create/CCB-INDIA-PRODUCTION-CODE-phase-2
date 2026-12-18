# E04 — Mutual Ratings, Reviews & Reputation

Use **Collaborations** or **Content Approvals** to review a completed engagement. **Home → Reviews** shows received published reputation and the account's submitted reviews. Current profile permissions also govern reputation in Creator discovery and authenticated Creator and Brand profiles.

## Capabilities

1. **A01 · Identity.** A review is identified by immutable B11 collaboration ID and reviewer side. It retains the canonical Creator ID, Brand organization ID, completion event ID and actual submitting account.
2. **A02 · Eligibility.** The adapter requires an unambiguous B11 collaboration with a valid B10 agreement, fulfilled execution, terminal in-progress-to-completed event and matching completed application transition. A legacy or external deal, duplicate record, cancelled campaign or unfinished agreement cannot supply proof. Each Creator has a separate completion even on the same campaign.
3. **A03 · Mutual directions.** Creator and authorized Brand organization account independently rate the other participant. The actual actor is attributed internally.
4. **A04 · Uniqueness.** One review per collaboration and side. The same Brand organization shares its slot across authorized employees. A later collaboration has its own slots.
5. **A05 · Feedback.** Accept an integer 1–5 and written feedback up to 2,000 UTF-16 code units. Reject empty, invisible-only, oversized or malformed submissions. Preserve regional languages, line breaks and emoji. Render as React text.
6. **A06 · Publication.** Release both when both eligible parties submit, or release one after 14 days from verified completion. A late first submission publishes at submission. Local processing runs on open, focus, a 30-second check and authorized retrieval. No submission deadline applies locally.
7. **A07 · Confidentiality.** Pending text and stars appear only in the reviewing party's own submission views. Counterpart reputation, counts, distribution and discovery have no pending contribution. Pending events have no recipient.
8. **A08 · Retries.** The operation ID is globally unique in the local journal and bound to collaboration, completing evidence, side, actor, rating and body. An identical successful retry creates no extra review or event.
9. **A09 · Math.** Sum integer stars and divide by eligible published count. Report five raw frequency counts and percentages. Display the average to one decimal. Empty averages are null.
10. **A10 · Consistency.** Rebuild from the canonical versioned journal and current completion evidence. Invalid storage fails closed. Restriction or changed completion eligibility excludes the review at projection; production moderation owns the authorized restriction input.
11. **A11 · History labels.** Always display the exact count with the rating. One through four reviews display Limited review history. Five or more display Established review history. These labels describe volume only.
12. **A12 · B05 independence.** Subjective feedback remains separate from measured evaluation, matching, reliability and analytics consent. The existing B05 weights and provider data are independent.
13. **A13 · Creator visibility.** The owner can see received reviews and authored activity. Brand viewers receive current E01/E02-authorized profiles and summaries. C14 continues to govern analytics independently.
14. **A14 · Brand visibility.** Creator viewers can see permitted Brand summaries, distributions and paginated published reviews through professional profiles. Brand-authored reviews expose organization identity.
15. **A15 · Social restrictions.** A block or disconnection preserves completion, review submission and own review status through the business boundary. A block hides ordinary profiles and corresponding detailed review text from normal published lists. The valid review may still contribute to an otherwise permitted aggregate. No messaging is restored.
16. **A16 · Entry points.** Review forms are attached to B11 completed collaboration views. The Reviews workspace displays received and submitted activity with distinct pending and published states.
17. **A17 · Retrieval.** Use collaboration/direction, author, pending and published-subject indexes. Build the reputation projection once per data revision. Sort published history by publication time then review ID. Return five authorized records per page.
18. **A18 · E05 boundary.** Typed review, party and collaboration report references plus a restriction predicate are available for later authorized moderation. E05 owns decisions, evidence access and appeals.
19. **A19 · Events.** Stable metadata events exist for submission, publication and changes to reputation. Only published review events carry a potential recipient. No events carry stars or feedback.
20. **A20 · Persistence.** One browser-local journal serves both roles using the existing E01 coordination lock. Commands re-resolve current E01 authority and current canonical completion. Other tabs observe storage updates. Browser-local persistence has fixture-only integrity and finite capacity.

## Calculation fixture

The ratings 5, 5, 4, 3 and 5 sum to 22. The average is 4.4 across five reviews. From one through five stars, counts are 0, 0, 1, 1 and 3. The shares are 0%, 0%, 20%, 20% and 60%. Pending one-star feedback changes none of these results. Release changes the count to six, sum to 23 and average to 23/6, displayed as 3.8. Restricting the sixth review restores the original result.

## Changed files

- Eligibility, domain and local adapter — `lib/reputation/{eligibility,model,local}.ts`.
- UI — `components/ccb/reputation.tsx` and `reputation.module.css`. Integration across the app shell, sidebar, B11 execution, connections, Creator search, profile drawers, messaging profile and organization workspace is under `components/ccb/`.
- Verification — `tests/reputation.test.mjs`, `scripts/benchmark-reputation.mjs` and `scripts/verify-reputation-browser.mjs`.
- Engineering — shared roadmap, master progress, functionality, algorithm, integration, security, backend readiness and verification inventories. The inventory reflects observed edits in the Creator–Brand application. Git metadata is unavailable for an authoritative diff.

Publication timing, editing and withdrawal, detailed review visibility after blocking, retention and moderation require product approval. The numeric review-history labels and text cap are local presentation and technical decisions. [Verification](verification/VERIFICATION.md) · [DA01–DA10 handoff](PRODUCTION-HANDOFF.md)

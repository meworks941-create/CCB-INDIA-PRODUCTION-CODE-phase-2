# P03 professional networking and Creator disclosure

Verified Supabase identity and the canonical workspace supply the actor for every operation. The authenticated Connections, Discover Creators and Agent Discover Brands pages use the same E02 workspace styling and lifecycle labels as the isolated interface. Received, sent, connected, blocked, discovery and messaging-recipient reads are bounded to 20 rows plus one keyset lookahead. The current operational views use no browser persistence.

| Pair | Connections | Messages | C14 private analytics |
| --- | --- | --- | --- |
| Creator–Brand | Permitted | Eligible accepted connections | Creator-selected, published, current Brand consent and eligible evidence |
| Creator–Creator | Permitted | Disabled | Disabled |
| Agent–Creator | Permitted | Eligible accepted connections | Disabled |
| Agent–Brand | Permitted | Eligible accepted connections | Disabled |
| Brand–Brand, Agent–Agent and self | Disabled | Disabled | Disabled |

E02 commands reuse the existing unordered pair, attempt, transition, directional block and operation receipt records. The application submits the current revision. The installed pair lock, exact attempt position and normalized operation fingerprint decide the write. A block suppresses ordinary discovery and messaging. Removing a block never restores an accepted relationship. Commercial history is outside the mutation.

Creators can edit the private draft, select supported professional sections and Instagram references, manage media-kit sections and analytics permissions, and publish or unpublish. Publication creates an immutable snapshot and moves the head. Changing the draft leaves the current publication intact. The published and current metric selections intersect on every read. Both E06 preview modes use the same read-only publication projection as an eligible Brand, without creating a relationship. The approved C14 validator, reference parser, inference protection and SafePortfolio renderer are reused. The media kit composes the same projection. Contact email and verified collaboration evidence are unavailable in this increment. The internal portfolio and media-kit routes require an eligible signed-in viewer. They expose no public registration or sharing policies.

The profile reads use the existing reader. Mutations use the P02 command login and transaction-local verified identity, with no direct table writes. [P04 Realtime and SQL inventory](../P04-messaging-realtime/README.md)

## Hosted database verification

The supplied rollback-only harness verified forbidden pairs, actor and conversation ID isolation, request/message retries, exact read positions, directional blocks, portfolio draft isolation, current Brand-only consent, both owner preview modes, revocation, unpublication and pool cleanup. The draft, grant and event fixtures were rolled back. Browser-authorized test interactions are independent of those SQL fixtures. The test suite exercises C14’s evidence and unavailable-data paths with explicitly controlled observations. Live Instagram observations remain pending P09–P11.

The database timings include network round trips to the pinned internal project's session pooler. The small data set uses ten existing internal participants and uncommitted verification records.

| Read | Samples | Median ms | p95 ms |
| --- | ---: | ---: | ---: |
| Professional discovery | 10 | 69.5 | 100.9 |
| Connection requests | 10 | 75.3 | 100.9 |
| Connected list | 10 | 62.2 | 99.6 |
| Published portfolio projection | 10 | 67.3 | 79.1 |

[Detailed assertions and plans](database-results.json) · [P04 and two-session tests](../P04-messaging-realtime/README.md)

## Actual account verification

The authenticated workspace sweep passed 73 checks with all ten reserved identities and checked the shared Brand and Agent navigation. Separate Chrome profiles exercised Creator 01 and Brand 01, Creator 02 and Creator 03, Agent 01 and Creator 01, and Agent 02 and Brand 02. Creator 04 and Brand 03 exercised received, declined and withdrawn requests. The application excluded Brand-to-Brand and Agent-to-Agent discovery. Block, unblock and reverse block authorization were verified in the hosted rollback-only SQL checks.

The focused portfolio journey passed 22 Chromium checks. Creator 04 published a controlled draft, viewed the connected preview and restored the original blank headline after unpublishing. Brand 03 opened both authenticated publication routes and received 404 for both after unpublication. PostgreSQL retained the immutable controlled publication history behind the cleared head.

- [Actual publication journey](portfolio-browser.json) and [Creator owner preview](verification/1440-owner-preview.png).
- [Authorized Brand media kit](verification/1440-brand-media-kit.png).
- [Full original functionality matrix, including updated C14, E02, E03, E06 and E12 rows](../P02-identity-provisioning/workspace-coverage.csv).

## Remaining boundaries

Commercial collaboration evidence, approved contact sharing and actual Instagram observations require later integrations. The C14 metric engine was verified with controlled evidence in automated tests. The live database verified selection, eligibility and revocation independently. The hosted app returns unavailable analytics until authorized observations exist. External/public sharing policy is outside the internal workspace projections. Deep commercial controls from later increments retain the P02 unavailable states.

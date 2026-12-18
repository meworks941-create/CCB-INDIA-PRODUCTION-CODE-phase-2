# E06 handoff for DA01–DA10

## Canonical sources and API contract

No new persistent record is needed. Reuse the one Creator profile, C14 publication snapshot and consent, E01 identity/membership, E02 accepted relationships and directional blocks, E04 published reviews, E05 restrictions and existing authoritative C01–C04 evidence. Add future E07 field decisions within the same policy evaluation.

- **Actual Brand profile read.** Resolve the actor and its authorized organization from trusted server identity. Resolve the requested Creator, check current E01 membership, E02 pair and E05 restrictions, then return only the permitted C14 profile and E04 reputation. Retain existing commercial and public reads as separately scoped contracts.
- **Owner preview read.** Resolve the current Creator from trusted identity. Verify active eligibility and ownership of the requested profile. Accept only the two defined hypothetical viewer modes. Apply the same disclosure pipeline to that profile. The request cannot select a real Brand or override another API's identity, role or relationship.
- **Writes.** Use existing owner-authenticated profile update, publication and sharing preference routes. A preview response has no capability token, session change or write command. Returning the display response must never produce a Brand-view analytics event.
- **Response.** Shared portfolio display DTO, nullable reputation result with exact aggregate and bounded history, and basic/connected/unavailable access. Actual surfaces may additionally render separately authorized real actions. Keep B05 authorized analytical detail on its own surface.

## Field disclosure

- **Both eligible Brand contexts.** Published identity and ordered sections, compatible professional references, explicitly published contact/link fields, currently allowed C14 metrics, and authorized current E04 reputation. Apply identical rendering and value formatting.
- **Connected context.** Eligible relationship-specific affordances. The actual connection date depends on the actual pair. Generic preview cannot claim a date or a particular viewer's permissions. Connected status alone supplies no additional analytics, contact fields or correspondence.
- **C14-dependent.** Include metrics, permitted professional references and public collaboration examples only through the existing snapshot and current grants. Keep dependent analytical outputs scoped to their dedicated surface and re-evaluate on revoke.
- **Owner-only or separately scoped.** Unpublished drafts, source analytics, planning, experiments, private recommendations, diagnostics, contact details outside the published selection, messages, administrative evidence, unpublished feedback and commercial terms. The preview DTO excludes them.
- **Reputation-dependent.** E04 aggregates currently eligible published reviews. E05 excludes restricted reviews. The E04 history policy excludes blocked evidence details. No visibility is granted by a historical rating or a moderation case.
- **E07-dependent.** Once E07 supplies authoritative decisions, omit viewer-specific fields whose entitlements are unknown in an owner scenario. An eligible generic viewer is insufficient evidence of an entitlement.

## Freshness and retrieval

Resolve authorization and data from a consistent snapshot at read time. Recheck E01 membership, E02 blocks, E05 scope and C14 consent before exposing cached data. If a revision changed during preparation, obtain current policy and rebuild the response or deny. Revoke affected subscriptions and export capabilities when permissions change.

Cache by Creator/profile revision, viewer context, applicable actor and organization for actual reads, publication and grant revisions, relationship/security revision, reputation/restriction revision, entitlement policy version and source evidence time. Cache keys for generic preview must never match permission-bearing actual tenant keys. Keep payloads short-lived and private. Invalidation should re-read the canonical records instead of distributing private data in events.

Reuse indexes for profile owner, pair and current membership, dataset-date and account windows, published reviews by subject/time/stable ID and active restrictions by subject or review ID. Fetch a bounded authorized profile projection and paginated feedback from the applicable subject. Avoid per-Brand profile copies and persistent hypothetical relationships. Browser-local verification covers fixture behavior. Production requires server-enforced ownership, consistency, projection invalidation and separate authorization for all writes.


## E12 integration

Local E12 extends the shared participant contracts to Agent organizations. See [E12 implementation](../E12-participants/README.md) and [the generalized production handoff](../E12-participants/PRODUCTION-HANDOFF.md) for ownership, recipient eligibility, legacy relationships and verification.

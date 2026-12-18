# E06 — View as Brand & Profile Transparency

From **Business → My Portfolio**, open **View as Brand**. Choose **Not connected** or **Connected** to inspect the professional profile. **Analytics sharing** opens the existing C14 settings, and **Exit preview** returns to the portfolio editor. New fields and grants follow the existing C14 publish step. Removing a grant takes effect immediately.

## Capability record

1. **A01 · Owner check.** The current Creator session and immutable owner ID must match the canonical profile. E01 account eligibility and E05 profile restrictions are checked before projection.
2. **A02 · Contexts.** A typed union represents the two hypothetical relationships. The mode lives in component state and creates no Brand, member or relationship row.
3. **A03 · Projection.** Actual Brand reads check E02 using the actual Brand viewer and relationship. Owner previews check the current Creator session first. Both invoke the same C14 professional profile builder and E04 reputation projection.
4. **A04 · Safe execution.** Preview output contains only read data and a relationship-access label. It carries no Brand actor, organization, authorization credential or mutation context.
5. **A05 · Basic view.** The established published identity, available professional sections, permitted references, C14 metrics and current E04 reputation appear for an eligible unconnected Brand. The preview illustrates Connect.
6. **A06 · Connected view.** The same consent policies apply after acceptance. The preview illustrates Message and Connected. The generic scenario has no actual partner or historical connection date.
7. **A07 · Sharing changes.** The existing C14 policy and published snapshot determine the fields. Grant additions follow publication. Revocation removes released metrics and dependent B05 evaluation output. Sharing opens the original editor section.
8. **A08 · Private data.** C14 emits its allowlisted portfolio DTO. The profile renderer and owner preview omit B05 evaluation detail. Private growth plans, experiments, recommendations, diagnostics, messages, administrative evidence and commercial terms are outside the read model.
9. **A09 · Reputation and moderation.** Both paths share E04's published summary, bounded review history and own-party restrictions. E05 suppresses restricted reviews and can deny the entire profile.
10. **A10 · Limits.** The header explains the generic eligible Brand scenario. Actual membership, account state, blocks, actual connection dates, commercial scope and future entitlements can affect a specific Brand.
11. **A11 · Shared rendering.** Both paths use the same professional profile wrapper, SafePortfolio layout and reputation display. Brand action controls are supplied separately in actual views.
12. **A12 · Read-only.** Preview actions are disabled examples. Paging changes local page state. No preview command launches Brand messaging, creation, invitation, saving, reporting or review.
13. **A13 · Navigation.** The owner can enter and exit through My Portfolio and jump directly to the existing C14 sharing section. Existing publish, edit and media-kit controls retain their ownership.
14. **A14 · Unavailable fields.** Unpublished and restricted profiles get an unavailable state. Missing measurements are omitted. The deterministic test verifies that a legitimate zero remains visible.
15. **A15 · Retrieval.** The portfolio uses prepared C14 evidence, a memoized input and one target. E04 shares a revision-keyed index, memoized summary and bounded history. Browser updates, focus and a 30-second check refresh the view. The C14 date rollover is reused.
16. **A16 · Entitlements.** E07 can add authoritative field-level access to the shared projection. Any viewer-dependent entitlement whose value is unknown in a generic scenario should be omitted.
17. **A17 · Isolation.** Leaving the view, changing account or logging out discards the displayed context. Fresh reads independently bind to the current Creator session. No preview permission or payload is persisted.
18. **A18 · Handoff.** The API boundary distinguishes actual Brand requests, owner-preview requests and separate write services. See the [DA01–DA10 design handoff](PRODUCTION-HANDOFF.md).

## Changed files

- Profile and authorization — `lib/connections/{model,projection,preview-browser}.ts`, `lib/portfolio-projection.ts` and `lib/reputation/local.ts`.
- UI — `components/ccb/{view-as-brand,published-creator-profile,creator-portfolio,ccb-app,workspace-pages,reputation}.tsx` and `app/globals.css`.
- Verification — `tests/view-as-brand.test.mjs`, `scripts/{verify-view-as-brand-browser,benchmark-view-as-brand}.mjs` and the evidence directory.
- Engineering — roadmap, master progress and relevant inventories. This inventory reflects observed edits in a workspace without authoritative Git metadata.

Generic connected preview is a statement of possible access under current rules. It provides no Brand-specific assurances and cannot account for an unknown tenant's actual relationship, restrictions or future subscription plan. [Verification and measurements](verification/VERIFICATION.md)

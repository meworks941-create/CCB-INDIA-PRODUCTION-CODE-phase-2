# P06 · Negotiations and agreements

The real Brand and Agent workspaces use the shared B10 NegotiationWorkspace with a participant-specific adapter. Creator uses the same offer history. The authenticated application and collaboration screens both handle invitations. B10 normalization enforces currency, package or itemized pricing, deadlines, timezone, quantities, instructions and revision allowances. An accepted invitation or selected application can open negotiation. Neither constitutes commercial consent.

## Persistence and authority

The restricted negotiation command resolves the actual campaign, checks both participants, takes the campaign lock before charging capacity and verifies the expected negotiation revision and current offer. Proposals append collaboration_offers, offer_deliverable_lines and offer_price_lines. Each account accepts only for its own eligible participant. A counteroffer supersedes old consent. The current proposer can withdraw, and the other participant can decline. Terminal offers remain read-only. A new acceptance cannot reuse a withdrawn version. Existing identical commands replay through operation_receipts.

Two exact offer_acceptances create one accepted_agreements row. The same transaction checks slots and limits, applies the installed contractual budget guard, materializes units and creates one unpaid campaign_payment_obligations reference for the actual commercial organization. INR is counted in integer paise. An Agent incurs its own internal reference. There is no representation authority, collection, fee calculation, provider receipt or payment.

## Verification

- Authenticated Brand 01 with Creator 01 and Agent 01 with Creator 02 each negotiated ₹500 then ₹525 and accepted the counteroffer. [Desktop and mobile captures](../P07-collaboration-execution/verification/) include both offer versions, agreement and applicant review.
- [Parallel sessions](../P05-campaigns-applications/races.json) exercised competing proposals, acceptance retries and two ₹600 agreements competing for ₹1,000. Only one committed. The read-back found one unit, one obligation and ₹600 committed. The separate one-slot test races invitation acceptance at selection.
- [Rollback scenarios](../P05-campaigns-applications/campaign-check.json) cover immutable revisions, stale decisions, counteroffers and two-unit handoff. [Protected history audit](../P05-campaigns-applications/audit.json) checks the payer, both parties after a block and unrelated accounts.

See the [combined report](../P05-P08-VERIFICATION.md) for migration inventory, access boundaries, performance and limits.

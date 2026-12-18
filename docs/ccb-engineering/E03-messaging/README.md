# E03 — Private Messaging & Conversation Management

Open **Home → Messages** in either workspace, or select **Message** on an accepted connection or an authorized profile. An E01-approved exception organization can use the same inbox through its organization workspace. The Creator–Brand demo shares one origin-local record per pair.

## Capability record

1. **A01 — Identity.** The conversation ID is the canonical serialized E02 pair. The Brand organization owns its side. Every durable message records sender party and actual actor.
2. **A02 — Creation.** Either connected participant may open the same empty view. Only a successful first send persists a record. E01 and E02 determine who can open it.
3. **A03 — Message record.** Each text message records immutable ID, conversation, sequence, actor, operation, content kind and timestamp. Participant projections include content, sequence, timestamp and own-party attribution.
4. **A04 — Text.** Preserve whitespace, line breaks, languages and emojis. Require a visible character and reject unsupported control characters. The technical cap is 4,000 UTF-16 code units. Oversized input stays visible until corrected.
5. **A05 — Links.** Recognize explicit HTTP(S) addresses, reject URL credentials, control/format characters and backslash-dependent links, and render other content as React text. Links open with opener and referrer protections. The browser starts no link preview or media fetch. Protocol checks establish link format only.
6. **A06 — Fresh authorization.** LocalMessaging re-resolves the tab session, current E01 grants and E02 relationship before each read or mutation. Sends verify the current connection revision under the same Web Lock used by E01/E02 writes.
7. **A07 — Sequence and retries.** Per-pair sequence breaks timestamp ties and advances across clock regressions. An actor/side/participant/operation tuple within the pair deduplicates exact retries and rejects conflicting reuse.
8. **A08 — Inbox.** Filter authorized pairs first. Use participant names, latest text preview, date, unread count and availability. Order by latest timestamp and stable conversation ID, with 12 entries per page.
9. **A09 — History.** Load the most recent 30 items, then page backward with an exclusive sequence cursor. The pane restores its scroll position when older rows are inserted. It follows the tail when already at the end.
10. **A10 — Read position.** Keep one monotonic position per member, per conversation. Count counterpart messages after that position using binary search. Read advances when the open history reaches the latest messages in the visible tab. Brand colleagues share the organization sender side and keep independent unread positions.
11. **A11 — Removal.** An eligible former participant can read prior history with messaging disabled. This temporary policy needs owner approval for production. Agreements retain their existing access rules.
12. **A12 — Blocks.** Either direction removes ordinary history, previews and unread counts for both sides. Render a neutral unavailable state and drop active draft and thread state. Unblocking can restore authorized read-only history. Sending requires a fresh accepted connection.
13. **A13 — Tenant isolation.** Determine actor and organization from the current authorized workspace. Read and send operations require the same scope after membership changes. Existing pair data is retained when members change.
14. **A14 — Management.** Inbox search covers participant names. Use unread filtering, inbox navigation and the participant profile for current E02 actions. Brand viewers of a published Creator use the existing authorized C14 portfolio projection.
15. **A15 — Synchronization.** The browser adapter refreshes on same-tab messages, cross-tab storage changes, E01/E02 changes and focus. Creator and Brand see the same local history. Tab identity and account switches isolate in-memory views.
16. **A16 — Composer.** Desktop Enter submits, Shift+Enter inserts a line break, and touch devices use the visible Send button for submission. Lock against rapid repeat submits, preserve recoverable unsent text and retry with the same operation ID.
17. **A17 — Commercial boundary.** B10 terms and B11 delivery, submission and approval evolve through their original operations. Text and hyperlinks carry no business authorization.
18. **A18 — E05 references.** Typed participant, conversation and exact-message references are available to future reporting. A scoped reviewer must receive only the evidence authorized for the specific report. See the handoff for the evidence predicate.
19. **A19 — Events.** Derive one conversation-created event from the first send and one message-persisted event per sequence. Only message-persisted has a recipient. Reuse E02 permission changes as internal messaging invalidation. Read state changes drive local refresh and generate no notification.
20. **A20 — Persistence.** Store one versioned authenticated-workflow demo record per pair with platform-local Web Locks and structural recovery validation. The domain is independent of the browser and the adapter exchanges participant projections with React.

## Authorization and lifecycle

- **Accepted and eligible.** Open a conversation, read its existing history, update personal read position and send against the current connection revision.
- **Pending or disconnected.** An eligible participant may read an existing conversation by provisional policy. Opening an empty history or sending requires acceptance.
- **Blocked in either direction.** Ordinary inbox, history, previews, read state and sending are unavailable. Retained records are reserved for future authorized retention and reporting policy.
- **Unauthorized or revoked.** Deny all messaging operations. Entering the workspace previously supplies no lasting grant.
- **New acceptance.** Both eligible parties recover access to the same conversation and may send against the new revision.

## Changed files

- Domain and adapter — `lib/messaging/{content,model,local}.ts`.
- Messaging UI — `components/ccb/{messaging.tsx,messaging.module.css,message-entry.tsx,organization-networking.tsx}`.
- Workspace integration — `components/ccb/{ccb-app,sidebar,connections}.tsx` and `components/trust-access/applicant.tsx`.
- Verification — `tests/messaging.test.mjs`, `scripts/{verify-messaging-browser,benchmark-messaging,brand-browser-harness}.mjs` and [evidence](verification/VERIFICATION.md).
- Engineering records — master progress, shared roadmap, and applicable shared, Creator, Brand, algorithm, security, integration, verification and backend-readiness inventories.

The file list comes from observed edits in the workspace. Git metadata is unavailable. Browser storage supplies local synchronization, with practical capacity bounded by browser quota. Production policy and integration are covered in the [DA01–DA10 handoff](PRODUCTION-HANDOFF.md).

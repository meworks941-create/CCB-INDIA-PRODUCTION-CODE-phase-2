# Shared functionality inventory

| Function | Evidence | Status and limitation |
| --- | --- | --- |
| Application shell and page routing | `components/ccb/ccb-app.tsx` | In-app page state, not URL/deep-link routing for private modules |
| Demo login and role switching | `demo-login.tsx`, `ccb-app.tsx` | Fictional sign-in with E01 local subject, membership and grant checks; production enforcement pending |
| Navigation | `sidebar.tsx`, `command-palette.tsx` | Role-specific lists and command navigation; visible page verification pending |
| Shared campaigns/applications/content | `lib/ccb-data.ts`, callbacks in `ccb-app.tsx` | Same-browser cross-workspace data model |
| Browser persistence | `ccb-app.tsx` storage effects; `lib/collaborations/persistence.ts` | Existing local storage snapshot; C13 validates optional owner-scoped workflow metadata and recovers accepted-application synchronization. No cross-device sync, transactional concurrency, production authorization or account isolation |
| Portfolio and media kit routes | `app/portfolio/[handle]/page.tsx`, `app/media-kit/[handle]/page.tsx` | HTTP 200 verified for `/portfolio/anil` and `/media-kit/anil` |
| Charts | `charts.tsx` | Reusable Recharts components; source series includes synthetic 90-day points |
| Dialogs/forms | `action-dialogs.tsx` | Interactive local forms; field-level validation varies |
| Notices/toasts | `ccb-app.tsx` and page callbacks | Many actions produce local success feedback; these do not prove remote persistence |
| Print/export | Business workspace uses `window.print()` and clipboard copy | No browser print-isolation test; dashboard may be included unless CSS isolates it |
| Shared utility | `lib/utils.ts` `cn()` | Tailwind class merge only |
| Production analytics | `app/layout.tsx` | Vercel Analytics component renders only in production; deployment/configuration unverified |

Private Creator and Brand workspaces are client-rendered within `/`. Account, settings and privacy controls are not server-enforced.

## E01 shared platform extension

E01 adds a shared identity directory, current Brand authorization, applicant status and the local demo Admin Trust & Access section. Storage and cross-user enforcement in the workspace demonstration are local. [E01 implementation](../ccb-engineering/E01-trust-access/README.md)


### E02 local implementation

One Creator and Brand organization pair owns its versioned request, participant-relative state and independent directional blocks. [Engineering package](../ccb-engineering/E02-connections/README.md)


### E03 local implementation

E03 adds shared private conversations scoped to canonical E02 pairs. Disconnection leaves eligible history read-only and either block excludes both sides from ordinary access. [Engineering package](../ccb-engineering/E03-messaging/README.md)


### E04 local implementation

Mutual reviews use canonical completion evidence, provisional double-blind publication, exact aggregate counts and current profile authorization. [Engineering package](../ccb-engineering/E04-reputation/README.md)


### E05 local implementation

E05 adds a case lifecycle, bounded evidence, reporter projections, independent demo reviewer decisions and reversible social and review restrictions. [Engineering package](../ccb-engineering/E05-moderation/README.md)

E11 projects eligible committed events into one in-app notification system for Creator, Brand and Agent, with separate applicant, reviewer, finance and operator access. It adds local reminder evaluation and bounded retry. [Engineering package](../ccb-engineering/E11-notifications/README.md)


### E06 local implementation

E06 adds owner-only, non-persistent profile transparency with a typed hypothetical context and shared rendering. [Engineering package](../ccb-engineering/E06-view-as-brand/README.md)

### E07 subscription management

Creator subscriptions belong to accounts and Brand subscriptions belong to organizations. [Code-based feature allocations and operations](../ccb-engineering/E07-entitlements/ALLOCATION-MATRIX.md)


### E08 · Subscription billing

Both subscription workspaces share exact-money, charge verification and coverage processing. Billing history and management require owner-specific authority. [E08 feature and verification records](../ccb-engineering/E08-billing/README.md)

# Account entry and workspace consistency

## Root causes

- The account popover styled button descendants. Adjacent anchor elements rendered as inline text without row layout or spacing.
- The Creator sign-in screen used the workspace login card. Brand and Agent sign-in used the Trust & Access shell, which had its own typography and broad button styling.
- `/professional-network` mounted a standalone Trust & Access shell. Its solid button rule reached the Connections tabs, whose active text was styled for the light workspace tab background.
- The peer fixture redirected away from the Creator shell. The account list also omitted a direct Agent demo entry, making account selection depend on separate routes. Screenshot checks now assert session actor, workspace type and displayed identity together before capturing a signed-in screen.

## Corrected routes

| Route | Behavior |
| --- | --- |
| `/` | Shared workspace shell and structured account popover. Each Creator, Brand and Agent demo is labeled. Settings, sign-out and registration/sign-in links use distinct rows. Demo Admin entry is shown in development only. |
| `/?sign-in=1` | Shared Creator and Brand demo email/password form, with role-specific entry links for Brand access and Agent account registration. |
| `/brand-access` | Shared sign-in layout with existing E01 business email eligibility, password verification and access-request flow. |
| `/agent-access` | Same sign-in layout and controls. The Agent registration receipt, fixture membership check and email/password verification use the existing E12 path. |
| `/professional-network` | Redirects to `/?workspace=creator&page=Connections`. The active Creator keeps their identity. Ananya Rao is a separate Creator demo with its own identity and only the supported account and networking screens. |

The Agent demo shortcut uses the existing controlled Agent registration and sign-in function on loopback. It does not select a Brand or bypass the existing organization checks. Switching between accounts retains the existing participant, organization and subscription keys. The secondary Creator demo does not read another Creator’s Action Center or write the shared demo snapshot. Existing relationship and message authorization still decide which actions and conversations appear. No persisted field, payment rule or database contract changed.

The account menu and login screens reuse `AccountEntryRow`, role labels and demo account definitions. Creator, Brand and Agent sign-in reuse `AccountAuthLayout` and the existing Button and field styles. Creator networking reuses `CcbApp`, Sidebar, the shared header, Connections, Messaging, Reviews, reporting and the scoped subscription view. The [commercial parity matrix](../E12-participants/AGENT-BRAND-PARITY.md) describes the shared Brand and Agent components.

## Before and after

The text attachment referenced two owner screenshots. The supplied attachment folder contained the text only, so the before column links captures of the actual pre-fix local optimized build. After captures come from the corrected optimized build.

| Interface | Before desktop | After desktop | Before mobile | After mobile |
| --- | --- | --- | --- | --- |
| Account dropdown | [1440 px](before/verification/1440-dropdown.png) | [1440 px](optimized/verification/1440-dropdown.png) | [375 px](before/verification/375-dropdown.png) | [375 px](optimized/verification/375-dropdown.png) |
| Creator peer networking | [1440 px](before/verification/1440-creator-peer.png) | [1440 px](optimized/verification/1440-creator-peer.png) | [375 px](before/verification/375-creator-peer.png) | [375 px](optimized/verification/375-creator-peer.png) |
| Agent sign-in | [1440 px](before/verification/1440-agent-auth.png) | [1440 px](optimized/verification/1440-agent-auth.png) | [375 px](before/verification/375-agent-auth.png) | [375 px](optimized/verification/375-agent-auth.png) |

| Verified journey | Desktop | Mobile |
| --- | --- | --- |
| Creator email and password | [1440 px](optimized/verification/1440-creator-auth.png) | [375 px](optimized/verification/375-creator-auth.png) |
| Brand sign-in | [1440 px](optimized/verification/1440-brand-auth.png) | [375 px](optimized/verification/375-brand-auth.png) |
| Agent registration | [1440 px](optimized/verification/1440-agent-registration.png) | [375 px](optimized/verification/375-agent-registration.png) |
| Brand overview | [1440 px](optimized/verification/1440-brand-overview.png) | [375 px](optimized/verification/375-brand-overview.png) |
| Agent overview | [1440 px](optimized/verification/1440-agent-overview.png) | [375 px](optimized/verification/375-agent-overview.png) |
| Brand campaign analytics | [1440 px](optimized/verification/1440-brand-analytics.png) | [375 px](optimized/verification/375-brand-analytics.png) |
| Agent campaign analytics | [1440 px](optimized/verification/1440-agent-analytics.png) | [375 px](optimized/verification/375-agent-analytics.png) |
| Agent discovers eligible Brands | [1440 px](optimized/verification/1440-agent-brand-network.png) | [375 px](optimized/verification/375-agent-brand-network.png) |
| Creator peer mobile navigation | | [375 px](optimized/verification/375-creator-peer-navigation.png) |

## Changed files for the account entry correction

- `app/agent-access/page.tsx`, `app/professional-network/page.tsx`, `app/globals.css`.
- `components/ccb/account-entry.tsx` (new), `components/ccb/ccb-app.tsx`, `components/ccb/demo-login.tsx`, `components/ccb/sidebar.tsx`, `components/ccb/workspace-entry.tsx`.
- `components/trust-access/applicant.tsx`, `components/trust-access/access.module.css`.
- `scripts/verify-account-entry-browser.mjs` (new), `scripts/verify-notifications-browser.mjs`, `scripts/verify-participants-browser.mjs`, `scripts/verify-trust-access-browser.mjs`.
- This report and screenshot directories. See the commercial parity matrix for the earlier parity changes in this increment.

## Verification

| Check | Result |
| --- | --- |
| Workspace tests | 775 passed |
| TypeScript and controlled optimized Next.js build | Passed |
| Account journey at 1440 and 375 px | 70 Chromium checks passed in each build |
| E01 Brand access and demo reviewer regression | 124 Chromium checks passed at each viewport |
| E12 participant workflow regression | 78 Chromium checks passed |
| Release scope regression | 38 Chromium checks passed |
| Commercial visual and functional parity | 338 Chromium checks per build. The optimized matrix was also repeated after the account entry changes. |

Run `node scripts/verify-account-entry-browser.mjs` against the loopback server set in `CCB_BRAND_DASHBOARD_URL`. Use `CCB_ACCOUNT_BUILD=optimized` to collect evidence from the controlled optimized build. The fixture keeps its browser profile separate from the developer’s.

The account correction retains the existing commercial screen copy. Some older campaign summary captions still contain malformed punctuation. The sign-in and networking captures show the corrected shared layout.

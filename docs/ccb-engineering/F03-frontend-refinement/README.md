# F03 · Product design review

## 18 December 2026 - Simplification and React identity correction

Use the first nine entries in [the local gallery](review.html) for the revised interface. The earlier captures below document the original review. Sharing now keeps locally edited switches through permission-list and focus refreshes. Other switches follow the saved revision. Portfolio controls remain accessible under Portfolio and media kit. Request controls use a separate identity. Campaign reports and completed collaborations also use distinct identities for sibling panels.

The correction pass sampled 24 development and 23 optimized role/page views at 1440, 320 and 375 pixels. Chromium exercised all three roles with console errors enabled. On Sharing, the checks covered the 17 switches, an unsaved toggle, request and focus refreshes, discard, and opening and closing portfolio controls. No database mutation or new permission grant was required. A transient Instagram read failure during concurrent checks cleared when Settings was reopened alone. TypeScript, the optimized build and 940 tests passed. The previous 132-destination inspection is historical evidence. This targeted pass did not rerun every conditional workflow.

Use the local snapshot `f02-closure-f03-simplified` for this revision. Owner visual approval remains pending.

## Original review

17 December 2026 · Internal engineering checkpoint · Owner visual decision pending

Open [the local comparison gallery](review.html) directly from the project folder. It compares eleven tasks at 1440 and 375 pixels. Images are local under `.tmp/ig-restoration` and contain internal account data. Keep the gallery and captures private. The gallery uses relative links, so retain the directory structure. F02 reference views live under `after/` and the fresh F03 baselines under `f03/before/`. Some captures reflect different session times.

For live review run `npm run dev` from the project directory and open the local address printed by Next. Use an existing internal account at `/login`, `/brand-access` or `/agent-access`. The built app can also be served on loopback with `node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3381` while the port is free. No deployment is required.

## Suggested review

- In Creator, open Overview and inspect the period changes and account trend. Open Audience Intelligence → Instagram insights → Followers and non-followers. Expand the comparison and try a phone width. Use Sharing or Settings → Analytics permissions for the 17 switches. Try Discard changes.
- In each workspace, open Drafts → Create draft and try Escape. In Content Studio, move between planning and submitted work. Try a deadline question in Copilot. It searches local guidance.
- In Brand or Agent, choose two profiles in Creator Comparison. Check recommendations, campaign fit, campaign status, the campaign editor, Applications and Campaign reporting. Agent also retains Discover Brands. No changes to commercial disclosure or role permissions.
- Use the account menu to switch Light, Dark and System. Try Ctrl+K, Escape and the mobile menu.

## Design rules and visual defect register

[Page register](pages.csv) maps every destination to the local captures in `.tmp/ig-restoration/f03/after/<stem>-1440.png` and `-375.png`. The linked F02 [functionality](../F02-product-design/restoration/functionality.csv) and [measurements](../F02-product-design/restoration/measurements.md) retain the detailed contracts. The following register groups issues by shared component. Severity concerns usability.

| ID and scope | Earlier problem | Correction | Desktop / mobile / appearance review | Limits |
|---|---|---|---|---|
| D01 · All roles, controls | High · touching actions, stretched buttons and stray chevron on bell | Consistent variants, contextual danger actions, form labels, target sizes and icon spacing | Light desktop and dark phone contact sheets, keyboard and touch checks | Native date and select popovers follow the OS |
| D02 · Creator analytics | High · touching prior, current and change values, dense metrics | PeriodComparison, dates, grouped bars, right-aligned exact values, narrow labeled rows, Overview deltas, trend typography | Both connected samples at all nine widths, both themes, table containment measured | Incomplete periods remain unavailable |
| D03 · Shared shell and campaign wizard | High · crowded navigation, six steps wrapping into five columns, cramped fields | Larger navigation targets, search and active states, six tracks, mobile active step and stacked fields | Menu, search, wizard and Escape reviewed on desktop and phones | Chromium device emulation |
| D04 · Drafts, Content Studio and private tools | High · always-visible entry form, scattered controls and generic record labels | List-first private libraries, task-specific search, archive where supported, focused native editor, cancel guard, separate collaboration review | Create and dismiss on all three roles, empty libraries, date fields, desktop and mobile themes | No live write or destructive exercise |
| D05 · Creator Sharing and professional directory | High · dense permission lists and competing actions | Section counts, labeled switches, request badges, discard feedback, permission context and deliberate withdrawal, profile controls | 17 switches, keyboard toggle and discard, leave warning, both themes, directory expansion | Commercial Instagram disclosure remains paused |
| D06 · Brand and Agent commercial workflows | High · checkbox column stayed narrow on phones, matrix left little space for values, campaign actions competed | Responsive application cards, profile selection, labeled comparison rows, status menu, delivery summary, campaign filters | Both roles, two-profile comparison, campaign management, wizard and reporting | Unshared fields stay unavailable |
| D07 · Copilot | Medium · plain help list | Local question search, role-specific task suggestions, results and direct links | Deadline search and no results in all roles, desktop and phone | Local search only |

### Component guidance

Use the tokens and screen-only rules in `app/workspace.css` with the existing Geist and Studio palettes. Use the default Button variant for the main task, outline or plain small buttons for alternatives, and a labeled icon for compact actions. Use 40px regular, 36px compact and 44px phone control targets, 4px spacing increments, 10px controls and 14–16px panels. Wrap actions before truncating labels. Supply an accessible name, visible focus and a text equivalent for status colors. Keep detailed definitions available.

Use WorkspaceEditor for a short focused edit. Keep task data and permission checks in the existing parent and server operations. Reuse LibraryEmpty for private collections. Show relevant recovery actions on failure and keep real synchronization feedback. Use tabular figures and numeric headers. Use a named, scrollable region for genuinely wide data or switch to labeled rows when comparison columns cannot fit.

Period labels follow the existing completed India-day windows. Grouped bars share a scale only for comparable measures. Different scales are called out. Zero baselines have no percentage growth. Engagement rate differences use percentage points. Missing data never becomes a zero-length measured value. Audience groups may overlap, so the comparison does not imply a 100% split. Retained trend, forecast, ranking and activity views continue to use the accepted data and engines.

## Verification and recovery

- The original 937 tests passed before refinement. All 940 passed after it, including three focused presentation checks. TypeScript no-emit and the optimized Next build passed with all 18 static pages generated.
- All ten existing internal accounts participated. The sweep used a representative account for each role across 51 Creator, 40 Brand and 41 Agent destinations. Nine additional account views covered the other sessions. There were 467 primary width samples and 81 additional samples. Every destination received a visual contact-sheet review at 1440 light and 375 dark. Critical surfaces also used 320, 390, 430, 768, 1024, 1280 and 1920. Selected captures were inspected at larger scale. Changes were rechecked by affected workflow, without repeating all baseline operations. No document overflow, flagged visible box overflow, or unwrapped controls under the 24px probe threshold remained in the sampled views.
- The appearance harness passed 28 checks per role including persistence, System changes, reduced motion, keyboard search, touch, menu and focus return. Two-frame appearance observations ranged from 20 to 38 ms in these local sessions. These are indicative samples only. Interaction checks passed for Creator (34), Brand (57), Agent (57) and public or restricted entry screens (47). Initial synthetic Copilot search ran too early. Chromium typing after hydration verified the result. The final two-profile test also checked mobile labels and horizontal containment.
- The authenticated screenshots are from the internal project only. No production, schema, credentials, provider permissions, retention, worker or algorithm changes. Advertising, direct Instagram publishing, real transactions and commercial Instagram disclosure remain disabled. No privileged identity was created. Anonymous demo Admin returned the restricted 404. The four earlier authorized Admin captures were visually reviewed without repeating privileged access.
- A page review covers the observed state. Conditional and destructive states, assistive technology on actual devices, cross-browser rendering and every possible dataset were not exhaustively rerun. Browser geometry checks complement visual review and cannot certify subjective quality. Private test account names and internal transaction warnings remain truthful.
- Reproduce with `node --test tests/*.test.mjs`, `node node_modules/typescript/bin/tsc --noEmit` and `node node_modules/next/dist/bin/next build`. The local Chromium scripts are `scripts/f03-visual.mjs`, `scripts/f03-interactions.mjs` and `scripts/f02-controls.mjs --f03`. They require the private account manifest, internal project settings, and loopback server. `node scripts/f03-register.mjs` checks the saved measurements and regenerates pages.csv.
- Recovery uses the existing snapshot utility. Separate local snapshots in `.tmp/ig-recovery` are named `f02-closure-f03-start`, `f02-closure-f03-controls`, `f02-closure-f03-commercial`, `f02-closure-f03-libraries` and `f02-closure-f03-final`. The prefix is required by the existing utility. Verify with `node scripts/f02-checkpoint.mjs f02-closure-f03-final --verify` before changing files. The verifier compares both copies to the manifest. Recovery requires the separately protected environment and dependencies. Keep the snapshots private. The original F02 checkpoint remains intact. P17 has not started.


## 18 December 2026 - Instagram refresh and date correction

See [application evidence and remaining checks](instagram-autonomy.md) and the [field register](instagram-coverage.md). The latest local recovery is f02-closure-f03-autonomous. Keep all captures and recovery files private.

## F03 interactive sharing and permission controls

See [visual summaries, granular permission mapping and verification](interactive-sharing.md). Local recovery is f02-closure-f03-interactive. Previous 17-switch descriptions are historical. There are now four primary switches and 17 individually editable choices. Owner visual review remains open.

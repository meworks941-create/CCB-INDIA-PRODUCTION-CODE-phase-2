# CR32 verification — 9 December 2026

- Focused C15 tests: **18 passed, 0 failed** using `node --test tests/campaign*.test.mjs`.
- Full suite: **306 passed, 0 failed**, preserving the 298-test takeover baseline and its 288 C01–C14 assertions.
- TypeScript: exit 0 using `node node_modules/typescript/bin/tsc --noEmit`. The project provides no lint script.
- Chromium: **31 checks passed** using `node scripts/verify-campaign-browser.mjs` and the existing CDP headless-browser harness pattern. Chrome needed the established execution permission override in this environment. The check used a temporary browser profile and made no external HTTP requests.
- Export: Chromium's real print compositor generated a three-page PDF from the document rendered by the print action. Windows PDF rendered each page for visual inspection. The header has the period, measurement basis, audience scope and timezone. The authorized 25,000 views, delivery completion and commentary appear. The unauthorized reach, interactions, objective, workspace controls and private detail are absent. Paragraphs fit the page margins and the final marker appears on page three. Native operating-system dialogs and physical printers were outside the headless run.
- Production build: the recorded build attempt failed at the existing Geist and Geist Mono requests to Google Fonts in `app/layout.tsx`. The user requested avoiding redundant retries. The current verification used the development server and its fonts.

The browser checks exercised Reports navigation, creation and editing, saved settings, 25,000 views, 5.5% paired interactions per reach, 125% target achievement, the seven-day historical rate difference, externally authorized fields, desktop and 375 px mobile horizontal fit, PDF rendering, permission revalidation while a preview is still on screen, reload, and revocation. The automated integration uses the same domain functions and the fictional account. Separate controlled requests exercise provider-style measured authorization and stale exclusions without inserting records into the actual creator account.

## Verification artifacts

- [Fictional three-page report PDF](verification/c15-campaign-report.pdf)
- [PDF page review](verification/c15-print-inspection.png)
- [Desktop report workspace](verification/c15-desktop.png)
- [Mobile editor](verification/c15-mobile.png)

The test suite does not establish live Meta data availability, authenticated multi-user authorization, on-server retention enforcement or causal campaign impact. Local demonstration implementation is verified. Independent review remains pending.

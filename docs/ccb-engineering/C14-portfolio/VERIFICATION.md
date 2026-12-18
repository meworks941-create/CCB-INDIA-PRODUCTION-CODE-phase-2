# C14 verification — 9 December 2026

- Focused automated suite: 17 passed. It includes C14 tests added previously and 11 new domain and consumer tests.
- Full automated suite: 288 passed, 0 failed. The supplied 277-test baseline remains green. Existing assertions were preserved.
- TypeScript: exit 0. The package does not define a lint command.
- Runtime: 31 Chromium checks passed at http://localhost:3000 in a temporary browser profile. Browser automation used the application’s existing testing pattern. The managed interactive browser host was unavailable and the open Chrome window was minimized. The ordinary sandbox blocked the headless GPU subprocess. The local browser test passed with the execution permission override and Chrome’s own sandbox intact.
- Export: the page action was checked for calling browser print after refreshing state. Chromium then emitted a real six-page PDF from that printable route. Windows PDF rendered each page, and all six were visually inspected. The long biography ends on page one and the final selected project appears on page six. Navigation, the print button, and the development indicator are absent from the PDF. This verifies Chromium print output. The native OS print picker and physical printers were outside this headless run.
- Production build: one attempt failed at the existing Geist and Geist Mono network fetch in app/layout.tsx. The development server uses its fallback fonts. The production build and original font rendering are unverified.

Browser evidence includes an unpublished draft, published snapshot isolation, selection and revocation of a preference with unavailable data, current kit configuration, Brand discovery and profile display, unpublishing in the open kit and after reload, and no horizontal overflow at 375 px and 1440 px. Authorization for actual dated values, C13 redaction, and stale and revoked metric behavior are verified by controlled source-engine and consumer tests. The local demo does not supply data for a live dated-analytics export.

- [Creator editor on desktop](screenshots/c14-editor-desktop.png)
- [Creator editor on mobile](screenshots/c14-editor-mobile.png)
- [Printable kit on desktop](screenshots/c14-desktop.png)
- [Printable kit on mobile](screenshots/c14-mobile.png)
- [Six-page print inspection](screenshots/c14-pdf-page-review.png)

Verification exercised the browser-local demonstration. Distributed authorization, cache invalidation, cross-device revocation, live Meta data and production exports remain outside the implementation.


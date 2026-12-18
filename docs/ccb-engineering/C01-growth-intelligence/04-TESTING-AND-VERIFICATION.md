# Local verification

Windows x64, Node 24.12.0, pnpm 12.3.4. Commands ran from the standalone project.

- corepack.cmd pnpm test:growth: 39 passed, zero failed and zero skipped after C01-FIX-01. New independent fixtures verify exact comparison endpoints and arithmetic for 7, 14 and 30 days; zero prior velocity; negative-to-positive transition; missing comparison observations; lack of a previous 60-day period; gross loss rates and consistency insights.
- New comparison fixture expectations: previous daily growth +2 and current +5 over N days yield previous net 2N, current net 5N, velocities 2/day and 5/day, delta +3/day, relative change +150%. Gross unfollows of 14 then 35 over consecutive 7-day periods yield 2/day then 5/day, +3/day and +150%.
- Independent fixtures include a 3-day EWMA of 5.5 from changes 2, 4, 8; a slope of 2 from irregularly spaced balances; and a 7-follower flow reconciliation discrepancy.
- node_modules/.bin/tsc.cmd --noEmit passed. corepack.cmd pnpm build passed with Next 16.4.6, including TypeScript, static generation and both dynamic public routes. Node emits a module-format detection warning for standalone TS execution; it was left unchanged because resolving it would require package/module configuration changes outside this focused correction.
- Headless Chrome opened the dev server, navigated from Creator overview to Growth Analytics and displayed 1,794 and unavailable dated growth. Changing source produced +120 over 30 days for steady growth, −90 for decline and +90 for missing interior observations. The latter still has both period endpoints.
- At 320, 375, 390, 768, 1024 and 1440 CSS pixels, document scroll widths were 305, 360, 375, 753, 1009 and 1425. No page-wide horizontal overflow in the tested Growth state. This check did not assess contrast, touch interaction or every expanded panel.
- The account switch rendered the FinEdge India Brand overview. This is a navigation smoke check. Financial, campaign and public-portfolio workflows did not receive full regression testing.
- C01-FIX-01 browser verification was unavailable because the computer-use browser host reported unavailable. Automated assertions verify the insight text and values; visual layout and interaction of the new insight content were not independently checked in this correction.

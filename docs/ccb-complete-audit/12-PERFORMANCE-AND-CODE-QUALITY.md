# Performance and code quality

## Measured

No bundle-size, Lighthouse, route timing baseline or memory profile was collected. The production build completed successfully. Dev HTTP logs show individual initial route compilations around 2.5–2.7 seconds on this environment, which is not a production performance benchmark.

## Source observations

- `workspace-pages.tsx` (~371 lines), `ccb-app.tsx` (~442), `creator-business-workspace.tsx` (~352) and `brand-intelligence-workspace.tsx` (~230 physical lines, many very long JSX lines) combine routing/dispatch and business logic.
- `workspace-pages` is dynamically imported with a loading state in `ccb-app.tsx`, an existing route-level bundle-splitting optimization.
- Filtering and repeated reductions run in component render paths. Dataset sizes are small, so actual user-visible cost is unmeasured.
- Several calculations are duplicated across discovery, Brand matching, finance and reports.
- Most domain models are typed, but status transitions use broad string unions and business invariants are not encoded in domain functions.
- Components embed large inline JSX strings, making review and test isolation difficult.
- App dependencies include charting, UI and QR packages; no duplicate-dependency analysis beyond the lockfile was run.

No optimization change is recommended before route and bundle measurements. Focused maintainability work should extract only shared formulas and transitions with demonstrated duplication.

# E08 file inventory

The inventory is based on the saved implementation and its references. It is not an authoritative baseline Git diff.

- **Domain and application services** — `lib/billing/offers.ts`, `ledger.ts`, `provider.ts`, `simulator.ts`, `storage.ts` and `browser.ts` under the same directory.
- **Server integration** — `lib/billing/server/cashfree.ts`, `processing.ts`, `runtime.ts` and `memory-repository.ts`. The memory adapter is an isolated test implementation.
- **Consumers** — `components/ccb/subscription-billing.tsx`, `components/ccb/subscription.tsx`, `components/ccb/public-creator-portfolio.tsx` and `lib/entitlements/local.ts`. Shared E07 feature definitions and allocations remain in their existing catalog.
- **Release and verification** — `package.json`, `scripts/validate-billing.mjs`, `scripts/benchmark-billing.mjs`, `scripts/verify-billing-browser.mjs` and `tests/billing.test.mjs`.
- **Engineering records** — this E08 package, its placeholder sandbox configuration, verification data and screenshots, `MASTER-PROGRESS.md`, `SHARED-EXTENSION-ROADMAP.md` and audit inventories 04, 13, 17, 18, 19 and 20.

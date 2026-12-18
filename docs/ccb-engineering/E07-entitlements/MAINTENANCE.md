# Maintaining feature allocations

Start in [catalog.ts](../../../lib/entitlements/catalog.ts). `creatorFeatures` and `brandFeatures` each have one entry per configurable feature in that workspace. Display copy and route names can change independently of the ID. A configuration edit affects every consumer of that ID.

## Routine edits

- To move Creator campaign reports to Pro, set Creator `'FUN-017': { free: false, pro: true }`.
- To include Brand campaign creation on Free, set Brand `'FUN-025': { free: true, pro: true }`. This changes the Campaigns page, subscription summary, navigation and campaign draft command.
- To enable exports for both Creator tiers, set Creator `'FUN-046': { free: true, pro: true }`. The source feature, resource permission and disclosure checks still apply.
- To disable Brand forecasts for both tiers, set Brand `'FUN-028': { free: false, pro: false }`.
- Check dependencies when changing matching. Enabling recommendation cards requires the underlying matching capability for that tier.
- Find essential operations using `kind: 'protected'`. Accepted work, existing financial records, blocking, safety reports, disclosure withdrawal and account management have separate resource checks. Configuration validation rejects allocation entries for them.

## Adding a feature

1. Look up the existing functionality or increment ID in the matrix and historical inventory. Classify the operation, resources and eligible actors. Reuse the ID for alternate entry points.
2. Add its definition and applicable workspace surfaces to the registry. Add Boolean entries to each applicable workspace configuration. TypeScript checks completeness. Duplicate object properties and duplicate surface mappings fail validation.
3. Check authorization before reading restricted inputs. Register a fresh execution check at the application boundary. Connect any write, nested toolkit panel, worker, command search, export, preview or derived summary that can return the same result. Keep reusable calculation kernels free of billing dependencies.
4. Add a behavioral test for the actual operation. Change one fixture mapping and exercise direct navigation and alternate surfaces. Add the implementation reference to `scripts/document-entitlements.mjs` and regenerate the matrix.
5. Run `npm run validate:entitlements`, `node --test tests/entitlements.test.mjs`, `node --test tests/*.test.mjs` and `node node_modules/typescript/bin/tsc --noEmit --incremental false`. Use the [verification commands](verification/VERIFICATION.md) for changes affecting UI, routes or derived output.

## Commercial release

Review the matrix, effective date, grandfathering and feature dependencies with the owner. Apply approved mappings in code, update the policy version, record approval and run `npm run build:commercial` in the release pipeline. This command currently exits at validation because approval is pending. The future production subscription reader must also be connected and server authorization verified before deployment.

The ordinary development server uses the all-enabled development policy. Only the explicitly selected `controlled` and `variant` local test builds display fixture controls. The variant changes one Brand Boolean. Browser storage can describe a fictional subscription but cannot supply a feature matrix. Mobile clients must use server decisions. Revert a bad policy through a reviewed code release and invalidate old policy-version caches.

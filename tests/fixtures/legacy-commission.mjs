// Explicit historical input to regression tests for replay and rounding.
// Application defaults are zero and the live UI is records-only.
export const campaignFixturePolicy = Object.freeze({
 version:'e09-fixture-1', commission:Object.freeze({kind:'percentage',basisPoints:1000}), method:'deducted', fixture:true
})

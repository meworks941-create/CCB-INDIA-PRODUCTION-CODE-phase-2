/** Owner-approved release switches. Keep provider authorization independent of workspace sign-in. */
export const releaseScope = Object.freeze({
  instagramPublishing: false,
  googleSignIn: false,
  advertising: false,
})

// External reuse of provider metrics requires a separate permitted-use decision.
// Keep first-party CCB results and private Creator measurements available.
export const commercialInstagramDisclosure:boolean=false

// Restore Agency entry points and search together. Membership rules stay in force.
export const agenciesVisible:boolean=false
export const commercialAudience=agenciesVisible?'Brands and Agencies':'Brands'

const advertisingPages = new Set(['Meta ads', 'Partnership ads', 'Partnership ads & actions'])

export function isReleasedWorkspacePage(page: string) {
  if (!releaseScope.instagramPublishing && page === 'Published Content') return false
  return releaseScope.advertising || !advertisingPages.has(page)
}

export function isReleasedFeature(feature: string) {
  return releaseScope.advertising || (feature !== 'FUN-033' && feature !== 'FUN-034')
}

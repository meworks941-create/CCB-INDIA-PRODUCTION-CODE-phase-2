/**
 * Stable identifiers for the named local demo Brand accounts.
 * Production integrations must supply authenticated immutable tenant IDs.
 */
const demoBrandIdentities: Readonly<Record<string, string>> = {
  'Meridian Talent Studio': 'agent-meridian',
  'FinEdge India': 'brand-demo-finedge-india',
  'UrbanLeaf Studio': 'brand-demo-urbanleaf-studio',
  'Nexa Living': 'brand-demo-nexa-living',
  'Curry Leaf Co.': 'brand-demo-curry-leaf-co',
  'Stride India': 'brand-demo-stride-india',
  BrightPath: 'brand-demo-brightpath',
  Threadform: 'brand-demo-threadform',
  'Roam Local': 'brand-demo-roam-local',
}

export const commercialWorkspaceLabel=(name:string)=>demoBrandId(name)==='agent-meridian'?'Agency workspace':'Brand workspace'

export function demoBrandId(displayName: unknown): string | null {
  if (typeof displayName !== 'string') return null
  return demoBrandIdentities[displayName.trim()] ?? null
}

export function resolveDemoBrandId(identityOrName: unknown): string | null {
  if (typeof identityOrName !== 'string') return null
  const value = identityOrName.trim()
  if (Object.values(demoBrandIdentities).includes(value)) return value
  return demoBrandId(value)
}

export function campaignOwnerMatches(campaign: { brand: string; ownerBrandId?: string }, requester: string): boolean {
  const requesterId = resolveDemoBrandId(requester)
  if (!requesterId) return campaign.ownerBrandId === undefined && campaign.brand === requester
  const ownerId = campaign.ownerBrandId ?? demoBrandId(campaign.brand)
  return ownerId ? ownerId === requesterId : campaign.brand === requester
}

export function validCampaignOwner(brand: unknown, ownerBrandId: unknown): boolean {
  const expected = demoBrandId(brand)
  return expected !== null && (ownerBrandId === undefined || ownerBrandId === expected)
}

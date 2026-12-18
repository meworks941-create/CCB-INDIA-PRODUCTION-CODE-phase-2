import type { CreatorProfile } from '../ccb-data'
import type { PortfolioProjection } from '../portfolio-projection'
import { dayNumber, retention } from '../growth/contracts.ts'

export const dimensions = ['category', 'language', 'location', 'skill', 'service', 'availability'] as const
export type Dimension = typeof dimensions[number]
export const audienceFields = ['audienceCountries', 'audienceCities', 'audienceAges'] as const
export type AudienceField = typeof audienceFields[number]
export const quantities = ['followers', 'engagement', 'views', 'reach', 'reelViews', 'rate'] as const
export type Quantity = typeof quantities[number]
export type DiscoveryRow = {
  id: string; name: string; handle: string; source: 'sample' | 'published' | 'professional'; description: string
  fields: Record<Dimension, string[]>
  values: Partial<Record<Quantity, number>>
  audience: Partial<Record<AudienceField, readonly { label: string; share: number }[]>>
}
type Owner = { id: string; handle: string }
const validNumber = (n: number) => Number.isFinite(n) && n >= 0

/** Caller supplies the current C14 brand-profile projection, never a draft or raw analytics. */
export function discoveryRows(brand: string, samples: readonly CreatorProfile[], profile: PortfolioProjection | null, owner: Owner, asOf: string): DiscoveryRow[] {
  if (!brand.trim()) return []
  const rows: DiscoveryRow[] = []
  for (const p of samples) {
    if (p.source !== 'fictional-marketplace' || p.id === owner.id || p.handle.toLowerCase() === owner.handle.toLowerCase()) continue
    rows.push({ id: p.id, name: p.name, handle: p.handle, source: 'sample', description: p.state,
      fields: { category: [p.category], language: [p.language], location: [p.city], availability: [p.availability], skill: [], service: [] },
      values: { followers: Number.isSafeInteger(p.followers) && validNumber(p.followers) ? p.followers : undefined, rate: validNumber(p.rate) ? p.rate : undefined }, audience: {} })
  }
  if (profile && profile.handle === owner.handle && owner.id.trim()) {
    const row: DiscoveryRow = { id: owner.id, name: profile.name, handle: profile.handle, source: 'published',
      description: [profile.headline,profile.bio].filter(Boolean).join(' '),
      fields: { category: profile.categories, language: profile.languages, location: profile.location ? [profile.location] : [],
        skill: profile.skills, service: profile.services, availability: [] }, values: {}, audience: {} }
    for (const metric of profile.metrics) {
      const age = dayNumber(asOf) - dayNumber(metric.observedOn)
      if (!(age >= 0 && age <= retention)) continue
      if (metric.id === 'followers') row.values.followers = metric.value
      if (audienceFields.some(key => key === metric.id) && metric.distribution) row.audience[metric.id as AudienceField] = metric.distribution
      if (metric.window?.endExclusive !== asOf || metric.window.days !== 30 || metric.window.scope !== 'organic') continue
      if (metric.id === 'engagementPerReach') row.values.engagement = metric.value
      if (metric.id === 'views' || metric.id === 'reach') row.values[metric.id] = metric.value
      if (metric.id === 'formatViews' && metric.format === 'Reels') row.values.reelViews = metric.value
    }
    rows.push(row)
  }
  const byId = new Map<string, DiscoveryRow>()
  const handles = new Map<string, string>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    if (!row.id.trim() || !row.name.trim() || !/^@[a-z0-9._]{1,30}$/i.test(row.handle)) continue
    const handle = row.handle.toLowerCase()
    const previous = handles.get(handle)
    if (previous && previous !== row.id) { conflicts.add(previous); conflicts.add(row.id) }
    handles.set(handle, row.id)
    const duplicate = byId.get(row.id)
    if (duplicate && JSON.stringify(duplicate) !== JSON.stringify(row)) conflicts.add(row.id)
    byId.set(row.id, row)
  }
  return [...byId.values()].filter(row => !conflicts.has(row.id))
}

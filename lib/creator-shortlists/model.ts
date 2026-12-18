import type { Campaign } from '../ccb-data'
import type { DiscoveryRow } from '../discovery/projection'
import { normalize } from '../discovery/search.ts'

export type CreatorShortlist = {
  id: string
  /** Owner is copied from the Brand-scoped storage key and checked on every mutation. */
  brandId: string
  name: string
  campaignId: string | null
  creatorIds: string[]
}
export type ShortlistMap = Record<string, CreatorShortlist[]>
export const generalShortlistId = 'saved'
export const maxShortlistBulkCreators = 500
const maxLists = 40
const maxNameLength = 80

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[\w:-]{1,120}$/.test(value)
}

export function cleanShortlists(input: unknown, brands: readonly string[], campaigns: readonly Campaign[]): ShortlistMap {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {}
  const allowedBrands = new Set(brands.filter(brand => typeof brand === 'string' && brand.trim()))
  const campaignsById = new Map(campaigns.filter(c => allowedBrands.has(c.brand)).map(c => [c.id,c]))
  const result: ShortlistMap = {}
  for (const brand of allowedBrands) {
    const rows = Array.isArray(source[brand]) ? (source[brand] as unknown[]).slice(0,maxLists) : []
    const ids = new Set<string>()
    result[brand] = rows.flatMap(value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return []
      const row=value as Partial<CreatorShortlist>
      if (!validId(row.id) || row.id===generalShortlistId || ids.has(row.id) || typeof row.name!=='string') return []
      if (row.brandId !== undefined && row.brandId !== brand) return []
      const name=row.name.trim().slice(0,maxNameLength)
      if (!name || name.toLowerCase()==='saved creators') return []
      const campaignId=row.campaignId===null || row.campaignId===undefined ? null
        : validId(row.campaignId) && campaignsById.get(row.campaignId)?.brand===brand ? row.campaignId : undefined
      if (campaignId===undefined || !Array.isArray(row.creatorIds)) return []
      ids.add(row.id)
      return [{id:row.id,brandId:brand,name,campaignId,creatorIds:[...new Set(row.creatorIds.filter(validId))]}]
    })
  }
  return result
}

/** Reconcile durable IDs against the current B02 identity directory on every read. */
export function resolveMemberships(ids: unknown, directory: ReadonlyMap<string, unknown>): string[] {
  if (!Array.isArray(ids)) return []
  const result:string[]=[]
  const seen=new Set<string>()
  for (const id of ids) {
    if (!validId(id) || seen.has(id) || !directory.has(id)) continue
    seen.add(id)
    result.push(id)
  }
  return result
}

/** Idempotent operation for the existing general Saved Creators collection. */
export function saveGeneralCreator(ids: unknown, creatorId: string, brand: string, directory: ReadonlyMap<string, unknown>): BulkResult {
  if (!brand.trim() || !Array.isArray(ids) || !validId(creatorId) || !directory.has(creatorId)) return { status: 'invalid' }
  const current = resolveMemberships(ids, directory)
  if (current.includes(creatorId)) return { status: 'applied', added: 0, creatorIds: current }
  return { status: 'applied', added: 1, creatorIds: [...current, creatorId] }
}

/** Atomic, bounded removal from the general saved collection. */
export function removeGeneralCreators(ids: unknown, creatorIds: readonly string[], brand: string): string[] | null {
  if (!brand.trim() || !Array.isArray(ids) || creatorIds.length > maxShortlistBulkCreators || creatorIds.some(id => !validId(id))) return null
  const remove = new Set(creatorIds)
  return [...new Set(ids.filter(validId))].filter(id => !remove.has(id))
}

/** Unique eligible IDs for B01's combined operational count, scoped to one Brand. */
export function brandDashboardShortlistIds(brand: string, savedIds: readonly string[], lists: readonly CreatorShortlist[]): string[] {
  if (!brand.trim()) return []
  const result = new Set<string>()
  for (const id of savedIds) if (validId(id)) result.add(id)
  for (const list of lists) {
    if (list.brandId !== brand) continue
    for (const id of list.creatorIds) if (validId(id)) result.add(id)
  }
  return [...result]
}

/** Missing values never satisfy an active bound; both ends are inclusive. */
export function withinAvailableRange(value: number | undefined, minimum?: number, maximum?: number): boolean {
  if (minimum === undefined && maximum === undefined) return true
  if (value === undefined || !Number.isFinite(value) || value < 0) return false
  if (minimum !== undefined && (!Number.isFinite(minimum) || minimum < 0)) return false
  if (maximum !== undefined && (!Number.isFinite(maximum) || maximum < 0)) return false
  if (minimum !== undefined && maximum !== undefined && minimum > maximum) return false
  return (minimum === undefined || value >= minimum) && (maximum === undefined || value <= maximum)
}

export function createShortlist(input: {brand:string;name:string;campaignId?:string|null;campaigns:readonly Campaign[];current:readonly CreatorShortlist[]}) {
  const name=input.name.trim().replace(/\s+/g,' ').slice(0,maxNameLength)
  const campaignId=input.campaignId ?? null
  if (!input.brand.trim() || input.current.some(list=>list.brandId!==input.brand) || !name || name.toLowerCase()==='saved creators' || name.toLowerCase()==='all saved'
    || input.current.length>=maxLists || input.current.some(list=>list.name.toLowerCase()===name.toLowerCase() && list.campaignId===campaignId)) return null
  if (campaignId && !input.campaigns.some(c=>c.id===campaignId && c.brand===input.brand && ['Open','Active'].includes(c.status))) return null
  return {id:'shortlist:'+crypto.randomUUID(),brandId:input.brand,name,campaignId,creatorIds:[]} satisfies CreatorShortlist
}

export type BulkResult = {status:'applied';added:number;creatorIds:string[]} | {status:'invalid'}
/** Validate the entire operation first so bulk changes are atomic and idempotent. */
export function addToShortlist(list: CreatorShortlist, creatorIds: readonly string[], brand: string, ownedLists: readonly CreatorShortlist[],
  directory: ReadonlyMap<string,unknown>, campaigns: readonly Campaign[]): BulkResult {
  const current=ownedLists.find(item=>item.id===list.id)
  if (!brand.trim() || list.brandId!==brand || !current || current.brandId!==brand || !directory.size
    || creatorIds.length > maxShortlistBulkCreators
    || current.campaignId && !campaigns.some(c=>c.id===current.campaignId && c.brand===brand && ['Open','Active'].includes(c.status))
    || creatorIds.some(id=>!validId(id) || !directory.has(id))) return {status:'invalid'}
  const before=new Set(resolveMemberships(current.creatorIds,directory))
  const prior=before.size
  for (const id of creatorIds) before.add(id)
  return {status:'applied',added:before.size-prior,creatorIds:[...before]}
}

export function removeFromShortlist(list: CreatorShortlist, creatorIds: readonly string[], brand: string, ownedLists: readonly CreatorShortlist[]) {
  const current=ownedLists.find(item=>item.id===list.id)
  if (!brand.trim() || list.brandId!==brand || !current || current.brandId!==brand || creatorIds.length > maxShortlistBulkCreators || creatorIds.some(id=>!validId(id))) return null
  const remove=new Set(creatorIds)
  return current.creatorIds.filter(id=>!remove.has(id))
}

export function deleteShortlist(lists: readonly CreatorShortlist[], id: string, brand: string) {
  if (!brand.trim() || !lists.some(list=>list.id===id && list.brandId===brand)) return null
  return lists.filter(list=>list.id!==id)
}

export function shortlistView(input:{brand:string;memberships:ReadonlyMap<string,readonly string[]>;directory:ReadonlyMap<string,DiscoveryRow>;
  query:string;category?:string;language?:string;city?:string;sort:'saved'|'name'|'followers'|'engagement';savedOrder:readonly string[]}) {
  if (!input.brand.trim()) return []
  const all=[...new Set([...input.memberships.values()].flat())].filter(id=>validId(id) && input.directory.has(id))
  const savedAt=new Map(input.savedOrder.map((id,index)=>[id,index]))
  const query=normalize(input.query).replace(/^@/,'')
  const rows=all.flatMap(id=>{
    const row=input.directory.get(id)!
    if (query && !normalize([row.name,row.handle,...row.fields.category,...row.fields.skill,...row.fields.language,...row.fields.location].join(' ')).includes(query)) return []
    if (input.category && !row.fields.category.some(v=>normalize(v)===normalize(input.category!))) return []
    if (input.language && !row.fields.language.some(v=>normalize(v)===normalize(input.language!))) return []
    if (input.city && !row.fields.location.some(v=>normalize(v)===normalize(input.city!))) return []
    return [{row,savedIndex:savedAt.get(id) ?? Number.MAX_SAFE_INTEGER}]
  })
  return rows.sort((a,b)=>{
    const an=normalize(a.row.name),bn=normalize(b.row.name)
    let order=input.sort==='name' ? an.localeCompare(bn)
      : input.sort==='followers' ? (b.row.values.followers??-1)-(a.row.values.followers??-1)
      : input.sort==='engagement' ? (b.row.values.engagement??-1)-(a.row.values.engagement??-1)
      : b.savedIndex-a.savedIndex
    return order || an.localeCompare(bn) || a.row.id.localeCompare(b.row.id)
  }).map(item=>item.row)
}

export function shortlistSummary(memberships:ReadonlyMap<string,readonly string[]>,directory:ReadonlyMap<string,unknown> | null) {
  if (directory === null) return { availability: 'unavailable' as const, memberships: null, distinctCreators: null }
  const entries=[...memberships.values()].flatMap(ids=>[...new Set(ids)].filter(id=>validId(id) && directory.has(id)))
  const distinct=new Set(entries)
  return { availability: 'available' as const, memberships:entries.length, distinctCreators:distinct.size }
}

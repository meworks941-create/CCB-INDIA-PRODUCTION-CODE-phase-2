import { canReviewBrandAccessRequest, type Directory, type Grant } from './policy.ts'
import { type AccessRepository, type Application, type Receipt, type Status, type Summary, statuses } from './requests.ts'

export const indexKey = 'ccb:trust-access:v1'
const pair = (a: string,b: string) => JSON.stringify([a,b])
type Entry = { summary: Summary; detailKey: string; grant?: Grant }
type Index = { version: 1; entries: Entry[]; operations: [string,Receipt][] }
export interface KeyStore { getItem(key: string): string | null; setItem(key: string,value: string): void; removeItem(key: string): void }
export function summarize(row: Application): Summary {
  const {id,owner,org,business,name,status,revision,updated} = row
  return {id,owner,org,business,name,status,revision,updated}
}
export class QueueIndex {
  readonly entries = new Map<string,Entry>()
  readonly latest = new Map<string,string>()
  readonly operations = new Map<string,Receipt>()
  readonly counts = new Map<Status,number>()
  readonly sorted: Summary[]
  constructor(index: Index) {
    if (index.version !== 1 || !Array.isArray(index.entries) || !Array.isArray(index.operations)) throw new Error('Access records unavailable.')
    for (const entry of index.entries) {
      const s = entry.summary
      if (!s || !statuses.includes(s.status) || !Number.isSafeInteger(s.revision) || s.revision < 1 || !s.id || this.entries.has(s.id) || !s.owner || !s.org || typeof s.name !== 'string' || typeof s.business !== 'string' || !entry.detailKey?.startsWith(indexKey + ':row:')) throw new Error('Access records unavailable.')
      const grant=entry.grant
      const granted=s.status==='approved' || s.status==='revoked'
      if (granted!==Boolean(grant) || (grant && (grant.requestId!==s.id || grant.userId!==s.owner || grant.orgId!==s.org || grant.revision!==s.revision || grant.status!==(s.status==='approved'?'active':'revoked') || !grant.email))) throw new Error('Access records unavailable.')
      this.entries.set(s.id,entry)
      this.latest.set(pair(s.owner,s.org),s.id)
      this.counts.set(s.status,(this.counts.get(s.status) ?? 0)+1)
    }
    for (const [key,value] of index.operations) this.operations.set(key,value)
    this.sorted = Array.from(this.entries.values(), e=>e.summary).reverse().sort((a,b)=>b.updated.localeCompare(a.updated))
  }
  query(dir: Directory, actor: string, query = '', status: Status | '' = '', page = 1, size = 10) {
    if (!canReviewBrandAccessRequest(dir,actor).allowed) throw new Error('Access denied.')
    const q = query.trim().toLowerCase().slice(0,140)
    const rows = !q && !status ? this.sorted : this.sorted.filter(s=>(!status || status === s.status) && (!q || s.business.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)))
    const limit = Number.isSafeInteger(size) ? Math.max(1,Math.min(50,size)) : 10
    const pages = Math.max(1,Math.ceil(rows.length/limit))
    const current = Math.max(1,Math.min(Number.isSafeInteger(page)?page:1,pages))
    const pending = (['submitted','pending','review','information'] as Status[]).reduce((n,s)=>n+(this.counts.get(s)??0),0)
    return { rows:rows.slice((current-1)*limit,current*limit).map(({id,status,updated,business,name})=>({id,status,updated,business,name})), total:rows.length,page:current,pages,pending,completed:this.entries.size-pending }
  }
}
export class LocalAccessRepository implements AccessRepository {
  readonly storage: KeyStore
  private raw: string | null | undefined
  private cached?: QueueIndex
  constructor(storage: KeyStore) { this.storage=storage }
  index() {
    const raw = this.storage.getItem(indexKey)
    if (!this.cached || this.raw !== raw) {
      const value: Index = raw === null ? {version:1,entries:[],operations:[]} : JSON.parse(raw)
      this.cached = new QueueIndex(value); this.raw = raw
    }
    return this.cached
  }
  summary(id: string) { return this.index().entries.get(id)?.summary }
  current(owner: string, org: string) { return this.summary(this.index().latest.get(pair(owner,org)) ?? '') }
  grant(owner: string,org: string) {
    const index=this.index()
    return index.entries.get(index.latest.get(pair(owner,org)) ?? '')?.grant
  }
  detail(id: string): Application | undefined {
    const entry = this.index().entries.get(id)
    if (!entry) return undefined
    const raw = this.storage.getItem(entry.detailKey)
    if (!raw) throw new Error('Request details are unavailable.')
    const row: Application = JSON.parse(raw)
    if (row.id !== id || row.owner !== entry.summary.owner || row.org !== entry.summary.org || row.revision !== entry.summary.revision || row.status !== entry.summary.status || !Array.isArray(row.history) || !Array.isArray(row.events) || !row.form) throw new Error('Request details are unavailable.')
    return row
  }
  receipt(actor: string,operation: string) { return this.index().operations.get(pair(actor,operation)) }
  commit(row: Application,actor: string,operation: string,fingerprint: string) {
    const current = this.index()
    const prior = current.entries.get(row.id)
    if (prior ? prior.summary.revision + 1 !== row.revision : row.revision !== 2) throw new Error('The request changed.')
    const detailKey = indexKey + ':row:' + row.id + '/' + row.revision
    const entries=new Map(current.entries)
    entries.set(row.id,{summary:summarize(row),detailKey,grant:row.grant})
    const operations=new Map(current.operations)
    operations.set(pair(actor,operation),{request:row.id,fingerprint})
    const manifest = JSON.stringify({version:1,entries:[...entries.values()],operations:[...operations]})
    this.storage.setItem(detailKey,JSON.stringify(row))
    try { this.storage.setItem(indexKey,manifest) }
    catch (error) { this.storage.removeItem(detailKey); throw error }
    if (prior) { try { this.storage.removeItem(prior.detailKey) } catch { /* Already committed. */ } }
  }
}


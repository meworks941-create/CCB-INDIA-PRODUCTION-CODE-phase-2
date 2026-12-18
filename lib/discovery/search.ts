import { dimensions, quantities, type Dimension, type DiscoveryRow, type AudienceField, type Quantity } from './projection.ts'

export const normalize = (s: string) => s.normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ')
const aliases = new Map([['tech','technology'],['తెలుగు','telugu'],['हिन्दी','hindi'],['हिंदी','hindi'],['bangalore','bengaluru']])
const vocabulary = {
  category: ['Finance','Lifestyle','Technology','Food','Fitness','Education','Fashion','Travel'],
  language: ['Telugu','English','Hindi','Tamil','Kannada','Malayalam','Bengali','Marathi'],
}
export function facetLabel(key: Dimension, original: string) {
  const value = original.trim()
  if (key !== 'language' && key !== 'category') return value
  const token = normalize(value)
  return vocabulary[key].find(label => normalize(label) === (aliases.get(token) ?? token)) ?? value
}
const tokens = (text: string) => [...new Set((normalize(text).match(/[\p{L}\p{N}\p{M}]+/gu) ?? []).map(t => aliases.get(t) ?? t))]
const identity = (s: string) => normalize(s).replace(/^@/, '')
const compare = (a: string,b: string) => a < b ? -1 : a > b ? 1 : 0

export type SearchFilters = {
  choices?: Partial<Record<Dimension, string[]>>
  ranges?: Partial<Record<Quantity, { min?: number; max?: number }>>
  audience?: Partial<Record<AudienceField, { label: string; percent: number }>>
}
export function filterError(f: SearchFilters) {
  for (const key of quantities) {
    const r = f.ranges?.[key]
    if (!r) continue
    if ([r.min,r.max].some(n => n !== undefined && (!Number.isFinite(n) || n < 0 || (key === 'followers' && !Number.isSafeInteger(n))))) return 'Enter a valid non-negative range for ' + key + '.'
    if (r.min !== undefined && r.max !== undefined && r.min > r.max) return 'Minimum ' + key + ' exceeds maximum.'
  }
  for (const a of Object.values(f.audience ?? {})) if (!a.label || !Number.isFinite(a.percent) || a.percent < 0 || a.percent > 100) return 'Audience share must be between 0 and 100%.'
  return ''
}
export function buildIndex(rows: readonly DiscoveryRow[]) {
  return rows.map(row => {
    const fields = Object.fromEntries(dimensions.map(k => [k,[...new Set(row.fields[k].map(v => facetLabel(k,v)).filter(Boolean))]])) as Record<Dimension,string[]>
    const tags = new Set(tokens(Object.values(fields).flat().join(' ')))
    const words = new Set([...tags,...tokens([row.name,row.handle,row.description].join(' '))])
    return { row, fields, tags, words, handle: identity(row.handle), name: normalize(row.name) }
  })
}
type Indexed = ReturnType<typeof buildIndex>[number]
function rank(item: Indexed, query: string, terms: string[]) {
  if (!query) return 0
  if (item.handle === query) return 6
  if (item.name === query) return 5
  if (!terms.length) return 0
  if (item.handle.startsWith(query) || item.name.startsWith(query)) return 4
  if (terms.every(t => item.tags.has(t))) return 3
  if (terms.every(t => item.words.has(t))) return 2
  for (const t of terms) {
    if (item.words.has(t)) continue
    if (t.length < 2 || !hasPrefix(item.words,t)) return -1
  }
  return 1
}
function hasPrefix(words: ReadonlySet<string>, prefix: string) {
  for (const word of words) if (word.startsWith(prefix)) return true
  return false
}
function eligible(row: DiscoveryRow, filters: SearchFilters) {
  for (const key of quantities) {
    const r = filters.ranges?.[key]
    if (r?.min === undefined && r?.max === undefined) continue
    const n = row.values[key]
    if (n === undefined || n < (r.min ?? 0) || n > (r.max ?? Infinity)) return false
  }
  for (const [key, requirement] of Object.entries(filters.audience ?? {})) {
    if (!row.audience[key as AudienceField]?.some(s => s.label === requirement.label && s.share >= requirement.percent / 100)) return false
  }
  return true
}
export function retrieve(index: readonly Indexed[], input: string, filters: SearchFilters = {}) {
  const bounded = input.slice(0,256)
  const pricePhrase = /\b(?:under|below|within|budget(?:\s+of)?)\s*₹?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i
  const price = bounded.match(pricePhrase)
  if (price) {
    const ceiling = Number(price[1].replaceAll(',', '')) * (price[2] ? 1000 : 1)
    const rate = filters.ranges?.rate
    filters = { ...filters, ranges: { ...filters.ranges, rate: { ...rate, max: Math.min(rate?.max ?? Infinity, ceiling) } } }
  }
  const raw = identity(bounded.replace(pricePhrase,' '))
  const all = tokens(raw)
  const terms = all.filter(t => !['in','from','with','find','creators','creator','and'].includes(t))
  const query = raw.split(' ').length !== new Set(raw.split(' ')).size ? [...new Set(raw.split(' '))].join(' ') : raw
  const hits: { item: Indexed; rank: number }[] = []
  const facets = Object.fromEntries(dimensions.map(k => [k,new Map<string,number>()])) as Record<Dimension,Map<string,number>>
  const error = filterError(filters)
  if (!error) for (const item of index) {
    const score = rank(item,query,terms)
    if (score < 0 || !eligible(item.row,filters)) continue
    const failed = dimensions.filter(k => filters.choices?.[k]?.length && !filters.choices[k]?.some(v => item.fields[k].includes(v)))
    if (!failed.length) hits.push({ item,rank: score })
    // Disjunctive facets count with their own dimension lifted.
    for (const k of failed.length === 0 ? dimensions : failed.length === 1 ? failed : [])
      for (const value of item.fields[k]) facets[k].set(value,(facets[k].get(value) ?? 0)+1)
  }
  return { hits, facets, error }
}
export type Sort = 'relevance' | 'name' | Quantity
export function orderHits(hits: ReturnType<typeof retrieve>['hits'], sort: Sort) {
  return [...hits].sort((a,b) => {
    let difference = 0
    if (sort === 'relevance') difference = b.rank-a.rank
    else if (sort !== 'name') {
      const av = a.item.row.values[sort], bv = b.item.row.values[sort]
      if (av === undefined || bv === undefined) difference = Number(av === undefined)-Number(bv === undefined)
      else difference = sort === 'rate' ? av-bv : bv-av
    }
    return difference || compare(a.item.name,b.item.name) || compare(a.item.row.id,b.item.row.id)
  })
}
export function pageOf<T>(hits: readonly T[], requested: number, size = 8) {
  const limit = Number.isSafeInteger(size) ? Math.min(50,Math.max(1,size)) : 8
  const pages = Math.ceil(hits.length/limit)
  const page = Math.max(1,Math.min(pages,Number.isSafeInteger(requested) ? requested : 1))
  return { page, pages, rows: hits.slice((page-1)*limit,page*limit) }
}

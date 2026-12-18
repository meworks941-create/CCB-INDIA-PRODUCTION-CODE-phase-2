import os from 'node:os'
import { performance } from 'node:perf_hooks'
import { addToShortlist, maxShortlistBulkCreators, removeFromShortlist, resolveMemberships, shortlistSummary, shortlistView } from '../lib/creator-shortlists/model.ts'

const brand = 'Benchmark Brand'
const row = (i) => ({ id: `creator-${i}`, name: `Creator ${String(i).padStart(5, '0')}`, handle: `@creator${i}`,
  source: 'sample', description: '', fields: { category: [i % 2 ? 'Finance' : 'Food'], language: [i % 3 ? 'English' : 'Telugu'],
    location: [i % 4 ? 'Hyderabad' : 'Pune'], skill: [], service: [], availability: [] },
  values: { followers: 1000 + i * 100, engagement: i % 5 ? 2.5 : undefined }, audience: {} })
const median = values => { const s = [...values].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
const measure = (fn, warmups = 3, reps = 7) => {
  for (let i = 0; i < warmups; i++) fn()
  const values = []
  for (let i = 0; i < reps; i++) { const start = performance.now(); fn(); values.push(performance.now() - start) }
  return Number(median(values).toFixed(3))
}

console.log(`Node ${process.version}; ${os.platform()} ${os.arch()}; ${os.cpus()[0]?.model ?? 'CPU unavailable'}; warm-up 3, measured 7, median ms`)
console.log(`Bulk operations are capped at ${maxShortlistBulkCreators} creator IDs per action.`)
console.log('| Creator directory | Eligible memberships | Projection build | Resolve membership | Search/filter/sort | Bulk add (max 500) | Bulk remove (max 500) | Aggregate | Revoke and resolve |')
console.log('|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const size of [100, 1_000, 10_000]) {
  const raw = Array.from({ length: size }, (_, i) => i)
  const ids = raw.map(i => `creator-${i}`)
  const directory = new Map(ids.map((id, i) => [id, row(i)]))
  const current = { id: 'shortlist:benchmark', brandId: brand, name: 'Benchmark', campaignId: null, creatorIds: [] }
  let filled = current
  let added = 0
  for (let offset = 0; offset < size; offset += maxShortlistBulkCreators) {
    const result = addToShortlist(filled, ids.slice(offset, offset + maxShortlistBulkCreators), brand, [filled], directory, [])
    if (result.status !== 'applied') throw new Error(`Incorrect bulk result at ${size}`)
    added += result.added
    filled = { ...filled, creatorIds: result.creatorIds }
  }
  if (added !== size) throw new Error(`Incorrect add result at ${size}`)
  const bulkIds = ids.slice(0, maxShortlistBulkCreators)
  const revocable = new Map(directory)
  for (const id of ids.slice(0, Math.floor(size / 10))) revocable.delete(id)
  const projectionBuild = measure(() => new Map(raw.map(i => { const r = row(i); return [r.id, r] })))
  const resolve = measure(() => resolveMemberships(ids, directory))
  const memberships = new Map([['benchmark', ids]])
  const search = measure(() => shortlistView({ brand, memberships, directory,
    query: 'creator', category: 'Finance', language: 'English', city: 'Hyderabad', sort: 'engagement', savedOrder: ids }))
  const add = measure(() => addToShortlist(current, bulkIds, brand, [current], directory, []))
  const remove = measure(() => removeFromShortlist(filled, bulkIds, brand, [filled]))
  const aggregate = measure(() => shortlistSummary(new Map([['benchmark', ids], ['second', ids.slice(Math.floor(size / 2))]]), directory))
  const revoke = measure(() => resolveMemberships(ids, revocable))
  const actual = shortlistView({ brand, memberships, directory, query: 'creator', category: 'Finance', language: 'English', city: 'Hyderabad', sort: 'engagement', savedOrder: ids })
  const expectedRows = raw.filter(i => i % 2 === 1 && i % 3 !== 0 && i % 4 !== 0).length
  if (actual.length !== expectedRows) throw new Error(`Incorrect projection at ${size}: expected ${expectedRows}, got ${actual.length}`)
  console.log(`| ${size.toLocaleString('en-US')} | ${size.toLocaleString('en-US')} | ${projectionBuild} | ${resolve} | ${search} | ${add} | ${remove} | ${aggregate} | ${revoke} |`)
}

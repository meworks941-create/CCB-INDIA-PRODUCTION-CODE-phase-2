import { DEMO_STORAGE_KEY } from '../portfolio-data.ts'
import { families, clean, isOwner, limits, policyVersion, type Identity } from './contracts.ts'

type Entry = { id: string; state: 'saved' | 'dismissed'; experimentId?: string }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const key = (identity: Identity) => DEMO_STORAGE_KEY + ':market-finder:' + encodeURIComponent(identity.ownerId) + ':' + encodeURIComponent(identity.accountId) + ':' + identity.mode

function validReference(id: unknown): id is string {
  if (typeof id !== 'string' || id.length > 600) return false
  try {
    const parts = JSON.parse(id)
    return Array.isArray(parts) && parts.length === 3 && families.includes(parts[0]) && parts.slice(1).every(clean) &&
      JSON.stringify(parts) === id
  } catch { return false }
}

export function restoreMarkets(storage: Pick<Store, 'getItem'>, identity: Identity, actor: string) {
  const entries = new Map<string, Entry>()
  if (!isOwner(identity, actor, 'creator')) return entries
  try {
    const raw = storage.getItem(key(identity))
    if (!raw || raw.length > 120000) return entries
    const doc = JSON.parse(raw)
    if (doc?.version !== policyVersion || doc.owner !== identity.ownerId || doc.account !== identity.accountId ||
      doc.mode !== identity.mode || !Array.isArray(doc.entries)) return entries
    for (const entry of doc.entries.slice(0, limits.interactions)) {
      if (!entry || !validReference(entry.id) || !['saved', 'dismissed'].includes(entry.state)) continue
      entries.set(entry.id, { id: entry.id, state: entry.state, ...(clean(entry.experimentId) ? { experimentId: entry.experimentId } : {}) })
    }
  } catch { /* Invalid or unavailable browser storage restores an empty view. */ }
  return entries
}

export function saveMarketReference(storage: Store, identity: Identity, actor: string, id: string,
  state: Entry['state'] | null, experimentId?: string) {
  if (!isOwner(identity, actor, 'creator') || !validReference(id) ||
      state !== null && state !== 'saved' && state !== 'dismissed' ||
      experimentId !== undefined && !clean(experimentId)) throw new Error('Invalid saved opportunity')
  const entries = restoreMarkets(storage, identity, actor)
  const previous = entries.get(id)
  if (state === null) entries.delete(id)
  else {
    const link = experimentId ?? previous?.experimentId
    if (previous?.state === state && previous?.experimentId === link) return entries
    entries.set(id, { id, state, ...(link ? { experimentId: link } : {}) })
  }
  if (entries.size > limits.interactions) throw new Error('Saved opportunity limit reached')
  if (state !== null || previous) storage.setItem(key(identity), JSON.stringify({
    version: policyVersion, owner: identity.ownerId, account: identity.accountId, mode: identity.mode, entries: [...entries.values()],
  }))
  return entries
}

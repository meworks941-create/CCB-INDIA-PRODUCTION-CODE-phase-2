import { restoreActionState } from './engine.ts'
import { defaultActionPreferences, restoreActionPreferences } from './settings.ts'
import type { ActionPreferences, ActionState } from './contracts.ts'

export type LocalStore = Pick<Storage, 'getItem' | 'setItem'>
export const actionStateKey = (ownerId: string) => `ccb-india-demo-v1:action-center:v1:${JSON.stringify([ownerId])}`
export const actionPreferencesKey = (ownerId: string) => `ccb-india-demo-v1:account-preferences:v1:${JSON.stringify([ownerId])}`

export function readActionState(storage: Pick<Storage, 'getItem'>, ownerId: string): ActionState {
  try { return restoreActionState(JSON.parse(storage.getItem(actionStateKey(ownerId)) ?? 'null'), ownerId) }
  catch { return restoreActionState(null, ownerId) }
}

export function readActionPreferences(storage: Pick<Storage, 'getItem'>, ownerId: string): ActionPreferences {
  try { return restoreActionPreferences(JSON.parse(storage.getItem(actionPreferencesKey(ownerId)) ?? 'null'), ownerId) }
  catch { return defaultActionPreferences(ownerId) }
}

export type SaveResult<T> = { ok: true; value: T; changed: boolean } | { ok: false; reason: 'owner-mismatch' | 'stale-write' | 'storage-failure'; latest: T }

/** A06. Version-checked browser persistence. LocalStorage remains single-browser, best-effort consistency. */
export function saveActionState(storage: LocalStore, ownerId: string, expectedRevision: number, next: ActionState): SaveResult<ActionState> {
  if (next.ownerId !== ownerId) return { ok: false, reason: 'owner-mismatch', latest: readActionState(storage, ownerId) }
  const latest = readActionState(storage, ownerId)
  if (latest.revision !== expectedRevision) return { ok: false, reason: 'stale-write', latest }
  if (JSON.stringify(latest) === JSON.stringify(next)) return { ok: true, value: latest, changed: false }
  try {
    const value = { ...next, revision: Math.max(next.revision, latest.revision + 1) }
    storage.setItem(actionStateKey(ownerId), JSON.stringify(value))
    return { ok: true, value, changed: true }
  } catch { return { ok: false, reason: 'storage-failure', latest } }
}

export function saveActionPreferences(storage: LocalStore, ownerId: string, expectedUpdatedAt: string, next: ActionPreferences): SaveResult<ActionPreferences> {
  if (next.ownerId !== ownerId) return { ok: false, reason: 'owner-mismatch', latest: readActionPreferences(storage, ownerId) }
  const latest = readActionPreferences(storage, ownerId)
  if (latest.updatedAt !== expectedUpdatedAt) return { ok: false, reason: 'stale-write', latest }
  if (JSON.stringify(latest) === JSON.stringify(next)) return { ok: true, value: latest, changed: false }
  try { storage.setItem(actionPreferencesKey(ownerId), JSON.stringify(next)); return { ok: true, value: next, changed: true } }
  catch { return { ok: false, reason: 'storage-failure', latest } }
}

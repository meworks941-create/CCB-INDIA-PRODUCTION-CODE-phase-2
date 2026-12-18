import { moderationKey } from '../moderation/storage.ts'
import { fixtureDirectory, accounts } from './fixtures.ts'
import { LocalAccessRepository, indexKey } from './repository.ts'
import { canAccessAgentWorkspace,canAccessBrandWorkspace } from './policy.ts'
import { RequestService } from './requests.ts'

import {registeredAgent} from './agent.ts'

export const actorKey='ccb:trust-access:session'
export const fixturePassword='BrandAccessDemo1!'
const changeEvent='ccb-trust-change'
export const notifyAccessChange = () => window.dispatchEvent(new Event(changeEvent))
let repository: LocalAccessRepository | undefined
export const localRepository=()=>repository ??= new LocalAccessRepository(window.localStorage)
export function sessionActor() { return sessionStorage.getItem(actorKey) ?? '' }
export function switchSession(actor: string) {
  if (actor) sessionStorage.setItem(actorKey,actor)
  else sessionStorage.removeItem(actorKey)
  notifyAccessChange()
}
export function subscribe(refresh: () => void) {
  const storage=(event: StorageEvent)=>{ if (!event.key || event.key === indexKey || event.key === actorKey || event.key === moderationKey) refresh() }
  window.addEventListener('storage',storage); window.addEventListener(changeEvent,refresh); window.addEventListener('focus',refresh)
  window.addEventListener('pageshow',refresh)
  return ()=>{window.removeEventListener('pageshow',refresh);window.removeEventListener('storage',storage);window.removeEventListener(changeEvent,refresh);window.removeEventListener('focus',refresh)}
}
export function context() {
  const actor = sessionActor()
  const dir = fixtureDirectory()
  return { actor, dir, repo:localRepository(), service:new RequestService(dir,localRepository()) }
}
export async function withAccessLock<T>(work: () => Promise<T>) {
  if (!navigator.locks) throw new Error('Local request storage is unavailable in this browser.')
  return navigator.locks.request(indexKey, async () => {
    const result = await work()
    notifyAccessChange()
    return result
  })
}
export function transact<T>(expectedActor: string, work: (ctx: ReturnType<typeof context>) => Promise<T>) {
  return withAccessLock(() => {
    const ctx = context()
    if (!expectedActor || expectedActor !== ctx.actor) throw new Error('Sign in again to continue.')
    return work(ctx)
  })
}
export function workspaceAccess(actor: string, org: string) {
  const {dir,repo}=context()
  return dir.organization(org)?.kind==='agent'?(registeredAgent(window.localStorage)?canAccessAgentWorkspace(dir,actor,org):{allowed:false,reason:'registration'}):canAccessBrandWorkspace(dir,actor,org,repo.grant(actor,org))
}
export function fixtureWorkspace(name: string) {
  const dir=fixtureDirectory()
  return accounts.find(a=>dir.organization(a.org)?.legacyWorkspace === name)
}


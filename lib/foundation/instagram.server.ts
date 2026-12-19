import 'server-only'

import {slots} from '../instagram/assigned.ts'
export {slots}
export const instagramScopes = ['instagram_business_basic', 'instagram_business_manage_insights'] as const
export const instagramVersion = 'v27.0'
export type Slot = typeof slots[number]
type Env = Readonly<Record<string, string | undefined>>

export function readInstagramSettings(env: Env) {
  const version = env.INSTAGRAM_API_VERSION?.trim()
  const redirect = env.INSTAGRAM_REDIRECT_URI?.trim()
  if (version && version !== instagramVersion) throw Error('Unsupported Instagram API version.')
  if (redirect) {
    let uri: URL
    try { uri = new URL(redirect) } catch { throw Error('Invalid Instagram redirect URI.') }
    if (uri.protocol !== 'https:' || uri.username || uri.password || uri.hash || uri.search) throw Error('Invalid Instagram redirect URI.')
  }
  if (env.INSTAGRAM_APP_ID && !/^\d+$/.test(env.INSTAGRAM_APP_ID)) throw Error('Invalid Instagram application ID.')
  const accounts = new Map<Slot, { accountId: string; creatorHandle: string }>()
  const ids = new Set<string>(), tokens = new Set<string>()
  for (const slot of slots) {
    const id = env['INSTAGRAM_TEST_' + slot + '_ACCOUNT_ID']?.trim()
    const token = env['INSTAGRAM_TEST_' + slot + '_ACCESS_TOKEN']?.trim()
    if (!id && !token) continue
    if (!id || !/^\d+$/.test(id) || !token || ids.has(id) || tokens.has(token)) throw Error('Invalid or duplicate Instagram test slot ' + slot + '.')
    const creatorHandle = 'ccb-demo-creator' + slot
    ids.add(id); tokens.add(token)
    accounts.set(slot, { accountId: id, creatorHandle })
  }
  return { version, redirect, accounts }
}

type IdentityEvidence = { appId: string; accountId: string; scopes: readonly string[]; expiresAt: number }
export interface InstagramVerificationPorts {
  // Server provider adapter must authenticate the token, its issuing app, subject, expiry and grants.
  inspectAuthorizedToken(token: string): Promise<IdentityEvidence>
  resolveCreatorByPublicId(publicId: string): Promise<string | null>
  // Atomically claim unique (appId, providerAccountId) and store a protected vault reference.
  // Same-owner replay is idempotent. A different owner must fail even across concurrent requests.
  claimVerifiedAccount(input: { creatorId: string; appId: string; accountId: string; token: string; expiresAt: number }): Promise<void>
}

export function assertInstagramEvidence(evidence:IdentityEvidence, app:string, accountId:string){
    if (evidence.appId !== app || evidence.accountId !== accountId ||
        !Number.isFinite(evidence.expiresAt) || evidence.expiresAt <= Date.now() ||
        !instagramScopes.every(scope => evidence.scopes.includes(scope)) ||
        evidence.scopes.some(scope => !(instagramScopes as readonly string[]).includes(scope))) throw Error()
}

export async function verifyInternalInstagramSlot(env: Env, slot: Slot, ports: InstagramVerificationPorts) {
  const config = readInstagramSettings(env)
  const account = config.accounts.get(slot)
  if (!account) return false
  if (!env.INSTAGRAM_APP_ID || !config.version) throw Error('Instagram bootstrap is not configured.')
  const token = env['INSTAGRAM_TEST_' + slot + '_ACCESS_TOKEN']!.trim()
  try {
    const creatorId = await ports.resolveCreatorByPublicId(account.creatorHandle)
    if (!creatorId) throw Error()
    const evidence = await ports.inspectAuthorizedToken(token)
    assertInstagramEvidence(evidence,env.INSTAGRAM_APP_ID,account.accountId)
    await ports.claimVerifiedAccount({ creatorId, appId: evidence.appId, accountId: evidence.accountId, token, expiresAt: evidence.expiresAt })
    return true
  } catch { throw Error('Instagram ownership or credential verification failed.') }
}

// Encrypted server-side storage and installed private credential references.
// Refresh outside DB transactions. Compare-and-swap generation prevents resurrection after disconnect.
export interface InstagramCredentialVault {
  withActiveToken<T>(connectionId: string, generation: number, use: (secret: string) => Promise<T>): Promise<T>
  rotate(connectionId: string, generation: number, refreshed: { token: string; issuedAt: number; expiresAt: number }): Promise<boolean>
  revoke(connectionId: string, generation: number): Promise<void>
}
export function canRefreshInstagramToken(issuedAt: number, expiresAt: number, now: number) {
  return Number.isFinite(issuedAt) && Number.isFinite(expiresAt) && issuedAt + 86400000 <= now && now < expiresAt
}

export type EmailClass = 'invalid' | 'consumer' | 'disallowed' | 'unknown' | 'business-candidate'
export type Classification = { kind: EmailClass; email: string; domain: string }
export const policyVersion = 1
const consumers = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'aol.com', 'proton.me', 'protonmail.com', 'rediffmail.com'])
const disallowed = new Set(['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'yopmail.com', 'tempmail.com'])
const candidates = new Set(['ccb.demo', 'lumen.example'])
const invalid: Classification = { kind: 'invalid', email: '', domain: '' }

export function classifyEmail(value: unknown): Classification {
  if (typeof value !== 'string' || value.length > 320) return invalid
  const parts = value.trim().split('@')
  if (parts.length !== 2) return invalid
  const [mailbox, rawDomain] = parts
  if (!/^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(mailbox) || mailbox.length > 64) return invalid
  if (rawDomain.normalize('NFKC') !== rawDomain || !/^[\p{L}\p{M}\p{N}.\-]+$/u.test(rawDomain)) return invalid
  let domain: string
  try { domain = new URL('https://' + rawDomain).hostname } catch { return invalid }
  const labels = domain.split('.')
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) || /^\d+$/.test(labels[labels.length - 1])) return invalid
  const email = mailbox + '@' + domain
  if (email.length > 254) return invalid
  // Block disposable subdomains. Positive evidence and consumer matches require the exact host.
  const blocked = labels.some((_, i) => disallowed.has(labels.slice(i).join('.')))
  return { email, domain, kind: blocked ? 'disallowed' : consumers.has(domain) ? 'consumer' : candidates.has(domain) ? 'business-candidate' : 'unknown' }
}

export interface DomainVerificationProvider {
  evidence(orgId: string, domain: string): { organizationId: string; domain: string; evidenceId: string; current: boolean } | undefined
}
export type Identity = { id: string; email: string; verifiedEmail: string | null; active: boolean; creatorId?: string; adminId?: string }
export type Organization = { id: string; name: string; active: boolean; kind?:'brand'|'agent'; fixtureEligible?:boolean; legacyWorkspace?: string }
export type Membership = { userId: string; orgId: string; role: 'owner' | 'member'; active: boolean }
export type Grant = { requestId: string; userId: string; orgId: string; email: string; status: 'active' | 'revoked'; revision: number }
export interface Directory extends DomainVerificationProvider {
  user(id: string): Identity | undefined
  organization(id: string): Organization | undefined
  membership(userId: string, orgId: string): Membership | undefined
}
export type Reason = 'allowed' | 'sign-in' | 'suspended' | 'membership' | 'email-unverified' | 'business-pending' | 'disallowed' | 'forbidden' | 'revoked' | 'rejected'
export const decision = (reason: Reason) => ({ allowed: reason === 'allowed', reason })
export function canAccessCreatorWorkspace(user?: Identity) {
  return decision(!user ? 'sign-in' : !user.active ? 'suspended' : user.creatorId ? 'allowed' : 'forbidden')
}
export function canAccessOrganization(dir: Directory, userId: string, orgId: string) {
  const user = dir.user(userId)
  const m = dir.membership(userId, orgId)
  return decision(!user || user.id !== userId ? 'sign-in' : !user.active ? 'suspended' : dir.organization(orgId)?.id !== orgId || !dir.organization(orgId)?.active || !m?.active || m.userId !== userId || m.orgId !== orgId ? 'membership' : 'allowed')
}
export function canAccessAgentWorkspace(dir:Directory,userId:string,orgId:string){
  const membership=canAccessOrganization(dir,userId,orgId),org=dir.organization(orgId),user=dir.user(userId)
  if(!membership.allowed)return membership
  return decision(org?.kind==='agent'&&org.fixtureEligible===true&&!!user?.verifiedEmail?'allowed':'forbidden')
}
export function canAccessBrandWorkspace(dir: Directory, userId: string, orgId: string, grant?: Grant) {
  const membership = canAccessOrganization(dir, userId, orgId)
  if (!membership.allowed) return membership
  const user = dir.user(userId)!
  if(dir.organization(orgId)?.kind==='agent')return decision('forbidden')
  const address = classifyEmail(user.email)
  if (!user.verifiedEmail || address.email !== classifyEmail(user.verifiedEmail).email) return decision('email-unverified')
  if (address.kind === 'invalid' || address.kind === 'disallowed') return decision('disallowed')
  const proof = dir.evidence(orgId, address.domain)
  if (address.kind !== 'consumer' && proof?.current && proof.evidenceId && proof.domain === address.domain && proof.organizationId === orgId) return decision('allowed')
  if (grant?.userId === userId && grant.orgId === orgId && grant.email === address.email) return decision(grant.status === 'active' ? 'allowed' : 'revoked')
  return decision('business-pending')
}
export function canSubmitBrandAccessRequest(dir: Directory, actor: string, orgId: string) {
  const access = canAccessOrganization(dir, actor, orgId)
  if (!access.allowed) return access
  const user = dir.user(actor)!
  if(dir.organization(orgId)?.kind==='agent')return decision('forbidden')
  const address = classifyEmail(user.email)
  return decision(address.kind === 'invalid' || address.kind === 'disallowed' ? 'disallowed' : 'allowed')
}
export function canReviewBrandAccessRequest(dir: Directory, actor: string) {
  const user = dir.user(actor)
  return decision(user?.id === actor && user.active && user.adminId ? 'allowed' : 'forbidden')
}
export function canViewBrandAccessRequest(dir: Directory, actor: string, owner: string) {
  return decision(dir.user(actor)?.active && (actor === owner || canReviewBrandAccessRequest(dir, actor).allowed) ? 'allowed' : 'forbidden')
}
export function canGrantBrandAccessException(dir: Directory, actor: string, owner: string, org: string, email: string) {
  if (actor === owner || !canReviewBrandAccessRequest(dir, actor).allowed) return decision('forbidden')
  const eligible = canSubmitBrandAccessRequest(dir, owner, org)
  if (!eligible.allowed) return eligible
  const user=dir.user(owner)!
  return decision(user.verifiedEmail && classifyEmail(user.verifiedEmail).email===email && classifyEmail(user.email).email===email ? 'allowed':'email-unverified')
}
export function canRevokeBrandAccessException(dir: Directory, actor: string, owner: string) {
  return decision(actor !== owner && canReviewBrandAccessRequest(dir, actor).allowed ? 'allowed' : 'forbidden')
}


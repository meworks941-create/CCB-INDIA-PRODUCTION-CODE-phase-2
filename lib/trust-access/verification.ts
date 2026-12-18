import {classifyEmail, canAccessOrganization, canAccessBrandWorkspace, type Directory, type Grant, type EmailClass} from './policy.ts'
import type {Status} from './requests.ts'
export type Verification = {
  email: 'unverified' | 'verified'
  classification: EmailClass | 'individual-exception'
  business: 'pending' | 'verified'
  exception: 'none' | 'approved' | 'revoked'
  request?: Status
}
export function verification(dir:Directory,actor:string,org:string,grant?:Grant,request?:Status):Verification {
  const user=dir.user(actor)
  const address=classifyEmail(user?.email)
  const verified=!!address.email && !!user?.verifiedEmail && classifyEmail(user.verifiedEmail).email===address.email
  const scoped=grant?.userId===actor && grant.orgId===org && grant.email===address.email ? grant : undefined
  const business=canAccessBrandWorkspace(dir,actor,org).allowed
  const active=!!scoped && scoped.status==='active' && verified && canAccessOrganization(dir,actor,org).allowed && address.kind!=='disallowed'
  return {email:verified?'verified':'unverified',classification:active?'individual-exception':address.kind,business:business?'verified':'pending',exception:active?'approved':scoped?.status==='revoked'?'revoked':'none',request}
}
export interface AuthenticatedIdentityProvider {
  // Both the email/password and OAuth adapters resolve the current server session.
  current():Promise<{subject:string;email:string;verifiedEmail:string|null;active:boolean}|null>
}


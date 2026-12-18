import {registeredAgent} from '../trust-access/agent.ts'
import {canonicalPair,type Party} from './participants.ts'
import { readModeration } from '../moderation/storage.ts'
import { demoBrandId } from '../campaigns/identity.ts'
import { accounts, fixtureDirectory, organizations } from '../trust-access/fixtures.ts'
import { canAccessAgentWorkspace, canAccessCreatorWorkspace, canAccessBrandWorkspace } from '../trust-access/policy.ts'
import { localRepository, sessionActor, withAccessLock } from '../trust-access/browser.ts'
import { creators, verifiedCreatorProfile } from '../ccb-data.ts'
import { permissions, RelationshipIndex, type Actor, type Authority, type Command, type Pair, type Side } from './model.ts'

export const relationshipKey='ccb:relationships:v1'
const creatorIds=new Set(creators.map(c=>c.id))
export const identityDirectory=fixtureDirectory()
const orgIndex=new Map(organizations.map(o=>[o.id,o]))
const workspaceIndex=new Map(organizations.filter(o=>o.legacyWorkspace).map(o=>[o.legacyWorkspace!,o.id]))
export function partyFor(id:string):Party{
  const org=orgIndex.get(id)
  return {side:org?.kind==='agent'?'agent':org?'brand':'creator',id}
}
export const networkPair=(a:Actor,id:string)=>canonicalPair({side:a.side,id:a.participant},partyFor(id))
export function localAuthority():Authority {
  const allowedOrgs=new Set<string>()
  const allowedMembers=new Set<string>()
  for(const a of accounts){
    if(a.org && (partyFor(a.org).side==='agent'?canAccessAgentWorkspace(identityDirectory,a.id,a.org):canAccessBrandWorkspace(identityDirectory,a.id,a.org,localRepository().grant(a.id,a.org))).allowed){
      allowedOrgs.add(a.org);allowedMembers.add(JSON.stringify([a.id,a.org]))
    }
  }
  let policy: ReturnType<typeof readModeration> | null
  try { policy = readModeration() } catch { policy = null }
  return {social:(side,id)=>!!policy && !policy.socialRestricted({ side, id }),organization:id=>allowedOrgs.has(id)&&partyFor(id).side==='brand',agent:id=>allowedOrgs.has(id)&&partyFor(id).side==='agent',creator:id=>creatorIds.has(id) && (id!==verifiedCreatorProfile.id || canAccessCreatorWorkspace(identityDirectory.user(accounts[0].id)).allowed),
    actor:(user,side,participant)=>{
      const identity=identityDirectory.user(user)
      return side==='creator'?canAccessCreatorWorkspace(identity).allowed && identity?.creatorId===participant:
        (side!=='agent'||registeredAgent(localStorage)) && side===partyFor(participant).side && allowedMembers.has(JSON.stringify([user,participant]))&&!!identityDirectory.membership(user,participant)?.active
    }}
}
export function routeProfileAllowed(creator:string){
  const user=sessionActor()
  if(!user)return !!localAuthority().social?.('creator',creator)
  const account=accounts.find(a=>a.id===user)
  if(!account)return false
  const auth=localAuthority()
  if(account.creatorId===creator)return auth.actor(user,'creator',creator)
  if(account.creatorId || partyFor(account.org).side==='agent')return false // New recipient categories use the narrow professional projection.
  const actor=currentActor('brand',account.org),index=readRelationships()
  return !!index && permissions(auth,actor,index.get({creator,org:account.org})).visible
}
export function currentActor(side:Side,org:string):Actor {
  const user=sessionActor()
  return {user,side,participant:side!=='creator'?org:identityDirectory.user(user)?.creatorId??''}
}
// Historical authorship is checked independently from today's access grant.
const storedIdentity:Authority={
  creator:id=>creatorIds.has(id),
  organization:id=>!!identityDirectory.organization(id)&&partyFor(id).side==='brand',agent:id=>partyFor(id).side==='agent',
  actor:(user,side,id)=>side==='creator'?identityDirectory.user(user)?.creatorId===id:
    partyFor(id).side===side && identityDirectory.membership(user,id)?.orgId===id,
}
let cachedRaw:string|null|undefined
let cached:RelationshipIndex|null=null
export function readRelationships(){
  try {
    const raw=localStorage.getItem(relationshipKey)
    if(raw!==cachedRaw){
      cachedRaw=raw
      cached=null
      cached=RelationshipIndex.restore(raw,storedIdentity)
    }
    return cached
  } catch { return null }
}
export async function mutateRelationship(a:Actor,p:Pair,cmd:Command){
  return withAccessLock(async()=>{
    if(!a.user || sessionActor()!==a.user)throw Error('Sign in again.')
    const raw=localStorage.getItem(relationshipKey)
    const index=RelationshipIndex.restore(raw,storedIdentity)
    if(index.apply(localAuthority(),a,p,cmd,new Date().toISOString()))
      localStorage.setItem(relationshipKey,JSON.stringify({version:index.entries.some(e=>e.kinds)?2:1,entries:index.entries}))
  })
}
export const organizationForWorkspace=(name:string)=>workspaceIndex.get(name)??''


export function commercialAllowed(side:Side,creator:string,brand:string,ownerBrandId?:string){
  const org=organizationForWorkspace(brand)
  const actor=currentActor(side==='brand'&&partyFor(org).side==='agent'?'agent':side,org), auth=localAuthority(),index=readRelationships()
  if(!index || !auth.actor(actor.user,actor.side,actor.participant))return false
  // Legacy opportunity fixtures without a networking identity retain their existing application policy.
  const expected=demoBrandId(brand)
  if(!expected || ownerBrandId!==undefined && ownerBrandId!==expected)return false
  if(!org)return side==='creator' && actor.participant===creator && (auth.social?.('creator',creator) ?? true)
  return permissions(auth,actor,index.get(canonicalPair({side:'creator',id:creator},partyFor(org)))).initiateCommercial
}

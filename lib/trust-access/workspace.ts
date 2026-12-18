import {canAccessBrandWorkspace,type Directory,type Grant} from './policy.ts'
export type TenantCampaign = { id:string;ownerBrandId?:string;title:string;status:string }
// Resolve eligibility before reading any private campaign source.
export function readOrganizationWorkspace(dir:Directory,actor:string,org:string,grant:Grant|undefined,load:()=>readonly TenantCampaign[]) {
  if(!canAccessBrandWorkspace(dir,actor,org,grant).allowed)throw new Error('Workspace access denied.')
  const campaigns=load().filter(c=>c && c.ownerBrandId===org && typeof c.id==='string' && typeof c.title==='string' && typeof c.status==='string')
  return {organization:dir.organization(org)!.name,role:dir.membership(actor,org)!.role,campaigns:campaigns.map(({id,title,status})=>({id,title,status}))}
}


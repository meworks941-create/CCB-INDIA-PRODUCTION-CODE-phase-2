import { type Directory, type Identity, type Organization, type Membership, classifyEmail } from './policy.ts'
import { type Form } from './requests.ts'

export const agentOrg='agent-meridian'
export const agentName='Meridian Talent Studio'
export const agentUser='demo-meridian'
export const peerUser='demo-creator-peer'
export const organizations: Organization[] = [
  {id:'brand-demo-finedge-india',name:'FinEdge India',active:true,legacyWorkspace:'FinEdge India'},
  {id:'brand-demo-urbanleaf-studio',name:'UrbanLeaf Studio',active:true,legacyWorkspace:'UrbanLeaf Studio'},
  {id:agentOrg,name:agentName,active:true,kind:'agent',fixtureEligible:true,legacyWorkspace:agentName},
  {id:'org-nila',name:'Nila Paper Studio',active:true},
  {id:'org-loom',name:'Loom Field',active:true},
  {id:'org-lumen',name:'Lumen Works',active:true},
]
export const accounts = [
  {id:'demo-creator',email:'creator@ccb.demo',creatorId:'creator-owner',org:''},
  {id:'demo-finedge',email:'brand@ccb.demo',org:'brand-demo-finedge-india'},
  {id:'demo-urbanleaf',email:'brand2@ccb.demo',org:'brand-demo-urbanleaf-studio'},
  {id:'demo-nila',email:'nila.fixture@gmail.com',org:'org-nila'},
  {id:'demo-loom',email:'loom.fixture@outlook.com',org:'org-loom'},
  {id:'demo-lumen',email:'owner@lumen.example',org:'org-lumen'},
  {id:'demo-lumen-member',email:'member@lumen.example',org:'org-lumen'},
  {id:agentUser,email:'agent@meridian.example',org:agentOrg},
  {id:peerUser,email:'peer@ccb.demo',creatorId:'creator-1',org:''},
]
export const demoAdmin = 'fixture-reviewer'
export function fixtureDirectory(reviewer?: string): Directory {
  const users = new Map<string,Identity>(accounts.map(a=>[a.id,{...a,verifiedEmail:a.id==='demo-lumen-member'?null:a.email,active:true}]))
  if (reviewer) users.set(reviewer,{id:reviewer,adminId:reviewer,email:'',verifiedEmail:null,active:true})
  const orgs = new Map(organizations.map(o=>[o.id,o]))
  const members = new Map<string,Membership>(accounts.filter(a=>a.org).map(a=>[a.id+'|'+a.org,{userId:a.id,orgId:a.org,role:a.id==='demo-lumen-member'?'member':'owner',active:true}]))
  return { user:id=>users.get(id),organization:id=>orgs.get(id),membership:(id,org)=>members.get(id+'|'+org),
    evidence:(id,domain)=>orgs.get(id)?.kind!=='agent' && orgs.get(id)?.legacyWorkspace && domain === 'ccb.demo' ? {organizationId:id,domain,evidenceId:'fixture-proof-'+id,current:true}:undefined }
}
export const accountForEmail = (input: string) => accounts.find(a=>a.email === classifyEmail(input).email)
export function sampleForm(org: string,email: string): Form {
  const name = organizations.find(o=>o.id===org)?.name ?? ''
  return {name:'Asha Rao',business:name,email,phone:'+91 00000 12345',industry:'Retail',country:'India',state:'Karnataka',city:'Bengaluru',link:'https://nila.example',description:'An independent stationery studio creating illustrated paper goods.',reason:'We would like to work with creators on our first product collection.',consent:false}
}


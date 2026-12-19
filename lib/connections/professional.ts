import {creators} from '../ccb-data.ts'
import {organizations,agentOrg} from '../trust-access/fixtures.ts'
import {canonicalPair,partyOf,type Party} from './participants.ts'
import {permissions,type Actor,type Authority,type RelationshipIndex} from './model.ts'

export type ProfessionalCard=Readonly<Party&{name:string;description:string;location:string}>
const catalog:ProfessionalCard[]=[
  ...creators.map(c=>({side:'creator' as const,id:c.id,name:c.name,description:c.category,location:c.city})),
  ...organizations.map(o=>({side:o.kind??'brand',id:o.id,name:o.name,description:o.id===agentOrg?'Independent campaign coordination · fictional verified Agency':'Professional organization',location:''}))
]
const byId=new Map(catalog.map(card=>[JSON.stringify([card.side,card.id]),card]))
export const profiles:readonly ProfessionalCard[]=catalog
export function professionalDisplay(target:Party){return byId.get(JSON.stringify([target.side,target.id]))??null}
export function professionalProfile(actor:Actor,target:Party,auth:Authority,index:RelationshipIndex){
  const card=professionalDisplay(target)
  if(!card)return null
  const r=index.get(canonicalPair(partyOf(actor),target))
  return permissions(auth,actor,r).visible?card:null
}

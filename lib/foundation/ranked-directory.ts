import type {ComparisonProfile} from '../creator-comparison/model'
import type {Campaign} from '../ccb-data'
import type {SafeMetric} from '../portfolio-disclosure'
import {prepareDirectory,assessCampaign} from '../planning/prepare.ts'
import {rank} from '../brand-matching/scoring.ts'
import {campaignMatchingLimitations} from '../brand-matching/brief.ts'

export type PlanningPerson={id:string;name:string;category:string|null;location:string|null;fee:number|null;listed:boolean;metric?:SafeMetric|null}
export const directorySize=20
export function planningDirectory(input:{people:PlanningPerson[];campaign:Campaign}|null,workspace:string,selected:string){
  const directory=new Map<string,ComparisonProfile>()
  const listed:string[]=[]
  for(const person of input?.people??[]){
    if(person.listed)listed.push(person.id)
    directory.set(person.id,{row:{name:person.name,id:person.id,source:'professional',handle:'',description:'',
      fields:{category:person.category?[person.category]:[],location:person.location?[person.location]:[],language:[],service:[],skill:[],availability:[]},
      audience:{},values:person.metric?{followers:person.metric.value}:{}},portfolio:person.metric?{metrics:[person.metric],content:[],collaborations:[]}:null,commercial:person.fee===null?undefined:{
      packageReference:{owner:workspace,campaign:selected,requirementsRevision:input!.campaign.requirementsRevision!},
      quote:{amount:person.fee/100,currency:'INR',unit:'per-campaign',confirmed:false}}})
  }
  return {directory,listed}
}

export function matchesQuery(row:PlanningPerson,query:string){
 return [row.name,row.category,row.location].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase())
}
export function resultPage<T extends {id:string}>(ordered:T[],offset:number,pinned:string[]){
 if(!Number.isSafeInteger(offset)||offset<0||offset%directorySize!==0)throw Error('Invalid page.')
 const page=ordered.slice(offset,offset+directorySize)
 const displayed=new Set(page.map(x=>x.id))
 return {page,total:ordered.length,more:offset+directorySize<ordered.length,extra:[...new Set(pinned)].filter(id=>!displayed.has(id))}
}
export function rankDirectory(input:{campaign:Campaign;people:PlanningPerson[]},workspace:string,day:string,query:string,offset:number,pinned:string[],applicants=false){
 const {directory}=planningDirectory(input,workspace,input.campaign.id)
 const pool=prepareDirectory(directory,null,day)
 // Keep the population for cohort calculations independent of search and pagination.
 const ids=new Set(input.people.filter(p=>(!applicants||p.fee!==null)&&matchesQuery(p,query)).map(p=>p.id))
 const requested=new Set(pinned.filter(id=>directory.has(id)))
 const assessed=assessCampaign(input.campaign,directory,pool,new Set([...ids,...requested]),day)
 const sorted=rank(assessed.matches.filter(r=>ids.has(r.id)))
 const result=resultPage(sorted,offset,[...requested])
 const extra=new Set(result.extra)
 return {...result,extraMatches:assessed.matches.filter(x=>extra.has(x.id)),limitations:campaignMatchingLimitations(input.campaign)}
}
export function checkList(value:unknown,maximum:number){
 if(!Array.isArray(value)||value.length>maximum||value.some(id=>typeof id!=='string')||new Set(value).size!==value.length)throw Error('Invalid selection.')
 return value as string[]
}

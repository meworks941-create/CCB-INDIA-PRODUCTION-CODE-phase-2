import type {WorkspaceData} from '../instagram/prepare.ts'
import {labelCategory,words,keyOf,type Market,type Category} from './topics.ts'

export const objectives={views:'views',reach:'reach',interactions:'total_interactions'} as const
export type Objective=keyof typeof objectives
export const formats=['reel','carousel','image','video'] as const
export type Format=typeof formats[number]
type Post={tokens:string[];tags:Set<string>;category:Category;format:string;value:number|null}
export type Evidence={profile:Category;categories?:Category[];posts:Post[];objective:Objective|null}
type Connected=Extract<WorkspaceData,{state:'connected'}>
type Media=Connected['media'][number]
const hour=3600000
const time=(s:string)=>typeof s==='string'&&/(Z|[+-]\d\d:?\d\d)$/i.test(s)?Date.parse(s):NaN
export function comparable(post:Media,objective:Objective,now:number){
 const published=time(post.published)
 if(!Number.isFinite(published)||!formats.includes(post.format as Format)||published>now||now-published>=60*24*hour)return null
 const samples=new Map<number,number|null>()
 for(const row of [...post.history??[],post]){
  const at=time(row.collected),age=(at-published)/hour
  const value=row.metrics?.[objectives[objective]]
  if(!Number.isFinite(at)||at>now||age<144||age>192||typeof value!=='number'||!Number.isSafeInteger(value)||value<0)continue
  samples.set(at,samples.has(at)&&samples.get(at)!==value?null:value)
 }
 const target=published+168*hour
 return [...samples].filter(v=>v[1]!==null).sort(([a],[b])=>Math.abs(a-target)-Math.abs(b-target)||a-b)[0]?.[1]??null
}
// p10_read joins the requested owner, current generation, p09.1, unknown paid scope and lifetime sets.
export function personalEvidence(data:WorkspaceData,profile:string,rights:{content:boolean;engagement:boolean;planning:boolean},geo:Market,now:number):Evidence{
 const result:Evidence={profile:labelCategory(profile,geo),posts:[],objective:null}
 const labels=profile.split(/[,;|\n]/).map(name=>labelCategory(name.trim(),geo)).filter(c=>c!=='other')
 if(labels.length>1)result.categories=[...new Set(labels)]
 if(data.state!=='connected'||!rights.content||!data.account||!Number.isSafeInteger(data.generation))return result
 const obj=data.preferences?.objective
 if(rights.planning&&obj&&Object.hasOwn(objectives,obj)&&(obj!=='interactions'||rights.engagement))result.objective=obj as Objective
 const ids=new Set<string>(),external=new Set<string>()
 for(const post of data.media.slice(0,200)){
  const published=time(post.published)
  if(!post.id||!post.external||ids.has(post.id)||external.has(post.external)||!Number.isFinite(published)||published>now||now-published>=60*24*hour)continue
  ids.add(post.id);external.add(post.external)
  result.posts.push({tokens:words(post.caption??'',geo),tags:new Set((post.tags??[]).map(keyOf)),
   category:labelCategory(post.category??'',geo),format:post.format,
   value:result.objective?comparable(post,result.objective,now):null})
 }
 return result
}

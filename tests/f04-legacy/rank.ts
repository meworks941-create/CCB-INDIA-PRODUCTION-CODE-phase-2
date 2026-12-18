import {median} from '../../lib/content-intelligence/statistics.ts'
import {classify,keyOf,type Category,type Feed,type Topic} from './topics.ts'

export type Sample={format:string;views:number|null;engagement:number|null;category:Category;text:string}
export type Evidence={profile:string;posts:Sample[];marketShare:number|null;window:string|null}
type Factor={label:string;weight:number;value:number}
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const approaches:Partial<Record<Category,string>>={
 education:'Break one question into three steps',finance:'Explain a term behind the headlines',
 tech:'Walk through one practical use case',
 style:'Show how to recreate a look',food:'Make a step-by-step recipe',travel:'Build a short itinerary',
 sports:'Break down a key moment',news:'Put the headlines in context',business:'Explain what changed for customers',
 entertainment:'Share your take on the discussion',health:'Explain a common question with sources'
}
function formats(posts:Sample[]){
 const group=new Map<string,number[]>()
 for(const p of posts){
  if(p.views===null||!['image','carousel','reel','video'].includes(p.format))continue
  const values=group.get(p.format)??[]
  values.push(p.views)
  group.set(p.format,values)
 }
 const candidates=[...group].filter(([,v])=>v.length>=3).map(([format,v])=>({format,count:v.length,views:median(v)!}))
 .sort((a,b)=>b.views-a.views||b.count-a.count||a.format.localeCompare(b.format))
 return candidates[0]?.views>0?candidates[0]:null
}
const typical=(posts:Sample[],metric:'views'|'engagement')=>{
 const v=posts.map(p=>p[metric]).filter((v):v is number=>v!==null&&Number.isFinite(v))
 return v.length>=3?median(v):null
}
export function rank(feed:Feed,evidence:Evidence,now:number){
 const {profile,posts,marketShare}=evidence
 const niche=classify(profile),profileText=' '+keyOf(profile)+' '
 const peak=Math.max(0,...feed.items.map(t=>t.traffic??0))
 const baseViews=typical(posts,'views'),baseRate=typical(posts,'engagement')
 const allFormat=formats(posts)
 const labeled=posts.filter(p=>p.category!=='other')
 const indexed=posts.map(p=>({p,text:' '+keyOf(p.text)+' '}))
 function evaluate(t:Topic){
  const factors:Factor[]=[]
  const add=(label:string,weight:number,value:number)=>factors.push({label,weight,value:clamp(value)})
  if(t.published!==null)add('Freshness',15,2**(-Math.max(0,now-t.published)/86400000))
  if(peak>0&&t.traffic!==null)add('Relative search demand',20,Math.log1p(t.traffic)/Math.log1p(peak))
  const publicCount=factors.length
  const phrase=keyOf(t.title)
  const match=(s:string)=>phrase.length>=3&&/\p{L}/u.test(phrase)&&s.includes(' '+phrase+' ')
  const profileHit=match(profileText)||niche!=='other'&&niche===t.category
  if(profileHit||niche!=='other')add(profileHit?'Matches your profile':'Outside your niche',25,profileHit?1:0)
  const exact=indexed.filter(i=>match(i.text)).map(i=>i.p)
  const related=t.category==='other'?[]:labeled.filter(p=>p.category===t.category)
  if(exact.length||labeled.length)add(exact.length?'Topic in your posts':'Category overlap',12,exact.length?1:related.length/labeled.length)
  if(marketShare!==null)add('Reported follower share',5,marketShare)
  const sample=exact.length>=3?exact:related
  const group=sample===exact?'topic':'category'
  const views=typical(sample,'views'),rate=typical(sample,'engagement')
  if(views!==null&&baseViews)add('Median '+group+' views',9,views/(views+baseViews))
  if(rate!==null&&baseRate)add('Median '+group+' engagement',9,rate/(rate+baseRate))
  const local=formats(sample)
  if(local&&baseViews)add('Format fit',5,local.views/(local.views+baseViews))
  const format=local??allFormat
  const personalized=factors.length>publicCount
  const score=personalized?Math.round(100*factors.reduce((s,f)=>s+f.value*f.weight,0)/factors.reduce((s,f)=>s+f.weight,0)):null
  const reason=profileHit?'Profile match':exact.length?'In your posts':related.length?'Category match':marketShare!==null?'Audience market':'Search activity'
  return {...t,score,reason,factors:personalized?factors:[],format:format?{...format,basis:local?group:'account'}:null,
   approach:approaches[t.category]??'Answer one question about this topic'}
 }
 const items=feed.items.map(evaluate)
 const personalized=items.some(t=>t.score!==null)
 const general=(a:Topic,b:Topic)=>(b.traffic??-1)-(a.traffic??-1)||(b.published??0)-(a.published??0)
 const top=[...items].sort((a,b)=>(b.score??-1)-(a.score??-1)||general(a,b)).slice(0,5).map(t=>t.title)
 return {geo:feed.geo,retrieved:feed.retrieved,personalized,items:items.sort(general),top,window:evidence.window}
}
export type Ranking=ReturnType<typeof rank>

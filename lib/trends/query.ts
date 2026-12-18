import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {categories,market,keyOf,rule,classify,type Market,type Category} from './topics.ts'
import {rank,type Region,type Topic,type Change,type Picked} from './rank.ts'
import {safeSource} from './rss.ts'
import type {Evidence} from './evidence.ts'

export type Query={geo?:Market;view:'top'|'library'|'history';text:string;category:Category|null;presence:'current'|'retained';topicId?:string;cursor?:string}
export type View={geo:Market;asOf:string|null;state:Region['state'];items:Picked[];changes:Change[];total:number;next?:string;reset:boolean}
export type Result={status:'ok';view:View;regions:Market[];calendar:boolean;objective:boolean}|{status:'disabled'|'unavailable'|'denied'|'error'}
const secret=randomBytes(32)
export function parseQuery(q:Query,page:string){
 if(!q||Object.getPrototypeOf(q)!==Object.prototype||Object.keys(q).some(k=>!['geo','view','text','category','presence','topicId','cursor'].includes(k))||
  !['Content Studio','Overview','Posting Intelligence'].includes(page)||page!=='Content Studio'&&q.view!=='top'||
  !['top','library','history'].includes(q.view)||typeof q.text!=='string'||Array.from(q.text).length>100||
  /[\p{Cc}\p{Cs}]/u.test(q.text)||!['current','retained'].includes(q.presence)||q.view==='top'&&q.presence!=='current'||
  q.category!==null&&(typeof q.category!=='string'||!Object.hasOwn(categories,q.category))||
  (q.view==='history'?typeof q.topicId!=='string'||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(q.topicId):q.topicId!==undefined)||
  q.cursor!==undefined&&(typeof q.cursor!=='string'||q.cursor.length>100||q.view==='top'))throw Error('Invalid request')
 if(q.geo!==undefined)market(q.geo)
 return {...q,text:keyOf(q.text)}
}
export function chooseMarket(explicit:Market|undefined,targets:string[],enabled:Market[]){
 if(explicit)return enabled.includes(explicit)?explicit:null
 const saved=enabled.filter(m=>targets.includes(m))
 return saved.length===1?saved[0]:enabled.includes('IN')?'IN':null
}
export function project(region:Region,q:Query,evidence:Evidence,scope:unknown,links:boolean):View{
 const {geo,asOf,state}=region
 const empty={geo,asOf,state,items:[],changes:[],total:0,reset:false}
 if(state==='unavailable'||q.view==='top'&&state!=='fresh')return empty
 const history=q.view==='history',limit=history?100:q.view==='library'?20:5
 const raw=region.items as Topic[]
 const filtered=history?[]:raw.filter(t=>(q.presence==='retained'||!t.left)&&keyOf(t.title).includes(q.text)&&(!q.category||q.category===classify(t.title,geo)))
 const ordered=history?region.items as Change[]:rank(filtered,geo,evidence,state==='fresh')
 const total=ordered.length
 const fingerprint=createHmac('sha256',secret).update(JSON.stringify([rule,process.versions.icu,scope,geo,asOf,state,q.view,q.text,q.category,q.presence,q.topicId,links,ordered])).digest()
 const sign=(offset:number)=>createHmac('sha256',secret).update(fingerprint).update(String(offset)).digest('base64url')
 let offset=0,reset=false
 if(q.cursor!==undefined){
  const [start,signature,...more]=q.cursor.split('.'),index=Number(start)
  if(!more.length&&Number.isInteger(index)&&index>0&&index<total&&index%limit===0&&String(index)===start&&
    /^[\w-]{43}$/.test(signature??'')&&timingSafeEqual(Buffer.from(signature),Buffer.from(sign(index))))offset=index
  else reset=true
 }
 const end=offset+limit
 const page=ordered.slice(offset,end)
 const next=q.view!=='top'&&end<total?end+'.'+sign(end):undefined
 if(history)return {...empty,changes:page as Change[],total,next,reset}
 const items=(page as Picked[]).map(t=>({...t,sources:!links||t.left?[]:
  t.sources.slice(0,3).flatMap(s=>safeSource(s.url,s.publisher)??[])}))
 return {...empty,items,total,next,reset}
}

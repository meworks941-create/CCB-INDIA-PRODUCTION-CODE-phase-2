import {SaxesParser} from 'saxes'
import {market,keyOf,type Market} from './topics.ts'

export const source=(geo:Market)=>'https://trends.google.com/trending/rss?geo='+market(geo)
const ht='https://trends.google.com/trending/rss',atom='http://www.w3.org/2005/Atom'
const bytes=(s:string)=>Buffer.byteLength(s)
const invalid=():never=>{throw Error('Invalid regional snapshot')}
const unsafe=(s:string)=>/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(s)
const maxBytes=1048576
export type Publisher={url:string;publisher:string}
export type Item={key:string;title:string;traffic:string|null;published:string|null;sources:Publisher[]}
export function safeSource(url:string,publisher:string):Publisher|null{
 if(typeof url!=='string'||typeof publisher!=='string'||unsafe(url)||unsafe(publisher)||/[\s\\]/u.test(url)||!/^https:\/\//i.test(url))return null
 try{
  const u=new URL(url)
  if(u.username||u.password||u.port||u.protocol!=='https:'||u.hostname.length>253||
    !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/.test(u.hostname)||
    /\.(?:lan|local|internal|localhost|test|invalid|home|example|onion|arpa|corp)$/.test(u.hostname))return null
  u.hash=''
  const name=publisher.normalize('NFC').trim()
  return bytes(u.href)<=2048&&name&&bytes(name)<=160&&!/[<>]/.test(name)?{publisher:name,url:u.href}:null
 }catch{return null}
}
export function bucket(s:string){
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)\+$/.test(s.trim()))return null
 const label=s.trim().replaceAll(',','').replace(/^0+(?=\d)/,'')
 return label.length<=16?label:null
}
function publishedAt(raw:string,now:number){
 if(!/(?:[+-]\d\d:?\d\d|Z|GMT|UTC)$/i.test(raw.trim()))return null
 const ms=Date.parse(raw)
 if(ms>now+600000)invalid()
 return Number.isFinite(ms)?new Date(ms).toISOString().slice(0,19)+'Z':null
}
const cmp=(a:string,b:string)=>Buffer.compare(Buffer.from(a),Buffer.from(b))
function combine(rows:Item[]):Item{
 const sorted=rows.sort((a,b)=>cmp(b.published??'',a.published??'')||cmp(a.title,b.title))
 const first=sorted[0]
 const conflict=rows.some(r=>r.published===first.published&&r.title===first.title&&r.traffic!==first.traffic)
 const links=new Map<string,Publisher>()
 for(const row of rows)for(const link of row.sources)if(!links.has(link.url))links.set(link.url,link)
 const sources=[...links.values()].sort((a,b)=>cmp(a.url,b.url)).slice(0,3)
 while(jsonBytes(sources)>8192)sources.pop()
 return {...first,traffic:conflict?null:first.traffic,sources}
}
// PostgreSQL jsonb text uses spaces after object separators and delimiters.
function jsonBytes(value:unknown):number{
 if(value===null||typeof value!=='object')return bytes(JSON.stringify(value))
 const keys=Object.keys(value)
 return 2+Math.max(0,keys.length-1)*2+Object.entries(value).reduce((n,[k,v])=>n+(Array.isArray(value)?0:bytes(JSON.stringify(k))+2)+jsonBytes(v),0)
}
export function parseSnapshot(xml:string,geo:Market,now:number,allowLinks=false){
 if(bytes(xml)>maxBytes||/<!DOCTYPE|<!ENTITY/i.test(xml))invalid()
 const parser=new SaxesParser({xmlns:true})
 const stack:{tag:string;text:string}[]=[],groups=new Map<string,Item[]>()
 let row:Record<string,string>=Object.create(null),article:Record<string,string>=Object.create(null)
 let links:Publisher[]=[],nodes=0,count=0,channel=0,self=0,channelLink=0,missing=0
 const item='rss/channel/item',news=item+'/ht:news_item'
 parser.on('doctype',invalid)
 parser.on('xmldecl',d=>{if(d.encoding&&!/^utf-?8$/i.test(d.encoding))invalid()})
 parser.on('opentag',t=>{
  if(stack.length>=16||++nodes>10000||t.uri==='http://www.w3.org/2001/XInclude'||t.prefix==='ht'&&t.uri!==ht)invalid()
  const tag=(t.uri===ht?'ht:':t.uri===atom?'atom:':t.uri?'unknown:':'')+t.local
  stack.push({tag,text:''})
  const path=stack.map(x=>x.tag).join('/')
  if(path==='rss/channel'&&++channel!==1)invalid()
  if(path==='rss/channel/atom:link'&&t.attributes.rel?.value==='self'){
   if(++self!==1||t.attributes.href?.value!==source(geo))invalid()
  }
  if(tag==='item'&&path!==item)invalid()
  if(path===item){
   if(++count>50)invalid()
   row=Object.create(null);links=[]
  }
  if(path===news)article=Object.create(null)
  if(path.startsWith(item+'/title/')||path.startsWith(item+'/pubDate/')||path.startsWith(item+'/ht:approx_traffic/'))invalid()
 })
 const add=(s:string)=>{const n=stack.at(-1);if(n)n.text+=s}
 parser.on('text',add);parser.on('cdata',add)
 parser.on('closetag',()=>{
  const path=stack.map(x=>x.tag).join('/'),{tag,text}=stack.pop()!
  const parent=path.slice(0,-tag.length-1)
  if(path==='rss/channel/link'&&(++channelLink!==1||text.trim()!==source(geo)))invalid()
  if(parent===item&&['title','pubDate','ht:approx_traffic'].includes(tag)){
   if(Object.hasOwn(row,tag))invalid()
   row[tag]=text
  }else if(allowLinks&&parent===news&&['ht:news_item_url','ht:news_item_source'].includes(tag))article[tag]=text
  else if(allowLinks&&path===news){
   const link=safeSource(article['ht:news_item_url'],article['ht:news_item_source'])
   if(link)links.push(link)
  }else if(path===item){
   if(!row.title||unsafe(row.title))invalid()
   const title=row.title.normalize('NFC').replace(/\p{White_Space}+/gu,' ').trim(),key=keyOf(title)
   if(!/[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{M}]/u.test(key)||bytes(title)>768||bytes(key)>768||unsafe(key)||/<[^>]+>/.test(title))invalid()
   const traffic=bucket(row['ht:approx_traffic']??'')
   if(!traffic)missing++
   const list=groups.get(key)??[]
   list.push({key,title,published:publishedAt(row.pubDate??'',now),traffic,sources:links});groups.set(key,list)
  }
 })
 parser.write(xml).close()
 if(!count||channel!==1||(!self&&!channelLink))invalid()
 const items=[...groups.values()].map(combine)
 if(jsonBytes(items)>524288)invalid()
 return {items,missing}
}

export type Failure='403'|'429'|'network'|'timeout'|'invalid'|'http'
export type Outcome={items:Item[];missing:number}|{error:Failure;retry:string|null;manual?:boolean}
export function retryDate(raw:string|null,now:number):string|null|'manual'{
 if(!raw)return null
 const ms=/^\d+$/.test(raw)?now+Number(raw)*1000:Date.parse(raw)
 if(!Number.isFinite(ms)||ms>253402300799999)return 'manual'
 return ms>now?new Date(ms).toISOString():null
}
export async function fetchSnapshot(geo:Market,links:boolean,request:typeof fetch):Promise<Outcome>{
 const signal=AbortSignal.timeout(12000)
 try{
  const r=await request(source(geo),{signal,redirect:'error',cache:'no-store',credentials:'omit',
   headers:{Accept:'application/rss+xml, application/xml, text/xml','User-Agent':'CCB-India-Internal-Trend-Reader/1.0'}})
  const retry=retryDate(r.headers.get('retry-after'),Date.now())
  if(r.status!==200||!r.body||! /^(?:application\/(?:rss\+)?xml|text\/xml)\b/i.test(r.headers.get('content-type')??'')||
   /charset\s*=\s*["']?(?!utf-?8\b)[a-z0-9-]+/i.test(r.headers.get('content-type')??'')||Number(r.headers.get('content-length'))>maxBytes||retry){
   await r.body?.cancel().catch(()=>{})
   return {error:r.status===403?'403':r.status===429?'429':r.status===200?'invalid':'http',retry:retry==='manual'?'9999-12-31T23:59:59Z':retry,manual:retry==='manual'}
  }
  const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let size=0,xml=''
  try{
   while(true){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>maxBytes)invalid()
    xml+=decoder.decode(value,{stream:true})
   }
   return parseSnapshot(xml+decoder.decode(),geo,Date.now(),links)
  }catch{return {error:signal.aborted?'timeout':'invalid',retry:null}}
  finally{await reader.cancel().catch(()=>{})}
 }catch{return {error:signal.aborted?'timeout':'network',retry:null}}
}

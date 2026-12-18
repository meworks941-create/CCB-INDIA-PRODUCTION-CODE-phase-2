import {SaxesParser} from 'saxes'
import {market,keyOf,classify,type Topic,type Market,type Feed} from './topics.ts'

export const source=(geo:Market)=>'https://trends.google.com/trending/rss?geo='+market(geo)
const maxBytes=512*1024
const fail=():never=>{throw Error('Invalid trend feed')}
function safeLink(raw:string){
 try{
  const url=new URL(raw)
  if(raw.length>1800||url.protocol!=='https:'||url.username||url.password||url.port||
   !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)||/\.(local|internal|localhost|test|invalid|home)$/i.test(url.hostname))return null
  return url.href
 }catch{return null}
}
function clean(value:string,limit:number){
 const s=value.replace(/\s+/gu,' ').trim()
 return s.length<=limit&&!/[<>\u202a-\u202e\u2066-\u2069]/u.test(s)?s:''
}
function traffic(raw:string){
 const label=raw.trim()
 if(!/^(?:\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.\d+)?[KM]?\+?$/i.test(label))return null
 const n=parseFloat(label.replaceAll(',',''))*(/M/i.test(label)?1e6:/K/i.test(label)?1e3:1)
 return Number.isSafeInteger(n)?n:null
}
// One vote per distinct article. Never request publisher URLs or use their query strings.
function context(n:Topic['news'][number]){
 const {hostname,pathname}=new URL(n.url)
 // Generic news sections carry no subject-specific evidence.
 const section=(hostname+' '+pathname).replace(/\b(news|latest|breaking)\b/gi,' ')
 return n.title+' '+section
}
export function parseFeed(xml:string,geo:Market,retrieved:number):Feed{
 if(xml.length>maxBytes||/<!DOCTYPE|<!ENTITY/i.test(xml))fail()
 const parser=new SaxesParser({xmlns:true})
 const stack:{name:string;value:string}[]=[],unique=new Map<string,Topic>()
 let region='',count=0
 let item:Record<string,string>=Object.create(null),news:Topic['news']=[]
 const channel='rss/channel',row=channel+'/item',article=row+'/ht:news_item'
 parser.on('doctype',fail)
 parser.on('opentag',tag=>{
  if(stack.length>=10||++count>5000||tag.prefix==='ht'&&tag.uri!=='https://trends.google.com/trending/rss')fail()
  stack.push({name:tag.name,value:''})
  if(stack.map(t=>t.name).join('/')===row){item=Object.create(null);news=[]}
 })
 const add=(s:string)=>{const top=stack.at(-1);if(top)top.value+=s}
 parser.on('text',add)
 parser.on('cdata',add)
 parser.on('closetag',()=>{
  const path=stack.map(t=>t.name).join('/'),{name,value}=stack.pop()!
  const parent=path.slice(0,-name.length-1)
  if(path===channel+'/link')region=value.trim()
  else if(parent===article||parent===row&&path!==article)item[name]=value
  else if(path===article){
   const url=safeLink(item['ht:news_item_url']??''),title=clean(item['ht:news_item_title']??'',300)
   if(url&&title&&news.length<4&&!news.some(n=>n.url===url||n.title===title))
    news.push({url,title,source:clean(item['ht:news_item_source']??'',80)||new URL(url).hostname})
   for(const key of Object.keys(item))if(key.startsWith('ht:news_item_'))delete item[key]
  }else if(path===row){
   const title=clean(item.title??'',180),key=keyOf(title)
   const stamp=Date.parse(item.pubDate)
   if(!key||unique.size>=60||Number.isFinite(stamp)&&(stamp>retrieved+300000||stamp<retrieved-7*86400000))return
   const published=Number.isFinite(stamp)?stamp:null
   const raw=item['ht:approx_traffic']??'',value=traffic(raw)
   const prev=unique.get(key)
   if(!prev||(published??0)>(prev.published??0))
    unique.set(key,{title,published,traffic:value,approx:value===null?null:raw.trim(),news,category:classify(title,news.map(context))})
  }
 })
 parser.write(xml).close()
 if(region!==source(geo)||!unique.size)fail()
 return {geo,retrieved,items:[...unique.values()]}
}

export class Pause extends Error {delay=0}
export async function retrieve(geo:Market,request:typeof fetch=async()=>{throw Error('Fixtures only')}){
 const response=await request(source(geo),{redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000),
  headers:{Accept:'application/rss+xml, application/xml, text/xml','User-Agent':'CCB-India-Internal-Trend-Reader/1.0'}})
 if(!response.ok||!response.body||! /^(?:application\/(?:rss\+)?xml|text\/xml)\b/i.test(response.headers.get('content-type')??'')||
  Number(response.headers.get('content-length'))>maxBytes){
  await response.body?.cancel()
  const retry=response.headers.get('retry-after')
  const pause=new Pause()
  const wait=retry?(/^\d+$/.test(retry)?Number(retry)*1000:Date.parse(retry)-Date.now()):0
  pause.delay=Math.max(Number.isFinite(wait)?wait:0,[403,429].includes(response.status)?3600000:0)
  throw pause
 }
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
 let bytes=0,xml=''
 try{
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   bytes+=value.byteLength
   if(bytes>maxBytes)fail()
   xml+=decoder.decode(value,{stream:true})
  }
  return parseFeed(xml+decoder.decode(),geo,Date.now())
 }finally{await reader.cancel()}
}

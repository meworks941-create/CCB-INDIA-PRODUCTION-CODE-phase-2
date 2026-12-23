import {median} from '../content-intelligence/statistics.ts'
import {formats,type Evidence} from './evidence.ts'
import {classify,keyOf,phraseTokens,type Market} from './topics.ts'
import type {Publisher} from './rss.ts'

export type Topic={id:string;title:string;published:string|null;traffic:string|null;sources:Publisher[];entered:string;left:string|null}
export type Change={at:string;event:'enter'|'traffic'|'leave';traffic:string|null}
export type Region={geo:Market;state:'fresh'|'stale'|'unavailable';asOf:string|null;items:Topic[]|Change[]}
type Posts=Evidence['posts']
function guidance(e:Evidence,phrase:Posts,category:Posts){
 if(!e.objective)return null
 for(const [basis,posts] of [['phrase',phrase],['category',category],['account',e.posts]] as const){
  const groups=formats.map(format=>{
   const values=posts.filter(p=>p.format===format&&p.value!==null).map(p=>p.value!)
   return {format,count:values.length,median:median(values)??0}
  }).filter(f=>f.count>=5).sort((a,b)=>b.median-a.median)
  if(groups.length<2)continue
  return {groups,basis,objective:e.objective,preferred:groups[0].median>groups[1].median?groups[0].format:null}
 }
 return null
}
function matches(words:string[],phrase:string[]){
 return phrase.length>0&&words.some((word,start)=>word===phrase[0]&&phrase.every((t,j)=>words[start+j]===t))
}
const threshold=(v:string|null)=>v===null?BigInt(-1):BigInt(v.slice(0,-1))
export function rank(items:Topic[],geo:Market,e:Evidence,personal=true){
 // One private index per request. A retained library can have 4,146 titles.
 const byWord=new Map<string,Posts>(),byTag=new Map<string,Posts>(),byCategory=new Map<string,Posts>()
 const add=(index:Map<string,Posts>,key:string,post:Posts[number])=>{
  const group=index.get(key)
  if(group)group.push(post)
  else index.set(key,[post])
 }
 if(personal)for(const post of e.posts){
  for(const word of new Set(post.tokens))add(byWord,word,post)
  for(const tag of post.tags)add(byTag,tag,post)
  add(byCategory,post.category,post)
 }
 const ordered=items.map(t=>{
  const key=keyOf(t.title),category=classify(t.title,geo)
  const tokens=personal?phraseTokens(key,geo):[]
  const phrase=tokens.length?[...byTag.get(key)??[]]:[]
  if(tokens.length)for(const p of byWord.get(tokens[0])??[]){
   if(!p.tags.has(key)&&matches(p.tokens,tokens))phrase.push(p)
  }
  const relevant=personal&&category!=='other'
  const profile=Number(relevant&&(category===e.profile||!!e.categories?.includes(category)))
  const related=relevant?byCategory.get(category)??[]:[]
  const basis=phrase.length?'phrase':profile?'profile':related.length?'category':'regional'
  const entry={...t,category,basis,count:phrase.length||(!profile?related.length:0),
   format:personal&&!t.left?guidance(e,phrase,related):null}
  return {key,entry,exact:phrase.length,profile,classified:related.length,traffic:threshold(t.traffic),
   published:t.published?Date.parse(t.published):-Infinity}
 })
 ordered.sort((a,b)=>b.exact-a.exact||b.profile-a.profile||b.classified-a.classified||
  (a.traffic!==b.traffic?(a.traffic>b.traffic?-1:1):0)||b.published-a.published||
  Buffer.compare(Buffer.from(a.key),Buffer.from(b.key))||a.entry.id.localeCompare(b.entry.id))
 return ordered.map(x=>x.entry)
}
export type Picked=ReturnType<typeof rank>[number]

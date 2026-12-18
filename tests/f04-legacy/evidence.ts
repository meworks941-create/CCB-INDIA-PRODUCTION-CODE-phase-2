import {prepare,type WorkspaceData} from '../../lib/instagram/prepare.ts'
import {distribution} from '../../lib/instagram/overview.ts'
import {analyzeContent,prepareContent} from '../../lib/content-intelligence/engine.ts'
import {analyzePublishing,preparePublishing} from '../../lib/publishing-intelligence/engine.ts'
import {classify,markets,type Market} from './topics.ts'
import type {Evidence} from './rank.ts'

type Rights={content:boolean;audience:boolean;engagement:boolean;posting:boolean}
export function personalEvidence(data:WorkspaceData,profile:string,rights:Rights,geo:Market,today:string):Evidence{
 const evidence:Evidence={profile,marketShare:null,window:null,posts:[]}
 if(data.state!=='connected')return evidence
 const input=prepare(data)
 if(rights.audience){
  const row=distribution(input,'followers','country')?.shares.find(s=>s.kind==='known'&&(s.id.toUpperCase()===geo||s.label===markets[geo]||s.label===geo))
  evidence.marketShare=row?.reportedShare??null
 }
 if(!rights.content)return evidence
 const analysis=analyzeContent(prepareContent(input.content,today),{period:60,basis:'lifetime'})
 // Use a single validated observation per retained post, including older posts.
 for(const p of analysis?.pool??[]){
  if(!p.observed||p.published===null)continue
  const labels=[p.category,...p.tags].join(' '),text=[labels,p.title,...p.hashtags].join(' ')
  const category=classify(labels)
  evidence.posts.push({text,category:category==='other'?classify(text):category,
   views:p.views,format:p.format,engagement:rights.engagement?p.values.engagement:null})
 }
 if(rights.posting){
  const source=preparePublishing(input.publishing,today)
  const result=source&&analyzePublishing(source,{period:60,basis:'lifetime',objective:input.publishing.preferences?.objective??'views'})
  const slot=result?.recommendation.primary
  if(slot&&result)evidence.window=String(Math.floor(slot.startMinutes/60)%24).padStart(2,'0')+':'+String(slot.startMinutes%60).padStart(2,'0')+' · '+result.zone
 }
 return evidence
}

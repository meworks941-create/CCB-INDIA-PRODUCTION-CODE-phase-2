import type {PoolClient} from 'pg'
import {permits,type Access} from './access.ts'
import type {WorkspaceData} from './prepare.ts'
import {sharingPreview} from './sharing-preview.ts'
import {primarySharing,engagementKeys,preferenceVersion,type AnalyticsPreferences} from '../portfolio-sharing-controls.ts'
import type {Insights} from '../foundation/internal-insights.ts'
import type {PortfolioMetricId} from '../portfolio-disclosure.ts'

// These are private display filters. They cannot be used to authorize any recipient.
export async function ownerDirectory(db:PoolClient,owner:string,access:Access,surface:'card'|'profile',draft:unknown){
 if(access.kind!=='creator'||access.source?.owner!==owner||!access.source.internal||access.source.policy!=='e07.1-internal'||
    !permits(access,'Sharing')||!permits(access,'Overview')||!permits(access,'View as Brand'))return
 const state=(await db.query('select ccb_private.f69_preferences($1) as settings',[owner])).rows[0]?.settings
 if(state?.notice!==preferenceVersion||typeof state.proposed?.performance!=='boolean'||typeof state.proposed?.audience!=='boolean')return
 const proposed=draft as AnalyticsPreferences&{revision:string;draftRevision:string}|undefined
 const choice=proposed&&proposed.revision===state.revision&&proposed.draftRevision===state.draftRevision&&
  typeof proposed.performance==='boolean'&&typeof proposed.audience==='boolean'?proposed:state.proposed
 const keys=new Set<PortfolioMetricId>()
 if(choice.performance&&permits(access,'Engagement Analytics')){
  for(const k of [...primarySharing[0].ids,...engagementKeys])keys.add(k)
  if(state.formatsAllowed&&permits(access,'Content Analytics'))keys.add('formatViews')
 }
 if(choice.audience&&permits(access,'Audience Intelligence'))for(const k of primarySharing[1].ids)keys.add(k)
 if(!keys.size)return
 const data=(await db.query<{data:WorkspaceData}>('select ccb_private.p10_read($1) data',[owner])).rows[0]?.data
 if(data?.state!=='connected')return
 const today=new Date(Date.now()+19800000).toISOString().slice(0,10)
 const report=sharingPreview(data,keys,today)
 const card=surface==='card'
 const performance=report.performance.flatMap(period=>{
  if(card&&period.period!==30)return []
  const totals=period.metrics.some(m=>m.key==='interactions')
  const metrics=period.metrics.filter(m=>!(totals&&['likes','comments','shares','saves'].includes(m.key))&&(!card||m.value!=null))
   .map(m=>({...m,points:card?[]:m.points}))
  return metrics.length?[{...period,metrics}]:[]
 })
 const audience=report.audience.map(group=>({...group,rows:card?[...group.rows].sort((a,b)=>b.share-a.share).slice(0,1):group.rows}))
 const formats=report.content?.formats.filter(f=>!card||f.label==='Reels')
 const result:Insights={performance,audience}
 if(formats?.length)result.content={formats,posts:[]}
 return performance.length||audience.length||result.content?result:undefined
}

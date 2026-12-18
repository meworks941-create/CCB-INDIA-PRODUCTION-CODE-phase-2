// Read-only. Only aggregate evidence and anonymous account totals leave memory.
import {writeFileSync,mkdirSync} from 'node:fs'
import {internal} from './p09-internal.mjs'
import {UnifiedInstagram} from '../lib/instagram/unified.ts'
import {metaTransport} from '../lib/instagram/transport.ts'
import {collect} from '../lib/instagram/collect.ts'
import {version,identifier} from '../lib/instagram/provider.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import {dashboardInsights} from '../lib/instagram/recommendations.ts'
import {buildDays} from '../lib/instagram/overview.ts'
const out='.tmp/ig-restoration/f03/coverage',env=process.env
mkdirSync(out,{recursive:true})
const day=86400000,date=t=>new Date(t+19800000).toISOString().slice(0,10)
const now=Date.now(),today=date(now),retention=Number(env.INSTAGRAM_RETENTION_DAYS||60)
const counts=keys=>Object.fromEntries(Object.entries(Object.groupBy(keys,k=>k)).map(([k,v])=>[k,v.length]).sort())
const details=rows=>counts(rows.map(x=>[x.group,x.key,x.dimension].filter(Boolean).join('.')))
const span=x=>(Date.parse(x.ending||x.end)-Date.parse(x.start))/day
function summarize(balances,facts,media,audience,activity){
 const measured=balances.filter(x=>x.value!=null)
 const periods={}
 for(const x of measured.filter(x=>span(x)===30)){
  const end=date(Date.parse(x.ending||x.end))
  ;(periods[end]??={})[x.key]=x.value
 }
 return {periods,balances:counts(measured.map(x=>x.key+(x.start?'@'+span(x):''))),
  details:details(facts),rows:facts.length,posts:media.length,shared:new Set(facts.filter(x=>x.group==='shared').map(x=>x.ref)).size,
  lifetime:counts(media.flatMap(x=>Object.entries(x.metrics??x.values??{}).filter(([,v])=>v!=null).map(([k])=>k))),
  audience:audience.map(x=>[x.population,x.dimension,x.availability,x.categories?.length]),activity:activity.length}
}
async function read(slot,id){
 const db=await internal()
 try{
  await db.query('begin read only')
  const {rows:[row]}=await db.query("select id, creator_participant_id as owner from ccb_private.instagram_accounts where creator_participant_id=ccb_private.p09_slot($1) and external_account_id=$2 and state='connected'",['ccb-demo-creator'+slot,id])
  const {inventory,manifest}=await import('./f01-session.mjs')
  const index=inventory.findIndex(x=>x.id===row.owner)
  if(index<0)throw Error()
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[index].id])
  const d=(await db.query('select ccb_private.p10_read($1) as data',[row.owner])).rows[0].data
  if(d.state!=='connected'||d.route!=='unified-login')throw Error()
  const raw=(await db.query(`select count(*)::int as n, count(*) filter(where v.end_at<=now()-interval '60 days')::int expired, min(b.collected_at) first,max(b.collected_at) last from ccb_private.instagram_detail_values v join ccb_private.metric_response_batches b on b.id=v.batch_id where b.account_id=$1`,[row.id])).rows[0]
  const runs=(await db.query('select status,error_class,finished_at from ccb_private.instagram_sync_runs where account_id=$1 order by finished_at desc nulls first limit 3',[row.id])).rows
  const batches=(await db.query(`select endpoint_family,quality_state,count(*)::int n from ccb_private.metric_response_batches where account_id=$1 and sync_run_id=(select id from ccb_private.instagram_sync_runs where account_id=$1 and status in ('partial','complete') order by finished_at desc limit 1) group by 1,2`,[row.id])).rows
  const data=prepare(d), dates=[...new Set([today,date(Date.parse(d.lastSuccess))])]
  const dashboard=Object.fromEntries(dates.map(t=>{
   const result=dashboardInsights(data,t)
   return [t,{...result,insights:result.insights.length,coverage:['views','reach','total_interactions','profile_views','intensity'].map(m=>buildDays(d.balances,m,30,result.asOf??t).coverage)}]
  }))
  const lifecycle={started:d.import?.started,finished:d.import?.finished,purpose:d.import?.purpose,computed:d.import?.computed,
    attempts:d.import?.retry,requests:d.import?.calls,elapsedMs:Date.parse(d.import?.finished)-Date.parse(d.import?.started)}
  const activity=d.facts.filter(f=>f.key==='online_followers').map(f=>f.end).sort()
  const history=d.facts.filter(f=>f.key==='active_follower_count').map(f=>f.end).sort()
  const zeroReach=buildDays(d.balances,'reach',30,dashboard[today].asOf??today).points.filter(x=>x.value===0).length
  const evidence={today,raw,runs,batches,lifecycle,zeroReach,activityRange:[activity[0],activity.at(-1)],balanceRange:[history[0],history.at(-1)],job:[d.sync,d.import?.state,d.import?.limited,d.import?.error,d.import?.totals],dashboard,...summarize(d.balances,d.facts,d.media,d.audience,d.activity)}
  writeFileSync(out+'/'+slot+(process.argv.includes('--before')?'-before':process.argv.includes('--after')?'-after':process.argv.includes('--restart')?'-restart':'-stored')+'.json',JSON.stringify(evidence,null,2))
  console.log(slot,today,raw,lifecycle,evidence.job,evidence.rows,JSON.stringify(evidence.periods),Object.values(dashboard).map(x=>[Object.values(x.metrics).map(m=>m.value),x.coverage]))
  return {dates,stored:new Set(d.media.map(x=>x.external))}
 }finally{await db.query('rollback').catch(()=>{});await db.end()}
}
async function live(slot,id,token,{dates,stored}){
 if(!token||retention!==60||env.INSTAGRAM_API_VERSION&&env.INSTAGRAM_API_VERSION!==version)throw Error()
 const errors=[],failures=[],facts=[],balances=[],media=[],audience=[],activity=[]
 const api=new UnifiedInstagram(async(url,init)=>{
  const res=await metaTransport(url,init)
  if(!res.ok){
   const e=(await res.clone().json().catch(()=>null))?.error
   errors.push([new URL(url).searchParams.get('metric')||'other',res.status,e?.code,e?.error_subcode])
  }
  return res
 },id,env.INSTAGRAM_APP_ID,env.INSTAGRAM_APP_SECRET)
 const anchor=Math.floor(now/1000),start=Date.now()
 let cursor={phase:'profile',anchor,historyDays:retention},pages=0
 const previous={}
 do{
  if(++pages>150)throw Error()
  const p=await collect(api,token,id,cursor,retention,retention)
  if(cursor.phase==='profile')for(const t of dates.slice(1)){
   const end=Date.parse(t+'T00:00:00+05:30')/1000
   const r=await api.graph(token,id+'/insights',{period:'day',metric_type:'total_value',metric:'views,reach,total_interactions,profile_views',since:String(end-30*86400),until:String(end)})
   previous[t]=Object.fromEntries(r.data.map(m=>[m.name,m.total_value?.value]))
  }
  facts.push(...p.facts);balances.push(...p.account);media.push(...p.media);audience.push(...p.audience);activity.push(...p.activity)
  failures.push(...p.failures.map(x=>(/^\d+$/.test(x.key)?'media':x.key)+':'+x.status))
  cursor=p.next
 }while(cursor)
 const evidence={today,version,previous,pages,calls:api.calls,ms:Date.now()-start,errors,failures:counts(failures),matched:media.filter(m=>stored.has(m.id)).length,...summarize(balances,facts,media,audience,activity)}
 writeFileSync(out+'/'+slot+'-live.json',JSON.stringify(evidence,null,2))
 console.log(slot,api.calls,evidence.ms,previous,evidence.periods,evidence.failures,errors.length)
}
for(const slot of ['02','01']){
 try{
  const key='INSTAGRAM_TEST_'+slot+'_',id=identifier(env[key+'ACCOUNT_ID']?.trim())
  const result=await read(slot,id)
  if(process.argv.includes('--live'))await live(slot,id,env[key+'ACCESS_TOKEN']?.trim(),result)
 }catch(e){console.error(slot,e.name,e.code,e.kind,e.providerCode,e.providerSubcode,e.stack?.match(/(?:f03-measurements.mjs|provider.ts|unified.ts):\d+/g));process.exitCode=1}
}
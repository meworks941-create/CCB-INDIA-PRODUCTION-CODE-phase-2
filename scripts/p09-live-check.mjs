import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {internal} from './p09-internal.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const db=await internal()
const owner=inventory[0].id
const status=async()=> (await db.query(`select j.state,j.safe_payload totals,r.request_count calls,r.status,r.error_class error,
 round(extract(epoch from (r.finished_at-j.created_at)),2) seconds,
 exists(select 1 from ccb_private.analytics_compute_status ac where ac.job_id=j.id and ac.state='complete') computed
 from ccb_private.instagram_accounts a join ccb_private.instagram_connections c on c.instagram_account_id=a.id
 join ccb_private.background_jobs j on j.job_type='p09-sync' and j.work_ref=c.id and j.work_version=c.generation
 left join ccb_private.instagram_sync_runs r on r.job_id=j.id where a.creator_participant_id=$1 order by j.created_at desc limit 1`,[owner])).rows[0]
let stage='start'
try{
 assert.ok((await db.query("select ccb_private.p09_slot('ccb-demo-creator01')=$1 match",[owner])).rows[0].match)
 await session(manifest.accounts[0],async({go,check,click,has,js,width,noOverflow,send})=>{
  stage='auth'
  await check('!!document.querySelector(".app-shell")')
  await go(workspaceHref(owner,'Overview'))
  stage='connection'
  await check(has('Connect Instagram')+'||'+has('Connected ·'))
  const start=Date.now()
  if(!await js(has('Connected ·'))&&process.argv.includes('--connect')){
   await click('.studio-sync button','Connect Instagram')
   await check(has('Connected ·')+'||!!document.querySelector(".studio-sync [role=status]")')
  }
  const seen=new Set()
  const expand=()=>js('document.querySelector(".ig-compact details")?.setAttribute("open","");true')
  await expand()
  const stages=new Set()
  const observed=async()=>{
   const value=await js('document.querySelector(".ig-measure progress")?.getAttribute("value")??"indeterminate"')
   if(!stages.has(value)){stages.add(value);console.log("UI stages",value)}
   if(await js(has('remaining')))console.log('UI estimate rendered')
  }
  for(let i=0;i<160;i++){
   const row=await status()
   await observed()
   if(!row){console.log('No job created');break}
   const n=row.totals?.batches??0
   if(!seen.has(n)){seen.add(n);console.log('progress',row)}
   if(['succeeded','terminal-failure','cancelled','retry-scheduled'].includes(row.state))break
   if(i===3)await send('Page.reload',{ignoreCache:true})
   await delay(2500)
  }
  stage='analytics'
  const result=await status()
  console.log('DB final',result)
  assert.ok(result?.computed&&result.state==='succeeded')
  await check('!!document.querySelector(".ig-measure[data-status=succeeded]")')
  await expand()
  await check(has('100% of stages'))
  await db.query('begin read only')
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[0].id])
  const ownerView=await db.query("select ccb_private.p10_read($1) data",[owner])
  await db.query('rollback')
  const d=ownerView.rows[0].data
  const {prepare}=await import('../lib/instagram/prepare.ts')
  const {dashboardInsights}=await import('../lib/instagram/recommendations.ts')
  const day=new Date(Date.now()+19800000).toISOString().slice(0,10)
  const metrics=dashboardInsights(prepare(d),day).metrics
  assert.ok(Object.values(metrics).every(m=>m.value!=null))
  for(const name of ['Followers','Views','Reach','Interactions']){
   const n=metrics[name].value
   const rendered=await js('document.body.innerText.replaceAll(",","").includes('+JSON.stringify(String(n))+')')
   assert.ok(rendered,name+' did not match')
  }
  console.log('Browser verified',Date.now()-start,'ms')
  for(const scheme of ['dark','light']){
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:scheme}]})
   await check('document.documentElement.classList.contains("dark")==='+String(scheme==='dark'))
   for(const size of [1440,768,375,320]){stage='layout '+size;await width(size);await noOverflow()}
  }
  await width(1440)
  for(const page of ['Growth Analytics','Engagement Analytics','Audience Intelligence','Content Analytics','Posting Intelligence','Audience Quality','Growth Forecast','Areas to Improve','Potential Market Finder','Goal planner','Reports','Settings']){
   stage=page
   await go(workspaceHref(owner,page))
   await check('!!document.querySelector(".ig-measure[data-status=succeeded]")')
   await check('!'+has('Application error')+' && !'+has('Switch scenario'))
   await noOverflow()
   console.log('Connected view',page)
  }
 },'creator','P09-instagram-sync')
 stage='isolation'
 await session(manifest.accounts[2],async({check,go,has})=>{
  await check('!!document.querySelector(".app-shell")')
  await go(workspaceHref(inventory[2].id,'Overview'))
  await check(has('configuration required')+' && !'+has('Connected ·'))
  await go(workspaceHref(owner,'Overview'))
  await check('document.readyState==="complete" && !document.querySelector(".ig-measure")')
  console.log('Unconfigured creator and isolation verified')
 },'creator','P09-instagram-sync')
}catch(e){console.error('Stopped',stage,e.name,e.code??'',e.stack?.match(/p09-live-check.mjs:\d+/)?.[0]);process.exitCode=1}
finally{await db.end()}

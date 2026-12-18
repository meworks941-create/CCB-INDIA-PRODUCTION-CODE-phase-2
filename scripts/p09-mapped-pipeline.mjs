// Rollback-only hosted test. All network responses at the Instagram boundary are controlled.
import {randomBytes,randomUUID} from 'node:crypto'
import {registerHooks} from 'node:module'
import {writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import pg from 'pg'
import {internal} from './p09-internal.mjs'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {readToken,destroyToken,storeToken,runtime} from '../lib/instagram/vault.ts'
import {processPage} from '../lib/instagram/worker.ts'
import {Instagram,scopes} from '../lib/instagram/provider.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import {dashboardInsights} from '../lib/instagram/recommendations.ts'
const hook=registerHooks({resolve(id,ctx,next){return next(id,id==='server-only'?{...ctx,conditions:[...ctx.conditions,'react-server']}:ctx)}})
const {acquireInternal}=await import('../lib/instagram/internal.server.ts')
hook.deregister()
const config=postgresOptions('workspace')
const client=new pg.Client({...config,user:config.user.replace(/^ccb_p01_reader/,'ccb_p09_worker'),password:(await runtime()).password})
const db=await internal()
const empty=async()=>assert.equal((await db.query('select 1 from ccb_private.instagram_accounts limit 1')).rowCount,0)
const query=async(sql,args)=>(await client.query(sql,args)).rows[0]?.result
const clock=()=>performance.now()
const timings=[],observations=[]
const token=randomBytes(32).toString('hex'),id='99999999888'
const env={CCB_NEW_PROJECT_REF:process.env.CCB_NEW_PROJECT_REF,INSTAGRAM_TEST_04_ACCOUNT_ID:id,INSTAGRAM_TEST_04_ACCESS_TOKEN:token}
const send=async (url,request)=>{
 assert.ok(request.headers.Authorization==='Bearer '+token)
 const {pathname,searchParams:q}=new URL(url)
 if(pathname.endsWith('/me'))return Response.json({user_id:id,account_type:'BUSINESS',username:'controlled_p09',followers_count:1250,media_count:1})
 if(pathname.endsWith('/debug_access_token'))return Response.json({data:{user_id:id,app_id:'9999999',scopes,is_valid:true,expires_at:Math.floor(Date.now()/1000)+30*86400}})
 if(pathname.endsWith('/media'))return Response.json({data:[{id:'920000001',media_type:'IMAGE',media_product_type:'FEED',timestamp:new Date(Date.now()-2*86400000),caption:'controlled',media_url:'forbidden',permalink:'https://www.instagram.com/p/fixture/'}]})
 if(pathname.includes('/920000001/'))return Response.json({data:[['views',250],['reach',100],['saved',0],['comments',1],['likes',7],['shares',2],['total_interactions',10]].map(([name,value])=>({name,period:'lifetime',values:[{value}]}))})
 const name=q.get('metric')
 if(q.get('breakdown'))return Response.json({data:[{name,total_value:{breakdowns:[{dimension_keys:[q.get('breakdown')],results:[{dimension_values:['IN'],value:30}]}]}}]})
 if(name==='online_followers')return Response.json({data:[{name,values:[{value:{'0':0,'11':15}}]}]})
 if(q.get('metric_type')==='total_value')return Response.json({data:name.split(',').map(k=>({name:k,period:'day',total_value:{value:({views:600,reach:200,total_interactions:20,profile_views:8})[k]}}))})
 return Response.json({data:[{name:'reach',period:'day',values:[{end_time:new Date((Number(q.get('until'))-3600)*1000),value:52}]}]})
}
let ref
try{
 await empty()
 await client.connect()
 await client.query('begin')
 const creator=await query("select ccb_private.p09_slot('ccb-demo-creator04') result")
 const peer=await query("select ccb_private.p09_slot('ccb-demo-creator03') result")
 assert.ok(creator&&peer)
 assert.equal(await acquireInternal(peer,env,query,new Instagram(send)),null)
 const identity=await acquireInternal(creator,env,query,new Instagram(send))
 assert.ok(identity?.id===id)
 ref=await storeToken(identity.token)
 const {job}=await query("select ccb_private.p09_bind($1,$2,$3,$4,$5,$6,$7,null) result",[creator,identity.app,id,identity.kind,identity.handle,ref,new Date(identity.expiresAt)])
 const execute=async key=>processPage({scope:{account:id,job:key},query:async(sql,args)=>{
  const start=clock()
  const response=await query(sql,args)
  if(sql.includes('p09_commit(')){
   timings.push(clock()-start)
   observations.push(args[3])
  }
  return response
 },vault:{readToken,destroyToken,storeToken},env,api:new Instagram(send)})
 assert.equal(await execute(randomUUID()),null)
 for(let i=0;i<64;i++){
  const result=await execute(job)
  assert.ok(result&&!result.error)
  if(result.partial)assert.equal(observations.at(-1).failures[0].key,'period_60')
  if(!result.more)break
 }
 assert.equal(observations.length,25)
 assert.equal(observations.at(-1).family,'activity')
 assert.equal(observations.at(-1).next,null)
 assert.equal(await execute(job),null)
 assert.ok(!JSON.stringify(observations).includes('forbidden')&&!JSON.stringify(observations).includes(token))
 await client.query('rollback')
 await empty()
 // Run the same pages through the commit and owner read functions together in
 // an isolated transaction, so no synthetic record is visible to a browser.
 await db.query('begin')
 const acl=async()=>(await db.query("select oid,proowner,proacl,prosecdef,proconfig from pg_proc where pronamespace='ccb_private'::regnamespace and proname ~ '^p(09|10|11)_' order by oid")).rows
 const before=await acl()
 await db.query("set local lock_timeout='3s'")
 await db.query("select pg_advisory_xact_lock(hashtext('ccb-p09-install'))")
 if(process.argv.includes('--rehearse')||process.argv.includes('--install-unified'))await db.query(await readFile('database/increments/20261217006000_p09_instagram_progress.sql','utf8'))
 assert.deepEqual(await acl(),before)
 await db.query('savepoint fixture')
 const sql=async(q,...args)=>(await db.query(q,args)).rows[0]?.result
 const scoped=await sql("select ccb_private.p09_bind($1,$2,$3,$4,$5,$6,$7,null) result",creator,identity.app,id,'PROFESSIONAL',identity.handle,ref,new Date(identity.expiresAt))
 for(const page of observations){
  const item=await sql('select ccb_private.p09_claim() result')
  assert.equal(item.job,scoped.job)
  await sql('select ccb_private.p09_commit($1,$2,$3,$4) result',item.job,item.lease,item.run,page)
 }
 const owner=await sql('select ccb_private.p10_read($1) result',creator)
 assert.equal(owner.sync,'partial')
 assert.equal(owner.import.totals.batches,25)
 assert.equal(owner.import.totals.media,1)
 assert.ok(owner.import.totals.saved>30)
 assert.equal(owner.import.computed,true)
 assert.equal(owner.import.state,'succeeded')
 assert.equal(owner.media[0].metrics.saved,0)
 assert.equal(owner.media.length,1)
 assert.equal(owner.audience.length,12)
 assert.equal(owner.activity.length,2)
 assert.equal(owner.progress.calls,31)
 const analytics=[]
 const day=new Date(Date.now()+19800000).toISOString().slice(0,10)
 for(let i=0;i<13;i++){
  const start=clock()
  const view=dashboardInsights(prepare(owner),day)
  if(i)analytics.push(clock()-start)
  assert.equal(view.metrics.Followers.value,1250)
  assert.equal(view.metrics.Views.value,600)
  assert.equal(view.metrics['Engagement rate'].value,10)
 }
 await db.query('rollback to fixture')
 await empty()
 await db.query(process.argv.includes('--install-unified')?'commit':'rollback')
 const report=values=>{values.sort((a,b)=>a-b);const q=f=>Number(values[Math.ceil(f*values.length)-1].toFixed(3));return {n:values.length,median:q(.5),p95:q(.95)}}
 const output={provider:'controlled',pages:observations.length,calls:owner.progress.calls,observations:owner.balances.length,media:owner.media.length,audience:owner.audience.length,commitMs:report(timings),prepareAndDashboardMs:report(analytics),rolledBack:true}
 await writeFile('.tmp/ig-recovery/mapped-pipeline.json',JSON.stringify(output,null,2)+'\n')
 console.log(output)
}catch(e){console.error('Controlled run stopped',e.code??e.name,e.constraint??'',e.where?.match(/function [\w.]+\([^)]*\) line \d+/g),e.position,e.internalPosition,e.stack?.match(/p09-mapped-pipeline.mjs:\d+/)?.[0],observations.length);process.exitCode=1}
finally{
 await db.query('rollback').catch(()=>{})
 await client.query('rollback').catch(()=>{})
 await client.end()
 await db.end()
 if(ref)await destroyToken(ref)
}


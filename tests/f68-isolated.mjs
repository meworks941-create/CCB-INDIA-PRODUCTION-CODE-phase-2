// Called only from the local PostgreSQL replay after the synthetic seed and 06.
// No .env loading, hosted clients or real users. Use the fixture's loopback-only cluster.
import pg from 'pg'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

export async function isolatedDirectory(config,pause){
 assert.equal(config.host,'127.0.0.1')
 assert.equal(config.port,53768)
 assert.equal(config.database,'postgres')
 const pool=new pg.Pool(config)
 const require=createRequire(import.meta.url)
 const participant=i=>'10000000-0000-4000-a000-'+String(i).padStart(12,'0')
 const subject=i=>participant(i).replace(/^1/,'2')
 const origin='http://localhost:3000'
 let actor=3
 Object.assign(process.env,{CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb',CCB_ENVIRONMENT:'internal_test',
  NEXT_PUBLIC_SUPABASE_URL:'https://xwywyiinrwjelzcwwgyb.supabase.co',CCB_F05_INTERNAL_DIRECTORY_68:'1',
  CCB_F05_BUILD_BRANCH:'internal-preview',NODE_ENV:'development'})
 const overrides={'server-only':{},'next/headers':{headers:async()=>new Headers({host:'localhost:3000',origin})},
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>({subject:subject(actor)})},
  '@/lib/foundation/profile.server':{identityTransaction:async(sub,fn)=>{
   const client=await pool.connect()
   try{
    await client.query('begin')
    await client.query('set local role ccb_p02_profile')
    await client.query("select set_config('request.jwt.claim.sub',$1,true)",[sub])
    const result=await fn(client)
    await client.query('commit')
    return result
   }catch(e){await client.query('rollback');throw e}
   finally{client.release()}
  }}}
 function load(file){
  const js=ts.transpileModule(readFileSync(file+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const exports={}
  new Function('require','exports',js)(key=>{
   if(key in overrides)return overrides[key]
   if(key.startsWith('./'))return require('../lib/foundation/'+key.slice(2))
   if(key.startsWith('@/lib/')&&/foundation|instagram\/access|portfolio-disclosure|portfolio-sharing-controls|release-scope/.test(key))return require('../'+key.slice(2)+'.ts')
   return {}
  },exports)
  return exports
 }
 overrides['@/lib/foundation/reader']={...require('../lib/foundation/reader.ts'),workspacePool:()=>pool}
 overrides['@/lib/foundation/internal-directory.server']=load('lib/foundation/internal-directory.server')
 const api=load('tests/fixtures/f68-recipient-v1')
 const actions=load('app/commercial/actions')
 overrides['@/app/commercial/actions']=actions
 const route=load('app/social/creators/route')
 async function view(i,target,options={}){
  actor=i
  const request=new Request(origin+'/social/creators',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({workspace:participant(i),target:target?participant(target):undefined,query:'',category:'',location:'',connected:false,order:'name',offset:0,...options})})
  const response=await route.POST(request)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  const json=await response.json()
  assert.doesNotMatch(JSON.stringify(json),/secret|binding|revision_vector|selection_id|provider|audienceAges|internal-directory-v1|denominator|preferences|batch_id|hidden/i)
  return json
 }
 const records={}
 try{
  const initial=await api.internalSharing(participant(3))
  assert.ok(initial?.enabled&&initial.ready,'Expected the synthetic owner binding and read switch')
  assert.ok(initial.keys.includes('engagementPerReach')&&!initial.keys.includes('likes'))
  for(const [audience,viewer] of [['brand',1],['agent',2]]){
   const input={workspace:participant(3),audience,handle:false,decision:'approve',selection:'all'}
   assert.equal((await view(viewer,3)).row.insights,undefined)
   for(const selection of ['performance','audience','all']){
    actor=3
    const request={...input,selection}
    const proof=await api.reviewInternal(request)
    assert.ok(proof)
    assert.equal(await api.confirmInternal({...request,handle:true},proof),'stale')
    if(selection==='all'){
     const results=await Promise.all([api.confirmInternal(request,proof),api.confirmInternal(request,proof)])
     assert.deepEqual(results.sort(),['saved','stale'])
    }else assert.equal(await api.confirmInternal(request,proof),'saved')
    assert.equal(await api.confirmInternal(request,proof),'stale')
    const start=performance.now()
    const page=await view(viewer)
    const profile=(await view(viewer,3)).row
    const card=page.rows.find(r=>r.participant_id===participant(3))
    for(const row of [card,profile]){
     assert.equal(row.can_message,false)
     assert.equal(!!row.insights.performance.length,selection!=='audience')
     assert.equal(!!row.insights.audience.length,selection!=='performance')
     if(selection!=='audience'){
      const metric=row.insights.performance[0].metrics.find(m=>m.key==='engagementPerReach')
      assert.equal(metric.value,125)
      assert.equal(metric.points.length,row===card?0:30)
      assert.equal(row.insights.content.formats[0].value,200)
     }
    }
    console.log(audience,selection,'card and profile ms',Math.round(performance.now()-start))
    records[audience+'-'+selection]={card,profile}
    assert.deepEqual((await view(viewer,3)).row,profile)
   }
   // Saved cards may link to a discoverable Creator, but the list itself is outside 68.
   const saved=await actions.changeShortlist(participant(viewer),{
    action:'add',list:null,revision:'0',members:[participant(3)],operation:crypto.randomUUID()
   })
   assert.ok(saved.ok,'Save the synthetic Creator')
   const list=await actions.shortlistPage(participant(viewer),null,null)
   assert.ok(list.ok)
   const member=list.value.members.find(m=>m.id===participant(3))
   assert.ok(member?.discoverable)
   assert.doesNotMatch(JSON.stringify(member),/insights|followers|performance|username|audience|engagement/i)
   assert.ok((await view(viewer,3)).row.insights)
   const filtered=await view(viewer,null,{query:'Unit 03'})
   assert.ok(filtered.rows.some(r=>r.participant_id===participant(3)&&r.insights))
   assert.equal((await view(viewer,null,{connected:true})).rows.some(r=>r.participant_id===participant(3)),false)
   actor=4
   const connected={...input,workspace:participant(4),selection:'performance'}
   assert.equal(await api.confirmInternal(connected,await api.reviewInternal(connected)),'saved')
   const result=(await view(viewer,4)).row
   assert.equal(result.insights.followers.value,540)
   assert.equal(result.can_message,viewer===1)
   records[audience+'-followers']=result
   actor=3
   const withdrawal={...input,decision:'withdraw'}
   const proof=await api.reviewInternal(withdrawal)
   process.env.CCB_F05_INTERNAL_DIRECTORY_68='0'
   assert.equal(await api.confirmInternal(withdrawal,proof),'saved')
   process.env.CCB_F05_INTERNAL_DIRECTORY_68='1'
   assert.equal((await view(viewer,3)).row.insights,undefined)
   assert.equal((await view(viewer)).rows.find(r=>r.participant_id===participant(3)).insights,undefined)
  }
  actor=4
  const base=load('app/social/portfolio-actions')
  const old=await base.ownPortfolio(participant(4))
  const form=new FormData()
  form.set('workspace',participant(4))
  form.set('revision',String(old.revision))
  form.set('command','consent')
  form.set('version','analytics-categories-v1')
  form.set('intent','performance')
  assert.ok((await base.updatePortfolioDraft(form)).ok)
  const after=await api.internalSharing(participant(4))
  assert.ok(!after.brand.current&&!after.agent.current&&!after.keys.includes('interactions'))
  const disabled=await base.ownPortfolio(participant(4))
  form.set('revision',String(disabled.revision))
  form.set('intent','save')
  form.set('performance','on')
  form.set('audience','off')
  assert.ok((await base.updatePortfolioDraft(form)).ok)
  assert.equal((await view(1,4)).row.insights,undefined)
  actor=4
  const input={workspace:participant(4),audience:'brand',decision:'approve',handle:false,selection:'basic'}
  const token=await api.reviewInternal(input)
  assert.equal(await api.confirmInternal(input,token),'saved')
  assert.ok((await view(1,4)).row.insights)
  await pause()
  const paused=(await view(1,4)).row
  assert.ok(paused.name&&paused.can_message&&!paused.insights)
  actor=4
  const withdraw={...input,decision:'withdraw'}
  assert.equal(await api.confirmInternal(withdraw,await api.reviewInternal(withdraw)),'saved')
  return records
 }finally{await pool.end()}
}

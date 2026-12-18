// Internal only. Launch only the two assigned jobs. Compare normalized facts in memory.
import {internal} from './p09-internal.mjs'
import {manifest,inventory} from './f01-session.mjs'
import {withWorker,processPage} from '../lib/instagram/worker.ts'
import {instagramClient} from '../lib/instagram/transport.ts'
import * as vault from '../lib/instagram/vault.ts'
import assert from 'node:assert/strict'
const signature=f=>JSON.stringify([f.group,f.key,f.dimension,f.bucket,f.ref,f.value,f.format,Date.parse(f.start),Date.parse(f.end)])
async function run(i){
 const slot='0'+(i+1),owner=inventory[i].id
 const db=await internal()
 try{
  const id=process.env['INSTAGRAM_TEST_'+slot+'_ACCOUNT_ID']
  const actor=async()=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[manifest.accounts[i].id])
  await actor()
  const read=async()=> (await db.query('select ccb_private.p10_read($1) data',[owner])).rows[0].data
  assert.ok((await read()).facts)
  assert.equal((await db.query("select 1 from ccb_private.instagram_accounts where creator_participant_id=$1 and creator_participant_id=ccb_private.p09_slot($2) and external_account_id=$3 and state='connected'",[owner,'ccb-demo-creator'+slot,id])).rowCount,1)
  const job=(await db.query("select ccb_private.p09_queue($1) as job",[owner])).rows[0].job
  const start=performance.now()
  let network=0,write=0,calls=0,batches=0
  const expected=new Set(),issues=new Set()
  await withWorker(async query=>{
   const measured=async(sql,args)=>{
    const r=await query(sql,args)
    if(sql.includes('p09_commit')){
     const page=args[3]
     for(const f of page.facts??[])expected.add(signature(f))
     for(const f of page.failures??[])issues.add(f.status+':'+(/^[a-z_,.0-9]+$/.test(f.key)&&!/^[0-9]+$/.test(f.key)?f.key:'object'))
    }
    return r
   }
   for(let n=0;n<116;n++){
    const out=await processPage({query:measured,api:instagramClient(),env:{...process.env},scope:{job,account:id},vault})
    if(!out)break
    if(out.error)throw Object.assign(Error(),{status:out.error})
    calls+=out.calls;network+=out.networkMs;write+=out.writeMs;batches++
    if(!out.more)break
    if(batches%10===0)console.log(slot,batches,out.phase,calls)
   }
  })
  const elapsed=performance.now()-start
  const d=await read(),actual=new Set(d.facts.map(signature))
  console.log(slot,d.import.state,{calls,batches,elapsedMs:Math.round(elapsed),networkMs:Math.round(network),writeMs:Math.round(write),
   normalized:expected.size,persisted:actual.size,missing:[...expected].filter(f=>!actual.has(f)).length,issues:[...issues]})
  assert.equal(d.import.state,'succeeded')
  assert.ok(actual.size>0)
  for(const f of expected)assert.ok(actual.has(f))
 }finally{await db.end()}
}
for(const i of [0,1]){
 if(process.argv.includes('--first')&&i||process.argv.includes('--second')&&!i)continue
 try{await run(i)}catch(e){
  console.error('Stopped',i+1,e.code,e.status,e.constraint,e.position,e.where?.match(/function [\w.]+\([^)]*\) line \d+/g))
  process.exitCode=1
 }
}

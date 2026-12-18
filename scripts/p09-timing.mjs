// Hosted read-only cross-section. Only timings, cardinalities and sizes leave memory.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {profile} from '../lib/instagram/disclosure.ts'
import {prepareDirectory,assessCampaign} from '../lib/planning/prepare.ts'
import {rank} from '../lib/brand-matching/scoring.ts'
import {prepareEvaluation,evaluateCreator} from '../lib/creator-evaluation/model.ts'

const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const db=new pg.Client(postgresOptions('workspace'))
const results={runtime:process.version,units:'ms'}
const day=new Date().toISOString().slice(0,10)
const bytes=x=>Buffer.byteLength(JSON.stringify(x))
async function measure(action){
 const times=[]
 let last
 for(let i=0;i<13;i++){
  const start=performance.now()
  last=await action()
  times.push(performance.now()-start)
 }
 const first=times.shift()
 times.sort((a,b)=>a-b)
 return [last,{first,median:times[5],p95:times[11],n:times.length}]
}
try{
 await db.connect()
 await db.query('begin isolation level repeatable read read only')
 await db.query('set local role ccb_workspace_runtime')
 for(const i of [4,7]){
  const {id,kind}=inventory[i]
  const subject=manifest.accounts[i].id
  await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[subject,JSON.stringify({sub:subject,role:'authenticated'})])
  const [people,read]=await measure(async()=>(await db.query('select * from ccb_private.p11_features($1,null)',[id])).rows)
  assert.ok(people.length)
  const campaigns=(await db.query("select * from ccb_private.p05_campaign_page($1,'',null,null)",[id])).rows.map(x=>x.record)
  const brief=campaigns.find(c=>['Open','Active','Draft'].includes(c.status))??campaigns[0]
  assert.ok(brief)
  const [input,planningRead]=await measure(async()=>(await db.query("select ccb_private.p05_plan_inputs($1,$2) value",[id,brief.id])).rows[0].value)
  input.campaign.ownerBrandId=id
  const byId=new Map(people.map(p=>[p.id,p]))
  const [matches,match]=await measure(()=>{
   const pool=new Map(input.people.slice(0,500).map(p=>{
    const projection=profile(byId.get(p.id)??{...p,followers:null,observed:null},day)
    if(p.fee!=null)projection.commercial={packageReference:{owner:id,campaign:brief.id,requirementsRevision:input.campaign.requirementsRevision},quote:{amount:p.fee/100,currency:'INR',unit:'per-campaign',confirmed:false}}
    return [p.id,projection]
   }))
   return rank(assessCampaign(input.campaign,pool,prepareDirectory(pool,null,day),new Set(byId.keys()),day).matches)
  })
  const [assessments,evaluate]=await measure(()=>{
   const directory=new Map(people.map(p=>[p.id,profile(p,day)]))
   const index=prepareEvaluation(id,directory,day)
   return people.map(p=>evaluateCreator(index,p.id,id,day,p.outcomes))
  })
  assert.ok(assessments.every(Boolean))
  results[kind]={profiles:people.length,ranked:matches.length,assessed:assessments.length,directoryBytes:bytes(people),planBytes:bytes(input),read,planningRead,match,evaluate}
 }
 await db.query('rollback')
 await writeFile('docs/ccb-engineering/P09-instagram-sync/commercial-timing.json',JSON.stringify(results,null,2)+'\n')
 console.log(JSON.stringify(results))
}catch(e){console.error('Measurement failed',e.code??e.name,e.stack?.match(/p09-timing.mjs:\d+/)?.[0]);process.exitCode=1}
finally{await db.end()}


// Internal integration only. Fixed campaign and operation identifiers make interrupted runs resumable.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {canonicalCampaign} from '../lib/campaigns/canonical-input.ts'
import {normalizeOfferTerms} from '../lib/collaborations/negotiation.ts'

assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
const ids=inventory.map(item=>item.id)
const db=new pg.Client(postgresOptions('verification'))
const pool=new pg.Pool({...postgresOptions('profile'),max:3})
const checks=[]
const fixed=key=>createHash('sha256').update('CCB internal P05 race v1 / '+key).digest('hex').slice(0,32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5')
let phase='guard'
async function run(index,sql,params){
 const client=await pool.connect()
 try{
  await client.query('begin')
  await client.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[index].id])
  const {rows}=await client.query(sql,params)
  await client.query('commit')
  return rows[0]?.id
 }catch(e){await client.query('rollback');throw e}
 finally{client.release()}
}
async function compete(label,actions,allowed){
 phase=label
 const results=await Promise.allSettled(actions.map(action=>action()))
 const winners=results.filter(r=>r.status==='fulfilled')
 const failures=results.filter(r=>r.status==='rejected')
 for(const r of failures)if(!allowed.includes(r.reason.code))throw r.reason
 assert.ok(winners.length)
 if(!allowed.length)assert.equal(new Set(winners.map(r=>r.value)).size,1)
 checks.push({label,successfulCalls:winners.length,denials:failures.map(r=>r.reason.code)})
 return winners[0].value
}
try{
 await db.connect()
 await db.query('begin read only')
 assert.equal((await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or advertising_enabled or instagram_publishing_enabled)")).rowCount,1)
 const owner=5,campaign=fixed('campaign'),agent=8,second=fixed('slot')
 const create=(who,id,creators)=>()=>{
  const fields=canonicalCampaign({id,title:'Internal P05 concurrency · '+inventory[who].kind+' 02',description:'Internal database integrity verification only.',
   category:'Technology',city:'Delhi',objective:'Awareness',deadline:'2027-01-05',startDate:'2027-01-06',endDate:'2027-01-09',
   timezone:'Asia/Kolkata',creators,totalBudget:{currency:'INR',minorUnits:100000},requiredFormats:['Reel'],
   deliverableRequirements:[{id:'line',format:'reel',quantityPerCreator:1}]},'publish',new Date().toISOString())
  return run(who,"select ccb_private.p05_write_campaign($1,$2,0,$3,'publish',$4) id",[ids[who],id,fixed(id+'/publish'),fields])
 }
 await compete('duplicate publish',[create(owner,campaign,2),create(owner,campaign,2)],[])
 await create(agent,second,1)()
 const invite=(org,id,who)=>()=>run(org,"select ccb_private.p05_invitation($1,$2,$3,1,0,'invite',$4) id",[ids[org],id,ids[who],fixed(id+'/invite/'+who)])
 const accept=(id,who,app)=>()=>run(who,"select ccb_private.p05_invitation($1,$2,$3,1,1,'accept',$4) id",[ids[who],id,app,fixed(id+'/accept/'+who)])
 const actors=[2,3]
 const selected=[]
 for(const who of actors){
  const app=await invite(owner,campaign,who)()
  await accept(campaign,who,app)()
  selected.push(app)
 }
 const terms=normalizeOfferTerms({currency:'INR',pricingBasis:'package',packageAmount:{currency:'INR',minorUnits:60000},
  deliverables:[{format:'reel',quantity:1,requirements:'Internal workload',requiresApproval:true,requiresPublication:false}],
  timezone:'Asia/Kolkata',revisionAllowance:1,contentInstructions:'Internal race verification',expiresAt:'2027-01-04T10:00:00Z'})
 assert.ok(terms.ok)
 const offer=(who,app,revision,previous,key)=>()=>run(who,'select ccb_private.p06_negotiation($1,$2,$3,$4,$5,$6,$7,true,true) id',
  [ids[who],app,revision?'accept':'propose',revision,previous,fixed(app+'/'+key),revision?null:terms.value])
 const finalize=[]
 for(const [n,app] of selected.entries()){
  const proposal=await compete('parallel initial offers '+n,[offer(owner,app,0,null,'first'),offer(owner,app,0,null,'other')],['P0001'])
  await offer(owner,app,2,proposal,'owner')()
  finalize.push(offer(actors[n],app,3,proposal,'creator'))
 }
 const agreement=await compete('competing INR 600 commitments against INR 1000',finalize,['P0001','23514'])
 const verify=async()=>db.query('select a.id,a.application_id,c.committed_compensation_minor,(select count(*) from ccb_private.collaboration_deliverables where collaboration_id=a.collaboration_id) units,(select count(*) from ccb_private.campaign_payment_obligations where accepted_agreement_id=a.id) obligations from ccb_private.accepted_agreements a join ccb_private.campaigns c on c.id=a.campaign_id where c.id=$1',[campaign])
 const {rows}=await verify()
 assert.equal(rows.length,1)
 assert.equal(rows[0].id,agreement)
 assert.equal(rows[0].committed_compensation_minor,'60000')
 const retry=finalize[selected.indexOf(rows[0].application_id)]
 await compete('duplicate exact acceptance',[retry,retry],[])
 const after=await verify()
 assert.equal(after.rowCount,1)
 assert.equal(after.rows[0].units,'1')
 assert.equal(after.rows[0].obligations,'1')
 const slots=[]
 for(const who of actors)slots.push(accept(second,who,await invite(agent,second,who)()))
 const apply=async(who,key)=>{
  const {rows:[profile]}=await db.query('select revision from ccb_private.professional_profiles where participant_id=$1',[ids[who]])
  return run(who,"select ccb_private.p05_opportunity_command($1,$2,'apply',1,$3,10000,$4) id",[ids[who],second,profile.revision,fixed('apply/'+key)])
 }
 const count=async who=>(await db.query('select 1 from ccb_private.campaign_applications where campaign_id=$1 and creator_participant_id=$2',[second,ids[who]])).rowCount
 if(!await count(0))await compete('parallel applications',[()=>apply(0,'one'),()=>apply(0,'two')],['23505'])
 assert.equal(await count(0),1)
 if(!await count(1))await compete('invitation versus application',[invite(agent,second,1),()=>apply(1,'race')],['23505','P0001'])
 assert.equal(await count(1),1)
 await compete('two invitation acceptances for one slot',slots,['P0001'])
 assert.equal((await db.query("select 1 from ccb_private.campaign_applications where campaign_id=$1 and state='Accepted'",[second])).rowCount,1)
 const clients=await Promise.all([pool.connect(),pool.connect(),pool.connect()])
 try{
  for(const client of clients)assert.ok((await client.query("select nullif(current_setting('request.jwt.claim.sub',true),'') is null as cleared")).rows[0].cleared)
 }finally{for(const client of clients)client.release()}
 checks.push('one agreement, one unit, one unpaid obligation, exact contractual balance and three clean pooled sessions')
 await writeFile('docs/ccb-engineering/P05-campaigns-applications/races.json',JSON.stringify(checks,null,2)+'\n')
 console.log(checks)
}catch(error){console.error('Race check stopped',phase,error.code??'assertion',error.constraint??'',error.routine??'');process.exitCode=1}
finally{await db.query('rollback').catch(()=>{});await db.end();await pool.end()}

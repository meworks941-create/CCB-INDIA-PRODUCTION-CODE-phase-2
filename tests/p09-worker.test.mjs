import test from 'node:test'
import assert from 'node:assert/strict'
import {processPage} from '../lib/instagram/worker.ts'
import {Instagram,version} from '../lib/instagram/provider.ts'

function harness({refresh=false,abort,identity='200',status=200}={}){
 const now=Date.now(),day=86400000
 const task={job:'job',lease:1,run:'run',ref:'original',account:'200',version:7,days:60,
  issuedAt:new Date(now-2*day),expiresAt:new Date(now+(refresh?3:15)*day),cursor:{phase:'profile',anchor:Math.floor(now/1000)}}
 const writes=[],removed=[],events=[]
 const run=()=>processPage({
  env:{INSTAGRAM_API_VERSION:version},api:new Instagram(async url=>url.includes('refresh_access_token')
   ?Response.json({access_token:'controlled',expires_in:30*86400})
   :Response.json({user_id:identity,username:'controlled',account_type:'BUSINESS',followers_count:0,media_count:4},{status})),
  vault:{readToken:async()=> 'controlled',storeToken:async()=> 'new',destroyToken:async ref=>{events.push('unlink');removed.push(ref)}},
  query:async(sql,params)=>{
   if(sql.includes('p09_claim'))return structuredClone(task)
   assert.deepEqual(params.slice(0,3),['job',1,'run'])
   const data=params[3]
   events.push(data.rotation?'rotate':data.error?'fail':'page')
   writes.push(data)
   if(abort)throw Object.assign(Error('controlled failure'),{code:abort})
  }
 })
 return {run,writes,removed,events}
}
test('Rotation persists the new credential before releasing the old one and then commits the page',async()=>{
 const h=harness({refresh:true})
 assert.equal((await h.run()).phase,'profile')
 assert.deepEqual(h.events,['rotate','unlink','page'])
 assert.deepEqual(h.removed,['original'])
 assert.equal(h.writes[0].version,7)
 assert.equal(h.writes[1].account[0].value,0)
 assert.equal(h.writes[1].next.phase,'daily')
})
test('A rejected rotation cleans only its unused candidate. An unknown outcome preserves both secrets',async()=>{
 for(const abort of ['40001','P0001','ECONNRESET']){
  const h=harness({refresh:true,abort})
  await assert.rejects(h.run(),{code:abort})
  assert.equal(h.writes.length,1)
  assert.deepEqual(h.removed,abort==='ECONNRESET'?[]:['new'])
 }
})
test('An ambiguous page commit does not submit another outcome for the lease',async()=>{
 const h=harness({abort:'ETIMEDOUT'})
 await assert.rejects(h.run(),{code:'ETIMEDOUT'})
 assert.deepEqual(h.events,['page'])
})
test('Identity mismatches retire credentials only after a confirmed disconnect. Rate limits retain the token',async()=>{
 const mismatch=harness({refresh:true,identity:'201'})
 assert.equal((await mismatch.run()).error,'invalid')
 assert.deepEqual(mismatch.events,['fail','unlink'])
 const outage=harness({status:429})
 assert.equal((await outage.run()).error,'rate-limited')
 assert.deepEqual(outage.events,['fail'])
 const failed=harness({identity:'201',abort:'40001'})
 await assert.rejects(failed.run(),{code:'40001'})
 assert.deepEqual(failed.events,['fail'])
})


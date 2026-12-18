// Isolated worker-to-Postgres exercise. No HTTP or genuine account data.
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {internal} from './p09-internal.mjs'
import {processPage} from '../lib/instagram/worker.ts'
import {Instagram,version} from '../lib/instagram/provider.ts'
import {readToken,destroyToken,storeToken,runtime} from '../lib/instagram/vault.ts'
const config=postgresOptions('workspace')
const client=new pg.Client({...config,user:config.user.replace(/^ccb_p01_reader/,'ccb_p09_worker'),password:(await runtime()).password})
const db=await internal()
const empty=async()=>assert.equal((await db.query('select 1 from ccb_private.instagram_accounts limit 1')).rowCount,0)
const query=async(sql,args)=>(await client.query(sql,args)).rows[0]?.result
let ref
try{
 await empty()
 await client.connect()
 await client.query('begin')
 const creator=await query("select ccb_private.p09_slot('ccb-demo-creator04') result")
 assert.ok(creator)
 ref=await storeToken(randomBytes(32).toString('hex'))
 const id='99999999992'
 await query("select ccb_private.p09_bind($1,'9999999',$2,'BUSINESS','controlled_p09',$3,now()+interval '20 days',null) result",[creator,id,ref])
 const run=response=>processPage({query,vault:{readToken,destroyToken,storeToken},env:{INSTAGRAM_API_VERSION:version},api:new Instagram(async()=>response)})
 assert.equal((await run(Response.json({user_id:id,account_type:'BUSINESS',username:'controlled_p09',followers_count:500,media_count:0}))).phase,'profile')
 const daily=await run(Response.json({data:[]}))
 assert.equal(daily.phase,'daily')
 assert.equal(daily.calls,1)
 assert.equal((await run(Response.json({error:{code:190}},{status:401}))).error,'expired')
 assert.equal(await query('select ccb_private.p09_claim() result'),null)
 await assert.rejects(readToken(ref),{code:'ENOENT'})
 await client.query('rollback')
 await empty()
 console.log('Worker pipeline, fresh instance cursor resume, expired-token retirement, cleanup and rollback passed')
}catch(e){console.error('Worker pipeline stopped',e.code??e.name,e.stack?.match(/p09-page-check.mjs:\d+/)?.[0]);process.exitCode=1}
finally{
 await client.query('rollback').catch(()=>{})
 await client.end()
 await db.end()
 if(ref)await destroyToken(ref)
}


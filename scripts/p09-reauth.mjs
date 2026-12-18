import {randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {internal} from './p09-internal.mjs'

const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
let label='P09-private-'+randomUUID()
const owner=inventory[0].id
const db=await internal()
const lookup=()=>db.query("select id from ccb_private.creator_studio_drafts where owner_id=$1 and title=$2 and caption='Private controlled check' and revision=1",[owner,label])
const run=(index,write=false)=>{
 const result=spawnSync(process.execPath,['scripts/p09-browser.mjs'],{env:{...process.env,CCB_P09_DRAFT_CHECK:label,CCB_TEST_INDEX:String(index),CCB_P09_WRITE:write?'1':'0'},windowsHide:true,timeout:80000,encoding:'utf8'})
 console.log('Draft verification',index,result.status)
 if(result.status!==0)console.error(result.stderr?.split('\n').filter(l=>l.startsWith('Error: Timed out:')).map(l=>l.replace(label,'controlled')))
 assert.equal(result.status,0)
}
try{
 if(process.argv.includes('--recover-draft')){
  const matches=await db.query(`select d.title from ccb_private.creator_studio_drafts d
   where d.owner_id=$1 and d.title ~ '^P09-private-[0-9a-f-]{36}$' and d.caption='Private controlled check'
   and d.revision=1 and d.status='idea' and d.format='reel'
   and exists(select 1 from ccb_private.operation_receipts o where o.target_ref=d.id and o.result_ref=d.id and o.command_type='creator-tools')`,[owner])
  assert.equal(matches.rowCount,1)
  label=matches.rows[0].title
 }else{
 assert.equal((await lookup()).rowCount,0)
 run(0,true)
 assert.equal((await lookup()).rowCount,1)
 run(0)
 run(1)
 console.log('Reload, fresh sign-in and peer denial passed')
 }
}finally{
 try{
  await db.query('begin')
  const {rows}=await lookup()
  assert.ok(rows.length<=1)
  if(rows.length===1){
   const id=rows[0].id
   await db.query("delete from ccb_private.studio_draft_references where draft_id=$1 and reference_kind='planning'",[id])
   // The attributable operation receipt is immutable. Never remove audit history.
   assert.equal((await db.query("delete from ccb_private.creator_studio_drafts where owner_id=$1 and title=$2 and id=$3 and revision=1",[owner,label,id])).rowCount,1)
  }
  await db.query('commit')
  assert.equal((await lookup()).rowCount,0)
  console.log('Private draft cleanup verified')
 }finally{await db.end()}
}


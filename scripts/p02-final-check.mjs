import assert from 'node:assert/strict'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {workspacePool,withWorkspaceReader} from '../lib/foundation/reader.ts'
const root='docs/ccb-engineering/P02-identity-provisioning'
const source=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {inventory}=JSON.parse(await readFile(root+'/security.json','utf8'))
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
assert.equal(source.project,'https://'+process.env.CCB_NEW_PROJECT_REF+'.supabase.co')
const pool=workspacePool()
try{
 for(const n of [0,4,7]){
 const self=inventory[n]
 await withWorkspaceReader(pool,source.accounts[n].id,async db=>{
   const other=inventory[n+1].id
   assert.equal((await db.query('select display_name from ccb_private.professional_profiles where participant_id=$1',[other])).rowCount,0)
   const kinds=self.kind==='agent'?['creator','brand']:['creator']
   for(const kind of kinds){
    const result=await db.query('select * from ccb_api.discover_professionals($1,$2,null,25)',[self.id,kind])
    assert.ok(result.rowCount>0)
    assert.deepEqual(result.fields.map(f=>f.name),['participant_id','kind','display_name','description','location'])
   }
   const grants=await db.query('select * from ccb_api.get_workspace_access($1)',[self.id])
   assert.ok(grants.rows[0].eligible && grants.rows[0].internal_test_access && !grants.rows[0].simulated_paid_coverage)
 })
 }
 const vals=[...source.accounts.map(a=>a.password),...Object.entries(process.env).filter(([k])=>['SUPABASE_SECRET_KEY','DATABASE_URL','CCB_WORKSPACE_DATABASE_URL','CCB_PROFILE_DATABASE_URL','INSTAGRAM_APP_SECRET'].includes(k)||/^INSTAGRAM_TEST_0[1-4]_ACCESS_TOKEN$/.test(k)).map(([,v])=>v)].filter(Boolean)
 const counts={}
 const social=process.argv.includes('--p03-p04')
 const areas=social?['docs/ccb-engineering/P03-connections-consent','docs/ccb-engineering/P04-messaging-realtime']:[root]
 for(const dir of ['.next',...areas]){
  let count=0
  for(const f of await readdir(dir,{recursive:true,withFileTypes:true})){
   if(!f.isFile() || f.parentPath.split(/[\\/]/).some(part=>['cache','dev'].includes(part)))continue
   const data=await readFile(join(f.parentPath,f.name))
   if(vals.some(s=>data.includes(s)))throw Error('Secret isolation check failed.')
   count++
  }
  counts[dir]=count
 }
 await writeFile(areas.at(-1)+'/final-check.json',JSON.stringify({counts,privateProfileDenied:true,scopedDirectoryVerified:true,confirmedEligible:true},null,2))
 console.log('Role-specific professional directory and private record isolation passed.',counts)
}finally{await pool.end()}

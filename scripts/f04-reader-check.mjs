// Aggregate read-only checks for the internal demo manifest. Never log private evidence or identifiers.
import assert from 'node:assert/strict'
import {manifest,inventory} from './f01-session.mjs'
import {workspaceContext,workspacePool,withWorkspaceReader} from '../lib/foundation/reader.ts'
import {accessFor,permits} from '../lib/instagram/access.ts'
import {settings} from '../lib/trends/config.ts'
import {personalEvidence} from '../lib/trends/evidence.ts'
import {project} from '../lib/trends/query.ts'
assert.ok(settings(process.env).read)
const pool=workspacePool()
const seen=new Set()
try{
 for(const index of [0,1,2,3]){
  const actor=manifest.accounts[index].id,p=inventory[index].id
  const {profile,region,data,rights}=await withWorkspaceReader(pool,actor,async db=>{
   assert.equal((await workspaceContext(db,p,'creator'))?.current.participant_id,p)
   const access=await accessFor(db,p)
   assert.ok(permits(access,'Content Studio'))
   const get=async(sql,args)=>(await db.query(sql,args)).rows[0]
   const profile=(await get('select category from ccb_private.professional_profiles where participant_id=$1',[p])).category
   const data=(await get('select ccb_private.p10_read($1) d',[p])).d
   const region=(await get("select ccb_private.f04_read($1,'IN','current',null) d",[p])).d
   const rights={content:permits(access,'Content Analytics'),planning:permits(access,'Content Studio'),engagement:permits(access,'Engagement Analytics')}
   return {profile,region,data,rights}
  })
  const evidence=personalEvidence(data,profile??'',rights,'IN',Date.now())
  const top=project(region,{view:'top',text:'',presence:'current',category:null},evidence,[actor,p],false)
  seen.add(JSON.stringify([region.asOf,region.items.map(t=>t.id).sort()]))
  console.log({slot:index+1,connected:data.state==='connected',profilePresent:!!profile,profileKnown:evidence.profile!=='other',posts:evidence.posts.length,withTags:evidence.posts.filter(p=>p.tags.size>0).length,withCaption:evidence.posts.filter(p=>p.tokens.length>0).length,classified:evidence.posts.filter(p=>p.category!=='other').length,objective:!!evidence.objective,comparable:evidence.posts.filter(p=>p.value!==null).length,picks:top.items.length,reasons:top.items.map(t=>t.basis),recommendations:top.items.filter(t=>t.format?.preferred).length})
 }
 for(const index of [3,4]){
  await assert.rejects(withWorkspaceReader(pool,manifest.accounts[index].id,db=>db.query("select ccb_private.f04_read($1,'IN','current',null)",[inventory[0].id])),e=>e.code==='42501')
 }
 console.log('distinct datasets',seen.size,'cross-workspace SQL denials',2)
}catch(e){console.error('check failed',e.code??'guard',e.stack?.match(/f04-reader-check.mjs:\d+/g));process.exitCode=1}
finally{await pool.end()}
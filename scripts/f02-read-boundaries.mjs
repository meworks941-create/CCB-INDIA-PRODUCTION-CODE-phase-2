import {session,inventory,manifest,workspaceHref} from './f01-session.mjs'
import assert from 'node:assert/strict'
assert.equal(process.env.CCB_NEW_PROJECT_REF,'xwywyiinrwjelzcwwgyb')
for(const i of [7,4,0]){
 const p=inventory[i]
 try{
  await session(manifest.accounts[i],async({check,js,go,has,width,noOverflow,field})=>{
   await check('!!document.querySelector(".app-shell")')
   for(const [id,code] of [[p.id,i===7?403:200],[inventory[i?0:4].id,403],['invalid',400]]){
    const probe=await js(`fetch('/social/permissions?workspace='+encodeURIComponent(${JSON.stringify(id)}),{cache:'no-store'}).then(async r=>{
     const safe=r.status===200?(await r.json()).rows.every(row=>Object.keys(row).every(k=>['name','target','version','pair_version','decision'].includes(k))):(await r.text()).length===0
     return [r.status,safe,r.headers.get('cache-control')?.includes('no-store')]
    })`)
    assert.deepEqual(probe,[code,true,true])
   }
   if(i===0){
    await go(workspaceHref(p.id,'Content Analytics'))
    await check('!!document.querySelector(".ig-signals select")')
    await field('select[aria-label="Explore Instagram data"]','shared')
    await check(has('No eligible collaboration counters'))
    await field('select[aria-label="Explore Instagram data"]','owned')
    await check('!!document.querySelector(".ig-signals details")')
    await width(320);await noOverflow()
   }
  },p.kind,'F02-product-design')
  console.log('No-store authorization and response shape passed',p.kind)
 }catch(e){console.log('Review',i,e.name,e.stack?.match(/f02-read-boundaries.mjs:\d+/g));process.exitCode=1}
}
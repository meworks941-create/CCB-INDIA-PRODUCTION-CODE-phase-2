import {registerHooks} from 'node:module'
import {instagramClient} from '../lib/instagram/transport.ts'
import {bind,workerQuery,processPage} from '../lib/instagram/worker.ts'
registerHooks({resolve(id,ctx,next){return next(id,id==='server-only'?{...ctx,conditions:[...ctx.conditions,'react-server']}:ctx)}})
const {slots}=await import('../lib/foundation/instagram.server.ts')
const {internalEnabled,acquireInternal}=await import('../lib/instagram/internal.server.ts')
try{
 if(!internalEnabled(process.env))throw Error()
 const configured=slots.filter(s=>process.env['INSTAGRAM_TEST_'+s+'_ACCOUNT_ID']||process.env['INSTAGRAM_TEST_'+s+'_ACCESS_TOKEN'])
 if(process.argv.includes('--bootstrap')){
  for(const slot of configured){
   try{
    const owner=await workerQuery('select ccb_private.p09_slot($1) result',['ccb-demo-creator'+slot])
    const credential=owner&&await acquireInternal(owner,process.env,workerQuery,instagramClient())
    if(!credential)throw Error()
    await bind(owner,credential,null)
    console.log('Verified slot',slot)
   }catch{console.error('Slot verification failed',slot);process.exitCode=1}
  }
 }
 console.log('Configured slots',configured.length)
 if(process.argv.includes('--watch')){
  const {setTimeout:wait}=await import('node:timers/promises')
  for(;;){
   try{if(!await processPage())await wait(15000)}
   catch{console.error('Instagram worker interrupted. Rechecking durable queue.');await wait(30000)}
  }
 }
 if(process.argv.includes('--work')){
  for(let i=0;i<116;i++){
   const result=await processPage()
   if(!result)break
   console.log(result)
  }
 }
}catch{console.error('Instagram configuration or worker unavailable');process.exitCode=1}

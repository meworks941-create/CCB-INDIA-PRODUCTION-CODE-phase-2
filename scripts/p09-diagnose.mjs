import {registerHooks} from 'node:module'
import {instagramClient} from '../lib/instagram/transport.ts'
import {workerQuery} from '../lib/instagram/worker.ts'
registerHooks({resolve(id,ctx,next){return next(id,id==='server-only'?{...ctx,conditions:[...ctx.conditions,'react-server']}:ctx)}})
const {slots}=await import('../lib/foundation/instagram.server.ts')
const {internalEnabled,slotFor,acquireInternal}=await import('../lib/instagram/internal.server.ts')
const {version}=await import('../lib/instagram/provider.ts')
const configured=slots.filter(s=>!!process.env['INSTAGRAM_TEST_'+s+'_ACCOUNT_ID']?.trim()&&!!process.env['INSTAGRAM_TEST_'+s+'_ACCESS_TOKEN']?.trim())
const report={internalEnabled:internalEnabled(process.env),versionDefault:version,configuredSlots:configured.length,declaredApiVersion:process.env.INSTAGRAM_API_VERSION?.trim()?'explicit':'defaulted'}
if(!report.internalEnabled)throw Error('Unauthorized environment')
console.log(report)
for(const slot of configured){
 if(process.argv[2]&&slot!==process.argv[2])continue
 const start=performance.now()
 try{
  const owner=await workerQuery('select ccb_private.p09_slot($1) result',['ccb-demo-creator'+slot])
  if(!owner||await slotFor(owner,process.env,workerQuery)!==slot)throw Error()
  const v=await acquireInternal(owner,process.env,workerQuery,instagramClient(event=>console.log({slot,...event})))
  console.log({slot,verified:!!v,unified:v?.kind==='PROFESSIONAL',noScheduledExpiry:v?.permanent,ms:Math.round(performance.now()-start)})
  if(!v)process.exitCode=1
 }catch(e){console.error({slot,verified:false,error:e.reason??e.kind??'configuration',code:e.providerCode,subcode:e.providerSubcode,status:e.httpStatus});process.exitCode=1}
}

import {registerHooks} from 'node:module'
import {instagramClient} from '../lib/instagram/transport.ts'
import {workerQuery} from '../lib/instagram/worker.ts'
registerHooks({resolve(id,ctx,next){return next(id,id==='server-only'?{...ctx,conditions:[...ctx.conditions,'react-server']}:ctx)}})
const {slots}=await import('../lib/foundation/instagram.server.ts')
const {internalEnabled,slotFor,acquireInternal}=await import('../lib/instagram/internal.server.ts')
const {version}=await import('../lib/instagram/provider.ts')
const configured=slots.filter(s=>!!process.env['INSTAGRAM_TEST_'+s+'_ACCOUNT_ID']?.trim()&&!!process.env['INSTAGRAM_TEST_'+s+'_ACCESS_TOKEN']?.trim())
const report={internalEnabled:internalEnabled(process.env),versionDefault:version,configuredSlots:configured.length,declaredApiVersion:process.env.INSTAGRAM_API_VERSION?.trim()?'explicit':'defaulted'}
const api=instagramClient()
try{
 for(const s of configured){
  const label='ccb-demo-creator'+s
  const owner=await workerQuery('select ccb_private.p09_slot($1) result',[label])
  const slot=owner&&await slotFor(owner,process.env,workerQuery)
  const item={slot:s,mappingResolved:!!owner,assignedSlot:slot===s,ownerLabel:slot===s?label:undefined}
  try{
   const credential=owner&&await acquireInternal(owner,process.env,workerQuery,api)
   item.provider='verified'
   item.accountType=credential?.kind
  }catch(e){item.provider=e?.kind??'unclassified'}
  report.slots??=[];report.slots.push(item)
 }
}catch(e){report.database='unavailable'}
report.providerCalls=api.calls
report.providerNetworkMs=Math.round(api.networkMs)
console.log(JSON.stringify(report))

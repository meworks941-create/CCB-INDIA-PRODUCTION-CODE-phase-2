import {CashfreeSandbox,verifyWebhook} from './cashfree.ts'
import type {SandboxBillingService} from './processing.ts'
export function sandboxProvider(env:Readonly<Record<string,string|undefined>>){
  if(!env.CCB_BILLING_MODE||env.CCB_BILLING_MODE==='simulator')return null
  if(env.CCB_BILLING_MODE!=='sandbox'||env.NODE_ENV==='production'||env.CCB_ALLOW_SANDBOX!=='true')throw Error('Billing environment disabled.')
  return new CashfreeSandbox({environment:'sandbox',app:env.CCB_CASHFREE_SANDBOX_APP_ID??'',secret:env.CCB_CASHFREE_SANDBOX_SECRET??'',returnUrl:env.CCB_SANDBOX_RETURN_URL??''})
}
// Mounted only after an authorized server supplies the sandbox-specific repository and credentials.
export function webhookHandler(service:Pick<SandboxBillingService,'receive'>,secret:string,clock=Date.now){
  return async (request:Request)=>{
    if(request.method!=='POST')return new Response(null,{status:405})
    const reader=request.body?.getReader()
    if(!reader)return new Response(null,{status:400})
    let size=0
    const chunks:Uint8Array[]=[]
    for(;;){
      const next=await reader.read()
      if(next.done)break
      size+=next.value.byteLength
      if(size>262144){await reader.cancel();return new Response(null,{status:413})}
      chunks.push(next.value)
    }
    let event
    try{event=verifyWebhook(Buffer.concat(chunks),request.headers,secret,clock())}
    catch{return new Response(null,{status:400})}
    try{await service.receive(event);return new Response(null,{status:204})}
    catch{return new Response(null,{status:503})}
  }
}

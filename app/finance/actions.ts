'use server'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {requiredId,optionalId} from '@/lib/foundation/social-input'
import {internalRuntime} from '@/lib/finance/access'
import {financialPages,type Request,type Statement,type Queue} from '@/lib/finance/model'
import {requireFeature,accessFor,permits} from '@/lib/instagram/access'
import {toPaise} from '@/lib/billing/offers'

async function guarded<T>(action:(subject:string)=>Promise<T>){
 try{
  const actor=await verifiedSubject()
  if(!actor||!internalRuntime(process.env))throw Error()
  return {ok:true as const,value:await action(actor.subject)}
 }catch{return {ok:false as const,message:'Access or record unavailable. Refresh and check permissions, terms and current status.'}}
}
export async function statement(workspace:string,page:string,cursor:string|null,detailOffset=0){
 return guarded(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  if(!financialPages.includes(page))throw Error()
  const access=await requireFeature(db,requiredId(workspace),page)
  if(!access.source?.manage){
   if(page!=='Subscription'||!access.source)throw Error()
   return {scope:access.source,subscriptions:[],offers:[],obligations:[],history:[],refunds:[],totals:[]} as Statement
  }
  const {rows}=await db.query<{data:Statement}>('select ccb_private.p14_read($1,$2) data',[workspace,optionalId(cursor)])
  const data=rows[0].data, billing=page==='Subscription'
  if(!Number.isSafeInteger(detailOffset)||detailOffset<0)throw Error()
  const details=(await db.query('select ccb_private.f01_finance_detail($1,$2,$3) items',[workspace,billing,detailOffset])).rows[0].items
  if(billing)data.subscriptions=details
  else data.refunds=details
  if(billing){data.obligations=[];data.refunds=[]}else{data.offers=[];data.subscriptions=[]}
  data.totals=data.totals.filter(row=>(row.purpose==='subscription')===billing)
  data.history=data.history.filter(row=>(row.kind==='subscription')===billing)
  return data
 }))
}
export async function historyPage(workspace:string,page:string,query:string,status:string,lo:string,hi:string,oldest:boolean,n:number){
 return guarded(subject=>withWorkspaceReader(workspacePool(),subject,async db=>{
  if(!financialPages.includes(page)||!Number.isSafeInteger(n)||n<0||typeof oldest!=='boolean'||
   ![query,status,lo,hi].every(v=>typeof v==='string'&&v.length<=120)||
   ![lo,hi].every(v=>!v||/^\d{4}-\d{2}-\d{2}$/.test(v))||lo&&hi&&lo>hi)throw Error()
  if(!(await requireFeature(db,requiredId(workspace),page)).source?.manage)throw Error()
  const {rows}=await db.query<{data:{rows:Statement['history'];statuses:string[]}}>(
    'select ccb_private.f01_history($1,$2,$3,$4,$5,$6,$7,$8) data',[workspace,page==='Subscription',query.trim(),status,lo||null,hi||null,oldest,n])
  return rows[0].data
 }))
}

export async function financeCommand(workspace:string,input:Request){
 return guarded(subject=>identityTransaction(subject,async db=>{
  const {action,id,revision,accepted,terms,amount,reason,operation}=input
  if(accepted!==true||!Number.isSafeInteger(revision))throw Error()
  const billing=['subscribe','abandon','cancel'].includes(action)
  // Campaigns record agreements only. Never reserve an order under the
  // database's historical simulation policy, even on a direct action call.
  if(!billing&&!['dispute','refund','withdraw'].includes(action))throw Error()
  // Management and fulfillment remain available independently of commercial tier.
  const access=await accessFor(db,requiredId(workspace))
  if(!permits(access,billing?'Subscription':access.kind==='creator'?'Earnings':'Campaign Payments'))throw Error()
  const args=action==='subscribe'?{terms,accepted}:action==='refund'?{paise:toPaise(amount??'','INR'),reason}:action==='dispute'?{reason}:{}
  await db.query('select ccb_private.p13_command($1,$2,$3,$4,$5,$6)',[workspace,action,requiredId(id),revision,args,requiredId(operation)])
  return true
 }))
}
export async function exportCollections(){
 return guarded(subject=>identityTransaction(subject,async db=>
  (await db.query<{data:Queue['transactions']}>('select ccb_private.p14_export() data')).rows[0].data))
}
export async function adminQueue(){
 return guarded(subject=>withWorkspaceReader(workspacePool(),subject,async db=>
  (await db.query<{data:Queue}>('select ccb_private.p14_admin() data')).rows[0].data))
}
export async function adminDecision(action:string,id:string,revision:number,reason:string,operation:string){
 return guarded(subject=>identityTransaction(subject,async db=>{
  if(!Number.isSafeInteger(revision)||!['propose','approve','reject','review','review-dispute','request-evidence','resolve','execute'].includes(action))throw Error()
  await db.query('select ccb_private.p14_decide($1,$2,$3,$4,$5)',[action,requiredId(id),revision,reason,requiredId(operation)])
  return true
 }))
}

import {isMoney} from '../campaign-payments/policy.ts'
import {refundAdjustment} from './allocation.ts'
import {checkPermission,refundPolicy,type FinancialPrincipal,type Permission} from './policy.ts'
import type {CaseState,Discrepancy,FinanceCase,Refund,RefundObservation,RefundState,Transaction} from './contracts.ts'

export type RefundAction='review'|'request-information'|'resubmit'|'approve'|'reject'|'reserve-execution'|'uncertain'
export type CaseAction='review-case'|'request-evidence'|'propose-action'|'await-resolution'|'resolve'|'reopen'
const refundEdges:Record<RefundAction,{from:readonly RefundState[];to:RefundState;permission:Permission}>={
 review:{from:['requested'],to:'under-review',permission:'approve'},
 'request-information':{from:['under-review'],to:'information',permission:'approve'},
 resubmit:{from:['information'],to:'requested',permission:'propose'},
 approve:{from:['under-review'],to:'approved',permission:'approve'},
 reject:{from:['under-review','information'],to:'rejected',permission:'approve'},
 'reserve-execution':{from:['approved'],to:'execution-pending',permission:'execute'},
 uncertain:{from:['execution-pending','submitted','processing'],to:'reconciliation',permission:'execute'}
}
const caseEdges:Record<CaseAction,{from:readonly CaseState[];to:CaseState}>={
 'review-case':{from:['awaiting-review','reopened'],to:'under-review'},
 'request-evidence':{from:['under-review','resolution-pending'],to:'evidence-required'},
 'propose-action':{from:['under-review','evidence-required'],to:'action-proposed'},
 'await-resolution':{from:['action-proposed'],to:'resolution-pending'},
 resolve:{from:['resolution-pending'],to:'resolved'},
 reopen:{from:['resolved'],to:'reopened'}
}
type Start={kind:'propose';transaction:Transaction;amount:number;reason:string}
type Change={kind:'refund';id:string;revision:number;action:RefundAction;reason:string}
type Observe={kind:'observe';observation:RefundObservation;verifiedSettled:number}
type Detect={kind:'detect';evidence:Discrepancy}
type CaseChange={kind:'case';id:string;revision:number;action:CaseAction;reason:string;refund?:string;evidence?:Discrepancy}
type Audit={kind:'inspect'|'export'|'settlements';reference:string}
type Command=Start|Change|Observe|Detect|CaseChange|Audit
export type FinanceRecord=Readonly<{operation:string;actor:string;at:number;command:Command}>
export type FinanceAudit=Readonly<{id:string;actor:string;at:number;action:string;target:string;previous:string;result:string;reason:string}>
export type FinanceEvent=Readonly<{id:string;type:string;target:string;actor:string;recipient:Transaction['owner']|null;organization:string;occurredAt:string;revision:number}>
export type Adjustment=ReturnType<typeof refundAdjustment>&{id:string;refund:string;transaction:string;at:number;amount:number;actor:string;reason:string}
type Balance={reserved:number;refunded:number}
const denied=()=>Error('Financial operation unavailable.')
const reasonValid=(reason:string)=>typeof reason==='string'&&reason.trim().length>=3&&reason.length<=500&&!/[\u0000-\u001f]/.test(reason)
const refValid=(value:string)=>typeof value==='string'&&value.length>0&&value.length<=6400
const receipt=(actor:string,operation:string)=>JSON.stringify([actor,operation])
const allowedProviderStates=new Set(['submitted','processing','completed','failed'])
const active=(state:RefundState)=>state!=='rejected'&&state!=='failed'&&state!=='completed'
export class FinancialJournal {
 private readonly receipts=new Map<string,string>()
 private readonly refunds=new Map<string,Refund>()
 private readonly byTransaction=new Map<string,string[]>()
 private readonly byOwner=new Map<string,string[]>()
 private readonly balances=new Map<string,Balance>()
 private readonly cases=new Map<string,FinanceCase>()
 private readonly finalReferences=new Map<string,string>()
 private readonly conflictingRefunds=new Set<string>()
 private readonly history:FinanceRecord[]=[]
 private readonly adjustments:Adjustment[]=[]
 private readonly audits:FinanceAudit[]=[]
 private readonly outbox:FinanceEvent[]=[]
 get records():readonly FinanceRecord[]{return this.history}
 get movements():readonly Adjustment[]{return this.adjustments}
 get audit():readonly FinanceAudit[]{return this.audits}
 get events():readonly FinanceEvent[]{return this.outbox}
 get refundRows(){return [...this.refunds.values()].reverse()}
 get caseRows(){return [...this.cases.values()].reverse()}
 refund(id:string){return this.refunds.get(id)??null}
 case(id:string){return this.cases.get(id)??null}
 hasConflictingRefund(transaction:string){return this.conflictingRefunds.has(transaction)}
 transactionRefunds(id:string){return (this.byTransaction.get(id)??[]).map(r=>this.refunds.get(r)!)}
 customerRows(owner:Transaction['owner'],source:Transaction['source'],offset:number){
  if(!Number.isSafeInteger(offset)||offset<0)throw denied()
  const rows=this.byOwner.get(JSON.stringify([source,owner.side,owner.id]))??[]
  const end=Math.max(0,rows.length-offset)
  return {total:rows.length,rows:rows.slice(Math.max(0,end-6),end).reverse().map(id=>this.refunds.get(id)!)}
 }
 private balance(id:string){return this.balances.get(id)??{reserved:0,refunded:0}}
 remaining(transaction:Transaction){
  const {reserved,refunded}=this.balance(transaction.id)
  return transaction.collected?Math.max(0,transaction.amount-reserved-refunded):0
 }
 private emit(row:FinanceRecord,type:string,target:string,revision:number,owner:Transaction['owner']|null){
  this.outbox.push({id:receipt(row.actor,row.operation)+'/'+type,type,target,actor:row.actor,recipient:owner,
   organization:owner&&owner.side!=='creator'?owner.id:'',occurredAt:new Date(row.at).toISOString(),revision})
 }
 private apply(record:FinanceRecord){
  const {actor,operation,at,command}=record
  let target='',previous='',result='',reason=''
  if(command.kind==='propose'){
   const tx=command.transaction
   if(!tx.collected||tx.environment!=='simulator'||tx.currency!=='INR'||!isMoney(command.amount)||!command.amount||
      command.amount>this.remaining(tx)||!reasonValid(command.reason)||!isMoney(tx.amount)||
      tx.source==='campaign'&&BigInt(tx.creatorShare)+BigInt(tx.commission)+BigInt(tx.unallocated)!==BigInt(tx.amount))throw denied()
   const id='refund-'+operation
   if(this.refunds.has(id))throw denied()
   const refund:Refund={id,transaction:tx.id,original:tx,amount:command.amount,currency:'INR',reason:command.reason,requestedBy:actor,
    approvalBy:null,executedBy:null,state:'requested',revision:1,policy:refundPolicy.version,providerId:null,at}
   this.refunds.set(id,refund)
   const index=this.byTransaction.get(tx.id)??[]
   index.push(id);this.byTransaction.set(tx.id,index)
   const recipients=[tx.owner]
   if(tx.source==='campaign'&&tx.creator)recipients.push({side:'creator',id:tx.creator})
   for(const owner of recipients){
    const ownerKey=JSON.stringify([tx.source,owner.side,owner.id]),rows=this.byOwner.get(ownerKey)??[]
    rows.push(id);this.byOwner.set(ownerKey,rows)
   }
   const balance=this.balance(tx.id)
   this.balances.set(tx.id,{...balance,reserved:balance.reserved+command.amount})
   target=id;result=refund.state;reason=command.reason
   this.emit(record,'refund-requested',id,1,tx.owner)
  }else if(command.kind==='refund'){
   const refund=this.refund(command.id),edge=refundEdges[command.action]
   if(!refund||!edge||refund.revision!==command.revision||!edge.from.includes(refund.state)||!reasonValid(command.reason)||
      (command.action==='approve'||command.action==='reject')&&refund.requestedBy===actor||
      command.action==='reserve-execution'&&([refund.approvalBy,refund.requestedBy].includes(actor)||
       this.hasConflictingRefund(refund.transaction)))throw denied()
   const revision=refund.revision+1
   const approvalBy=command.action==='approve'?actor:refund.approvalBy
   const executedBy=command.action==='reserve-execution'?actor:refund.executedBy
   const providerId=command.action==='reserve-execution'?'test-'+refund.id:refund.providerId
   const next={...refund,state:edge.to,revision,approvalBy,executedBy,providerId}
   if(edge.to==='rejected'){
    const balance=this.balance(refund.transaction)
    this.balances.set(refund.transaction,{...balance,reserved:balance.reserved-refund.amount})
   }
   this.refunds.set(refund.id,next)
   target=refund.id;previous=refund.state;result=next.state;reason=command.reason
   if(edge.to==='approved'||edge.to==='rejected')this.emit(record,'refund-'+edge.to,refund.id,revision,refund.original.owner)
  }else if(command.kind==='observe'){
   const observed=command.observation,refund=this.refund(observed.refund)
   if(!refund||!refund.providerId||!allowedProviderStates.has(observed.status)||refund.providerId!==observed.reference||
      refund.original.order!==observed.order||refund.original.payment!==observed.originalPayment||
      refund.original.environment!==observed.environment||refund.amount!==observed.amount||refund.currency!==observed.currency||
      !Number.isSafeInteger(observed.at)||observed.at<refund.at||observed.at>record.at)throw denied()
   if(refund.state==='completed'||refund.state==='failed'&&observed.status!=='completed')return false
   if(refund.state==='failed'){
    const id='conflicting-refund/'+refund.id
    if(this.cases.has(id))return false
    const evidence:Discrepancy={id,source:refund.original.source,kind:'contradictory-refund-evidence',
     reference:observed.reference,transaction:refund.transaction,expected:0,observed:observed.amount,
     at:observed.at,owner:refund.original.owner}
    this.cases.set(id,{id,evidence,state:'awaiting-review',revision:1,reviewer:actor,linkedRefund:refund.id,reason:''})
    this.conflictingRefunds.add(refund.transaction)
    this.emit(record,'financial-reconciliation-required',id,1,null)
    target=id;previous=refund.state;result='contradictory-provider-evidence'
   }else{
    if(!['execution-pending','submitted','processing','reconciliation'].includes(refund.state))throw denied()
    if(refund.state===observed.status||refund.state==='processing'&&observed.status==='submitted')return false
    const revision=refund.revision+1
    if(observed.status==='completed'||observed.status==='failed'){
     const money=this.balance(refund.transaction)
     const key=JSON.stringify([observed.environment,observed.reference])
     if(this.finalReferences.has(key))throw denied()
     if(observed.status==='completed'){
      if(!isMoney(command.verifiedSettled)||command.verifiedSettled>refund.original.creatorShare)throw denied()
      const adjustment=refundAdjustment({...refund.original,settled:Math.max(refund.original.settled,command.verifiedSettled)},money.refunded,refund.amount)
      this.adjustments.push({...adjustment,id:'credit/'+key,refund:refund.id,transaction:refund.transaction,at:observed.at,
       amount:refund.amount,actor,reason:refund.reason})
      this.emit(record,'refund-completed',refund.id,revision,refund.original.owner)
      if(adjustment.recovery)this.detectRecovery(record,refund,adjustment.recovery)
     }else this.emit(record,'refund-failed',refund.id,revision,refund.original.owner)
     this.finalReferences.set(key,refund.id)
     this.balances.set(refund.transaction,{reserved:money.reserved-refund.amount,
      refunded:money.refunded+(observed.status==='completed'?refund.amount:0)})
    }
    this.refunds.set(refund.id,{...refund,state:observed.status,revision})
    target=refund.id;previous=refund.state;result=observed.status
   }
  }else if(command.kind==='detect'){
   const evidence=command.evidence
   if(!refValid(evidence.id)||!refValid(evidence.reference))throw denied()
   if(this.cases.has(evidence.id))return false
   this.cases.set(evidence.id,{id:evidence.id,evidence,state:'awaiting-review',revision:1,reviewer:actor,linkedRefund:null,reason:''})
   target=evidence.id;result='awaiting-review'
   this.emit(record,evidence.kind.startsWith('settlement')?'settlement-discrepancy-detected':'financial-reconciliation-required',target,1,null)
  }else if(command.kind==='case'){
   const current=this.case(command.id),edge=caseEdges[command.action]
   if(!current||!edge||current.revision!==command.revision||!edge.from.includes(current.state)||!reasonValid(command.reason))throw denied()
   const evidence=current.evidence,linkedRefund=command.refund??current.linkedRefund
   const refund=linkedRefund?this.refund(linkedRefund):null
   if(linkedRefund&&(!evidence.transaction||refund?.transaction!==evidence.transaction))throw denied()
   if(edge.to==='resolved'){
    const correction=command.evidence
    const refunded=refund?.state==='completed'&&['duplicate-collection','excess-collection'].includes(evidence.kind)&&refund.amount===(evidence.observed??-1)
    const matched=evidence.kind==='settlement-amount-difference'&&correction?.id===evidence.id&&
      correction.expected!==null&&correction.expected===correction.observed&&correction.at>evidence.at
    if(!refunded&&!matched)throw Error('Verified corrective evidence is required to resolve this case.')
   }
   const revision=current.revision+1
   this.cases.set(current.id,{...current,state:edge.to,revision,reviewer:actor,linkedRefund,reason:command.reason})
   target=current.id;previous=current.state;result=edge.to;reason=command.reason
   if(edge.to==='resolved'||edge.to==='reopened')this.emit(record,'financial-reconciliation-'+edge.to,target,revision,null)
  }else if(['inspect','export','settlements'].includes(command.kind)){
   const audit=command as Audit
   if(!refValid(audit.reference))throw denied()
   target=audit.reference;result='recorded'
  }else throw denied()
  this.audits.push({id:receipt(actor,operation),actor,at,action:command.kind,target,previous,result,reason})
  return true
 }
 private detectRecovery(record:FinanceRecord,refund:Refund,recovery:number){
  const id='recovery/'+refund.id
  const evidence:Discrepancy={id,source:'campaign',kind:'settled-creator-recovery',reference:refund.providerId!,
   transaction:refund.transaction,expected:0,observed:recovery,at:record.at,owner:refund.original.owner}
  this.cases.set(id,{id,evidence,state:'awaiting-review',revision:1,reviewer:record.actor,linkedRefund:refund.id,reason:''})
  this.emit(record,'financial-reconciliation-required',id,1,null)
 }
 private append(record:FinanceRecord){
  if(!refValid(record.operation)||!refValid(record.actor)||!Number.isSafeInteger(record.at)||record.at<0||record.at>8.64e15)throw denied()
  const key=receipt(record.actor,record.operation),signature=JSON.stringify(record.command)
  const prior=this.receipts.get(key)
  if(prior!==undefined){
   if(prior!==signature)throw Error('Conflicting financial operation reference.')
   return false
  }
  const saved=structuredClone(record)
  if(!this.apply(saved))return false
  this.receipts.set(key,signature);this.history.push(saved)
  return true
 }
 perform(principal:FinancialPrincipal|null,command:Exclude<Command,Observe|Detect>,operation:string,at:number){
  const right=command.kind==='refund'?refundEdges[command.action]?.permission:command.kind==='case'?'reconcile':command.kind
  if(!right)throw denied()
  const actor=checkPermission(principal,right)
  if(command.kind==='propose'&&this.hasConflictingRefund(command.transaction.id))
   throw Error('Resolve conflicting provider evidence before proposing another refund.')
  return this.append({actor,operation,at,command})
 }
 observe(observation:RefundObservation,seenAt:number,verifiedSettled=0){
  const operation=JSON.stringify([observation.environment,observation.reference,observation.status,observation.at])
  const previous=this.receipts.get(receipt('verified-provider',operation))
  if(previous){
   if(JSON.stringify((JSON.parse(previous) as Observe).observation)!==JSON.stringify(observation))
    throw Error('Conflicting verified refund evidence.')
   return false
  }
  return this.append({actor:'verified-provider',operation,at:seenAt,command:{kind:'observe',observation,verifiedSettled}})
 }
 detect(principal:FinancialPrincipal|null,evidence:Discrepancy,at:number){
  const actor=checkPermission(principal,'reconcile')
  return this.append({actor,operation:'detect/'+evidence.id,at,command:{kind:'detect',evidence}})
 }
 encode(){return JSON.stringify({version:1,records:this.history})}
 static restore(raw:string|null){
  const journal=new FinancialJournal()
  if(raw!==null){
   const data=JSON.parse(raw)
   if(data?.version!==1||!Array.isArray(data.records))throw denied()
   for(const event of data.records as FinanceRecord[])if(!journal.append(event))throw denied()
  }
  return journal
 }
}

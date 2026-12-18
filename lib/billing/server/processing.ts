import {allocateVerified,authorize,bind,findAttempt,issue,key,mandate,projectAccess,requestCancellation,reserve,settle,type Authority,type Book} from '../ledger.ts'
import type {Owner} from '../../entitlements/engine.ts'
import type {Contact,SubscriptionProvider} from '../provider.ts'
import type {Offer} from '../offers.ts'
import type {Envelope} from './cashfree.ts'

// Implementations serialize the owner, claim provider/payment identities globally, and commit the
// financial evidence, access revision and outbox together. A rejected callback commits nothing.
export interface FinancialRepository {
  transaction<T>(owner:Owner,work:(book:Book)=>T):Promise<T>
  ownerByMerchant(environment:'sandbox',merchant:string):Promise<Owner|null>
  unmatched(envelope:Envelope):Promise<void>
}
export class SandboxBillingService {
  private readonly repo:FinancialRepository
  private readonly provider:SubscriptionProvider
  private readonly authority:(owner:Owner)=>Authority
  private readonly clock:()=>number
  private readonly catalog:readonly Offer[]
  constructor(repo:FinancialRepository,provider:SubscriptionProvider,authority:(owner:Owner)=>Authority,catalog:readonly Offer[],clock=Date.now){
    this.repo=repo;this.provider=provider;this.authority=authority;this.catalog=catalog;this.clock=clock
  }
  async checkout(owner:Owner,offerId:string,operation:string,merchant:string,contact:Contact){
    const reservation=await this.repo.transaction(owner,b=>{
      const a=reserve(b,this.authority(owner),offerId,operation,merchant,this.clock(),'sandbox',this.catalog)
      const create=a.checkout==='initiated'
      if(create)a.checkout='creation-pending'
      return {a:structuredClone(a),create}
    })
    const {a,create}=reservation
    try{
      const result=create?await this.provider.create(a,contact):await this.provider.lookup(a.id)
      return await this.repo.transaction(owner,b=>{
        authorize(owner,this.authority(owner))
        const current=findAttempt(b,a.id)
        if(b.current!==a.id||current.expires<=this.clock()||!result.session||current.mandate!=='pending'||
          !['creation-pending','available','authorization-pending','reconcile'].includes(current.checkout))throw Error('Checkout session unavailable.')
        bind(b,current,result.reference)
        return {environment:'sandbox' as const,session:result.session}
      })
    }catch{
      await this.repo.transaction(owner,b=>{
        const current=findAttempt(b,a.id)
        if(current.checkout==='creation-pending'){current.checkout='reconcile';issue(b,'creation-uncertain',a.id,operation,this.clock())}
      })
      throw Error('Checkout requires verification.')
    }
  }
  async refresh(owner:Owner,merchant:string,offset=0){
    await this.repo.transaction(owner,b=>{authorize(owner,this.authority(owner));findAttempt(b,merchant)})
    const remote=await this.provider.lookup(merchant)
    const batch=await this.provider.payments(merchant,offset,25)
    await this.repo.transaction(owner,b=>{
      authorize(owner,this.authority(owner))
      const a=findAttempt(b,merchant),now=this.clock()
      bind(b,a,remote.reference)
      if(remote.status==='ACTIVE')mandate(b,a,'authorized',now)
      if(['CANCELLED','CUSTOMER_CANCELLED'].includes(remote.status))mandate(b,a,'cancelled',now)
      if(['EXPIRED','LINK_EXPIRED','COMPLETED'].includes(remote.status))mandate(b,a,'ended',now)
      if(remote.plan!==a.terms.providerPlan||remote.currency!==a.terms.currency){issue(b,'provider-disagreement',merchant,a.operation,now);return}
      for(const p of batch.sort((x,y)=>(x.scheduled??0)-(y.scheduled??0))){
        if(!p.currency){issue(b,'unknown-outcome',merchant,p.ref,now);continue}
        if(!b.payments[key('sandbox:'+p.ref)])issue(b,'missing-webhook',merchant,p.ref,now)
        settle(b,p,'lookup:'+p.ref+':'+p.status,now)
        const stored=b.payments[key('sandbox:'+p.ref)]
        if(stored?.status==='success'&&stored.merchant===a.id)allocateVerified(b,a,p.ref,now)
      }
      projectAccess(b,now)
    })
  }
  async cancel(owner:Owner,merchant:string,operation:string){
    const pending=await this.repo.transaction(owner,b=>{
      const a=findAttempt(b,merchant),auth=this.authority(owner)
      authorize(owner,auth)
      if(b.current!==a.id)throw Error('Subscription is historical.')
      if(['cancelled','ended'].includes(a.mandate))return null
      const retry=a.mandate==='cancel-requested'
      a.cancelOperation??=operation
      requestCancellation(b,a,auth,this.clock());return {retry,operation:a.cancelOperation}
    })
    if(pending){
      const remote=pending.retry?await this.provider.lookup(merchant):null
      if(!remote||!['CANCELLED','CUSTOMER_CANCELLED','EXPIRED','COMPLETED'].includes(remote.status)){
        authorize(owner,this.authority(owner))
        await this.provider.cancel(merchant,pending.operation)
      }
    }
    await this.refresh(owner,merchant)
  }
  async receive(e:Envelope){
    if(e.kind==='unknown')return 'unsupported'
    const owner=e.merchant&&await this.repo.ownerByMerchant('sandbox',e.merchant)
    if(!owner||!e.merchant){await this.repo.unmatched(e);return 'unmatched'}
    const merchant=e.merchant
    const already=await this.repo.transaction(owner,b=>Object.hasOwn(b.deliveries,key(e.digest)))
    if(already)return 'duplicate'
    if(e.kind==='refund'){
      await this.repo.transaction(owner,b=>{issue(b,'reversal',merchant,e.reference??e.digest,this.clock());b.deliveries[key(e.digest)]='review'})
      return 'review'
    }
    let remote,p
    try{
      remote=await this.provider.lookup(merchant)
      p=e.payment?await this.provider.payment(merchant,e.payment.merchantPayment):null
    }catch{
      await this.repo.transaction(owner,b=>issue(b,'unknown-outcome',merchant,e.digest,this.clock()))
      throw Error('Provider verification must be retried.')
    }
    return this.repo.transaction(owner,b=>{
      if(Object.hasOwn(b.deliveries,key(e.digest)))return 'duplicate'
      const a=findAttempt(b,merchant),now=this.clock()
      if(a.environment!=='sandbox'||a.providerRef!==remote.reference||remote.reference!==e.reference||remote.plan!==a.terms.providerPlan||remote.currency!==a.terms.currency){
        issue(b,'provider-disagreement',merchant,e.digest,now);return 'review'
      }
      if(p&&e.payment){
        const signed=e.payment
        if(p.ref!==signed.ref||p.providerRef!==signed.providerRef||p.merchant!==merchant||p.environment!=='sandbox'||
          p.amount!==signed.amount||p.purpose!==signed.purpose||p.scheduled!==signed.scheduled||
          p.currency&&p.currency!==signed.currency||signed.currency!==a.terms.currency||signed.status==='success'&&p.status!=='success'){
          issue(b,'provider-disagreement',merchant,e.digest,now);return 'review'
        }
        settle(b,{...p,currency:signed.currency},e.digest,now)
      }else{
        if(remote.status==='ACTIVE')mandate(b,a,'authorized',now)
        if(['CANCELLED','CUSTOMER_CANCELLED'].includes(remote.status))mandate(b,a,'cancelled',now)
        if(['EXPIRED','LINK_EXPIRED','COMPLETED'].includes(remote.status))mandate(b,a,'ended',now)
        b.deliveries[key(e.digest)]='observed'
      }
      projectAccess(b,now)
      return 'processed'
    })
  }
}

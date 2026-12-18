import {emptyBook,type Book} from '../ledger.ts'
import type {Owner} from '../../entitlements/engine.ts'
import type {FinancialRepository} from './processing.ts'
import type {Envelope} from './cashfree.ts'
// Isolated contract-test adapter. Synchronous commit sections serialize callbacks inside one process.
export class MemoryFinancialRepository implements FinancialRepository{
  private books=new Map<string,Book>()
  private merchants=new Map<string,Owner>()
  private claims=new Map<string,string>()
  readonly exceptions=new Set<string>()
  async unmatched(e:Envelope){this.exceptions.add(e.digest)}
  async ownerByMerchant(environment:'sandbox',merchant:string){return this.merchants.get(environment+'/'+merchant)??null}
  async transaction<T>(owner:Owner,work:(book:Book)=>T){
    const scope=JSON.stringify([owner.workspace,owner.id])
    const old=this.books.get(scope)??emptyBook(owner)
    const b=structuredClone(old)
    const output=work(b)
    if(output instanceof Promise)throw Error('External work must finish outside a transaction.')
    const claims=new Map<string,string>()
    for(const a of Object.values(b.attempts)){
      claims.set('merchant/'+a.environment+'/'+a.id,scope)
      if(a.providerRef)claims.set('subscription/'+a.environment+'/'+a.providerRef,scope+'/'+a.id)
    }
    for(const p of Object.values(b.payments))claims.set('payment/'+p.environment+'/'+p.ref,scope+'/'+p.merchant)
    for(const [k,v] of claims)if(this.claims.has(k)&&this.claims.get(k)!==v)throw Error('Conflicting financial reference.')
    const detached=structuredClone(output)
    if(JSON.stringify(old)===JSON.stringify(b))return detached
    b.revision=old.revision+1
    for(const [k,v] of claims)this.claims.set(k,v)
    for(const a of Object.values(b.attempts))this.merchants.set(a.environment+'/'+a.id,{...owner})
    this.books.set(scope,b)
    return detached
  }
}

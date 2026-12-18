import {allocateVerified,authorize,bind,emptyBook,eventExpired,findAttempt,history,issue,key,mandate,projectAccess,requestCancellation,reserve,settle,
  type Attempt,type Authority,type Book,type Payment} from './ledger.ts'
import {boundary} from './offers.ts'
import type {Owner} from '../entitlements/engine.ts'

export type SimSubscription={reference:string;mandate:'pending'|'authorized'|'cancelled'|'ended';payments:Payment[]}
export type Simulation={book:Book;provider:Record<string,SimSubscription>;offset:number;sequence:number}
export const initialSimulation=(owner:Owner):Simulation=>({book:emptyBook(owner),provider:{},offset:0,sequence:0})
export const actions=['open','return','authorize','pending','fail','pay','renew','duplicate','double','late-failure','mismatch','unmatched','authorization-charge','withhold','refresh','cancel','confirm','expire','abandon','session-expiry'] as const
export type Action=typeof actions[number]
export type Command={kind:'checkout'|'timeout';offer:string;operation:string;id:string}|{kind:Action;id:string}
const providerRef=(id:string)=>'sim-'+id
export function reconcile(s:Simulation,a:Attempt,now:number){
  const b=s.book,remote=s.provider[key(a.id)]
  if(!remote){issue(b,'unknown-outcome',a.id,a.operation,now);return}
  if(a.providerRef&&a.providerRef!==remote.reference){issue(b,'provider-disagreement',a.id,a.operation,now);return}
  if(!a.providerRef)bind(b,a,remote.reference)
  if(remote.mandate==='pending'&&now>=a.expires){remote.mandate='ended';eventExpired(b,a,now)}
  if(remote.mandate!=='pending')mandate(b,a,remote.mandate,now)
  // The bounded simulator has at most 128 attempts per owner. Production uses a cursor and per-payment fetch.
  for(const p of remote.payments){
    if(!b.payments[key('simulator:'+p.ref)]&&p.status==='success')issue(b,'missing-webhook',a.id,p.ref,now)
    settle(b,p,'lookup:'+p.ref+':'+p.status,now)
  }
  const successes=remote.payments.filter(p=>p.status==='success').sort((x,y)=>(x.scheduled??0)-(y.scheduled??0))
  for(const p of successes){
    const recorded=b.payments[key('simulator:'+p.ref)]
    if(recorded?.status==='success'&&recorded.providerRef===a.providerRef)allocateVerified(b,a,recorded.ref,now)
  }
}
export function execute(s:Simulation,auth:Authority,command:Command,wallTime:number) {
  const b=s.book
  authorize(b.owner,auth)
  let now=wallTime+s.offset
  if(command.kind==='checkout'||command.kind==='timeout'){
    if(Object.keys(b.attempts).length>=64&&!b.operations[key(command.operation)])throw Error('Fixture subscription limit reached.')
    const a=reserve(b,auth,command.offer,command.operation,command.id,now,'simulator')
    if(a.checkout==='initiated'){
      a.checkout='creation-pending'
      const reference=providerRef(a.id)
      s.provider[key(a.id)]={reference,mandate:'pending',payments:[]}
      if(command.kind==='timeout'){a.checkout='reconcile';issue(b,'creation-uncertain',a.id,a.operation,now)}
      else bind(b,a,reference)
    }
  }else{
    if(!actions.includes(command.kind))throw Error('Unknown simulator operation.')
    const a=findAttempt(b,command.id)
    if(b.current!==a.id)throw Error('Checkout is historical.')
    const remote=s.provider[key(a.id)]
    if(!remote)throw Error('Provider status unavailable.')
    switch(command.kind){
      case 'open':
        if(now>=a.expires||a.checkout!=='available')throw Error('Checkout session unavailable.')
        a.checkout='authorization-pending';break
      case 'return':
      case 'refresh':reconcile(s,a,now);break
      case 'authorize':
        if(!['available','authorization-pending','verification-pending'].includes(a.checkout)||now>=a.expires)throw Error('Checkout session unavailable.')
        remote.mandate='authorized';mandate(b,a,'authorized',now);break
      case 'abandon':
        if(remote.mandate!=='pending')throw Error('Verify the authorized mandate.')
        a.checkout='abandoned';break
      case 'session-expiry':
        if(remote.mandate!=='pending')throw Error('Verify the authorized mandate.')
        s.offset+=Math.max(0,a.expires-now);now=wallTime+s.offset;remote.mandate='ended'
        eventExpired(b,a,now);mandate(b,a,'ended',now);break
      case 'cancel':requestCancellation(b,a,auth,now);break
      case 'confirm':
        if(a.mandate!=='cancel-requested'&&a.mandate!=='cancelled')throw Error('Request cancellation first.')
        remote.mandate='cancelled';mandate(b,a,'cancelled',now);break
      case 'expire':
        if(!a.nextCycle)throw Error('No paid period.')
        s.offset+=Math.max(0,boundary(a.anchor,a.terms,a.nextCycle)-now);now=wallTime+s.offset;break
      default:{
        if(remote.mandate!=='authorized')throw Error('Authorize the simulated mandate first.')
        const prev=remote.payments.at(-1)
        if(command.kind==='duplicate'||command.kind==='late-failure'){
          if(!prev)throw Error('No simulated payment.')
          const p=command.kind==='duplicate'?prev:{...prev,status:'failed' as const}
          settle(b,p,'sim:'+p.ref+':'+p.status,now);break
        }
        if(remote.payments.length>=128)throw Error('Fixture payment limit reached.')
        if(command.kind==='renew'&&!a.nextCycle)throw Error('Initial payment required.')
        if(command.kind==='pay'&&a.nextCycle)throw Error('Initial period already funded.')
        const cycle=command.kind==='double'?Math.max(0,a.nextCycle-1):a.nextCycle
        const p:Payment={ref:'test-'+a.id+'-'+(++s.sequence),merchant:a.id,providerRef:command.kind==='unmatched'?'unmatched':remote.reference,
          environment:'simulator',purpose:command.kind==='authorization-charge'?'authorization':'charge',
          status:command.kind==='pending'?'pending':command.kind==='fail'?'failed':'success',currency:'INR',
          amount:command.kind==='mismatch'?a.terms.paise+1:command.kind==='authorization-charge'?100:a.terms.paise,
          at:now,scheduled:boundary(a.anchor,a.terms,cycle)}
        remote.payments.push(p)
        if(command.kind!=='withhold')settle(b,p,'sim:'+p.ref+':'+p.status,now)
      }
    }
  }
  projectAccess(b,now)
  b.revision++
}
export function overview(s:Simulation,auth:Authority,offset=0){
  authorize(s.book.owner,auth)
  const a=s.book.current?findAttempt(s.book,s.book.current):null
  return {current:a?{id:a.id,checkout:a.checkout,mandate:a.mandate,offer:a.terms,cycles:a.nextCycle,end:s.book.access?.end}:null,
    rows:history(s.book,auth,offset),total:s.book.history.length,attention:Object.keys(s.book.issues).length>0}
}

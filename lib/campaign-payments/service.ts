import type {CampaignProvider,Order,OrderEvidence,Settlement,Split} from './contracts.ts'
import type {CampaignLedger} from './ledger.ts'

export interface CampaignRepository {
  transact<T>(work:(ledger:CampaignLedger)=>T):Promise<T>
}
type SettlementEvidence = {split:Split|null; settlements:readonly Settlement[]}
export function orderMatches(order:Order,evidence:OrderEvidence){
  return evidence.id===order.id&&evidence.environment===order.environment&&evidence.customer===order.payer.id&&
    evidence.amount===order.amount&&evidence.currency===order.currency
}
/** The caller reserves the order durably before an external create. An unknown
 * response is recovered by looking up that same merchant order. */
export async function synchronizeOrder(repository:CampaignRepository,provider:CampaignProvider,order:Order,now:number,
  options:{create?:boolean;payment?:string;settlement?:SettlementEvidence;webhook?:string}={}){
  if(provider.environment!==order.environment)throw Error('Wrong payment environment.')
  const current=await repository.transact(ledger=>ledger.order(order.obligation))
  if(!current||JSON.stringify(current)!==JSON.stringify(order))throw Error('Reserved order unavailable.')
  const create=options.create&&await repository.transact(ledger=>ledger.claimCreation(order,now))
  try{
    const evidence=await (create?provider.create(order):provider.lookup(order.id))
    let payments:Awaited<ReturnType<CampaignProvider['payments']>>=[]
    if(!create&&orderMatches(order,evidence))
      payments=options.payment?[await provider.payment(order.id,options.payment)]:await provider.payments(order.id)
    if(payments.length>50||(options.settlement?.settlements.length??0)>50)throw Error('Provider evidence batch too large.')
    const session=await repository.transact(ledger=>{
      if(options.webhook&&ledger.hasWebhook(options.webhook))return null
      ledger.observeOrder(evidence,now)
      const bound=ledger.orderEvidence(order.obligation)
      if(!bound||bound.reference!==evidence.reference||!orderMatches(order,evidence))return null
      for(const payment of payments){
        if(payment.order!==order.id||payment.environment!==order.environment||
           options.payment!==undefined&&payment.reference!==options.payment)throw Error('Unmatched payment evidence.')
        ledger.observePayment(payment)
      }
      if(bound.status==='paid'&&!ledger.view(order.payer,order.obligation)?.paid)
        ledger.reportDiscrepancy(order.obligation,'provider-incomplete',bound.reference,now)
      if(options.settlement?.split)ledger.observeSplit(order.obligation,options.settlement.split,now)
      for(const settlement of options.settlement?.settlements??[])ledger.observeSettlement(order.obligation,settlement)
      if(options.webhook)ledger.recordWebhook(options.webhook,order.obligation,now)
      return bound.status==='active'?evidence.session:null
    })
    return session
  }catch(error){
    await repository.transact(ledger=>ledger.uncertain(order,now))
    throw error
  }
}

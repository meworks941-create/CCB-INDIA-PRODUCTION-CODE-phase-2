import type {DatabaseScope} from './access'
import type {PlanId} from '../entitlements/catalog'
export const financialPages=['Subscription','Earnings','Earnings & invoices','Campaign Payments','Campaign finance','Reports & Finance']
export type Offer={id:string;version:number;terms:string;plan:PlanId;interval:string;amount:string}
type Versioned={id:string;revision:number;created:string}
export type Line=Versioned&{reason?:string;state:string;amount?:string;expected?:string}
export type Obligation=Versioned&{state:string;agreement:string;payer:boolean;agreed:string;version:string|null;due:string|null;allocation:string|null;
 recognized:string|null;reversed:string|null;settled:string|null;recovery:string|null;funded:boolean;collection:string|null;refundable:string|null;request:string|null;dispute:string|null}
export type Statement={scope:DatabaseScope;offers:Offer[];subscriptions:(Versioned&Omit<Offer,'version'>&{checkout:string;mandate:string;commitment:string;closed:string|null;cycles:number;payment:string|null})[];
 obligations:Obligation[];history:{created:string;status:string;amount:string;kind:string}[];refunds:Line[];
 totals:{purpose:string;collected:string;recognized:string;refunded:string;settled:string;commission:string;recovery:string}[]}
export type Queue={rights:string[];refunds:Line[];cases:Line[];disputes:Line[];settlements:Line[];audit:Line[];transactions:Line[];summary:null|{collected:string;refunded:string}}
export type Request={action:'subscribe'|'abandon'|'cancel'|'refund'|'dispute'|'order'|'withdraw';id:string;revision:number;accepted:boolean;terms?:string;reason?:string;amount?:string;operation:string}


export const tools={quotation:'Quotations',template:'Templates',expense:'Profitability',brief:'Drafts','external-feedback':'Capacity',amendment:'Collaborations'} as const
export type Tool=keyof typeof tools
export type Entry={id:string;title:string;day:string;body:string;revision:number;minor:string|null}
export type Amendment={id:string;version:number;title:string;instructions:string|null;previous:string|null;day:string|null;prior:string|null;mine:boolean;created:string;decided:string|null;decision:'accept'|'withdraw'|'decline'|null;body:string}
export type Amendments={revision:number;units:{id:string;title:string;day:string|null;requirements:string;revision:number}[];rows:Amendment[]}
export type Entries={rows:Entry[];expenses:string|null}
type DeliveryCounts={total:number;done:number;required:number;published:number}
export function deliveryComparison(current:DeliveryCounts,previous:DeliveryCounts,objective:'publication'|'fulfillment'){
 const ratio=(r:DeliveryCounts)=>{
  const [n,d]=objective==='publication'?[r.published,r.required]:[r.done,r.total]
  return Number.isSafeInteger(n)&&Number.isSafeInteger(d)&&d>0&&n>=0&&n<=d?n/d:null
 }
 const a=ratio(current),b=ratio(previous)
 return a===null||b===null?null:(a-b)*100
}
export function toMinor(value:string){
 const match=/^(0|[1-9]\d{0,11})(?:\.(\d{1,2}))?$/.exec(value)
 if(!match)throw Error('Enter a nonnegative rupee amount with at most two decimal places.')
 return (BigInt(match[1])*BigInt(100)+BigInt((match[2]??'').padEnd(2,'0'))).toString()
}
export function rupees(minor:string){
 const n=BigInt(minor),abs=n<BigInt(0)?-n:n
 return (n<BigInt(0)?'-':'')+(abs/BigInt(100))+'.'+String(abs%BigInt(100)).padStart(2,'0')
}
export function indiaDay(now=new Date()){
 return new Date(now.valueOf()+19800000).toISOString().slice(0,10)
}
export function monthRange(previous:boolean,now=new Date()):[string,string]{
 const day=indiaDay(now)
 const first=new Date(day.slice(0,7)+'-01T00:00:00Z')
 if(previous)first.setUTCMonth(first.getUTCMonth()-1)
 const through=new Date(first)
 through.setUTCMonth(first.getUTCMonth()+1,0)
 return [first.toISOString().slice(0,10),through.toISOString().slice(0,10)]
}


export type PeriodValue={label:string;value:number;prior:number|null;change:number|null}
const formatter=new Intl.DateTimeFormat('en-IN',{timeZone:'UTC',day:'numeric',month:'short'})
const percentages=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2,signDisplay:'exceptZero'})
export function changeLabel(row:PeriodValue){
 if(row.prior==null)return 'No prior data'
 if(row.prior===0)return 'From zero'
 if(row.change==null||!Number.isFinite(row.change))return 'Unavailable'
 if(row.change!==0&&Math.abs(row.change)<0.005)return row.change>0?'+<0.01%':'-<0.01%'
 return percentages.format(row.change)+'%'
}
export function comparisonScale(rows:readonly PeriodValue[]){
 return rows.reduce((n,r)=>Math.max(n,r.value,r.prior??0),1)
}
// today is the existing Kolkata calendar day. Avoid browser time zone conversion.
export function periodLabels(today:string,days:number){
 const at=(offset:number)=>formatter.format(Date.parse(today)-offset*86400000)
 const range=(lag:number)=>at(lag+days)+' – '+at(lag+1)
 return {prior:range(days),current:range(0)}
}
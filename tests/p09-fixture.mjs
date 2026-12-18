// Local only. Never exported to persistence, application requests or provider jobs.
export const asOf='2026-12-13'
const collected='2026-12-12T12:00:00Z'
export function fixture(n=150){
 return {account:'fixture-owner',activity:[],balances:[{key:'followers_count',at:collected,collected,value:1250},
 ...Array.from({length:55},(_,i)=>{
  const at=new Date(Date.parse('2026-12-11T18:30:00Z')-86400000*i).toISOString()
  return {key:'followers_count',at,collected:at,value:1249-i}
 })],media:Array.from({length:n},(_,i)=>({id:'fixture'+i,external:String(1000+i),format:'reel',product:'REELS',caption:null,permalink:null,
 published:new Date(Date.parse(collected)-(1+i%26)*86400000).toISOString(),collected,metrics:{reach:100,views:200,saved:0,total_interactions:10}})),
 audience:[{population:'follower',dimension:'country',timeframe:'last_30_days',collected,availability:'available',categories:[{label:'IN',value:30}]}]}
}


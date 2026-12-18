import {periodFacts,type Fact} from './measurements.ts'

export const names:Record<string,string>={
 accounts_engaged:'Accounts engaged',viewers:'Estimated viewers',profile_links_taps:'Profile taps',website_clicks:'Website clicks',
 total_interactions:'Interactions',ig_reels_avg_watch_time:'Average watch time',ig_reels_video_view_total_time:'Total watch time',
 reels_skip_rate:'Skipped in 3 seconds',facebook_views:'Facebook views',crossposted_views:'Combined views',profile_visits:'Profile visits',
 profile_activity:'Profile actions',saved_count:'Saves',like_count:'Likes',shares_count:'Shares',comments_count:'Comments',
 total_views_count:'Total views',reposts_count:'Reposts',FOLLOWER:'Followers',NON_FOLLOWER:'Non-followers',UNKNOWN:'Unclassified'
}
export const display=(s:string)=>names[s]??s.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase())
// Detail snapshots switch on final commit. Newer core totals may already
// be streaming, so date the breakdown from its own retained observations.
export function detailAsOf(facts:Fact[],days:number,today:string){
 let latest=''
 for(const row of facts){
  if(row.group!=='account'||!row.start||!row.end||!row.collected)continue
  const end=Date.parse(row.end),age=Date.parse(row.collected)-end
  if((end+19800000)%86400000!==0||end-Date.parse(row.start)!==days*86400000||!(age>=0&&age<days*86400000))continue
  const date=new Date(end+19800000).toISOString().slice(0,10)
  if(date<=today&&date>latest)latest=date
 }
 return latest||today
}
export function compareFacts(facts:Fact[],days:number,today:string){
 const current=periodFacts(facts,days,0,today),previous=periodFacts(facts,days,days,today)
 const key=(f:Fact)=>[f.key,f.dimension,f.bucket].join('|')
 const lookup=new Map(previous.map(f=>[key(f),f.value]))
 return current.map(f=>{
  const prior=lookup.get(key(f))??null
  const delta=prior==null?null:f.value-prior
  return {...f,prior,delta,change:delta!=null&&prior!=null&&prior>0?100*delta/prior:null}
 })
}
export function onlineGrid(rows:Fact[]){
 const dates=new Map<string,Map<number,number>>()
 for(const f of rows)if(f.group==='native'&&f.key==='online_followers'&&f.end&&f.dimension==='hour'&&f.bucket){
  const index=Number(f.bucket)
  if(!Number.isInteger(index)||index<0||index>23)continue
  const day=new Date(f.end).toISOString().slice(0,10)
  if(!dates.has(day))dates.set(day,new Map())
  dates.get(day)!.set(index,f.value)
 }
 const days=[...dates.keys()].sort()
 const hours=Array.from({length:24},(_,hour)=>{
  const samples=days.flatMap(d=>dates.get(d)!.has(hour)?[dates.get(d)!.get(hour)!]:[])
  return {hour,days:samples.length,average:samples.length?samples.reduce((a,b)=>a+b,0)/samples.length:null}
 })
 const peak=hours.filter(h=>h.average!=null).sort((a,b)=>b.average!-a.average!)[0]
 return {days,dates,hours,peak}
}

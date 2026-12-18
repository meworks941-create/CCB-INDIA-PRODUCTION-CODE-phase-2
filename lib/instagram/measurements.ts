// Private, measured v27 observations. A dimension changes the population, never the total.
export const definitions={
 account:{
  accounts_engaged:'accounts',viewers:'accounts',likes:'actions',comments:'actions',shares:'actions',saves:'actions',replies:'actions',
  reposts:'actions',profile_links_taps:'taps',website_clicks:'clicks',follows_and_unfollows:'followers',
  views:'views',reach:'accounts',total_interactions:'actions'
 },
 profile:{follows_count:'accounts',biography:'characters',name:'present',website:'present'},
 native:{active_follower_count:'followers',online_followers:'followers',viewers:'accounts'},
 audience:{follower_demographics_percentage:'percent',reached_audience_demographics:'accounts',engaged_audience_demographics:'accounts'},
 owned:{reposts:'actions',ig_reels_avg_watch_time:'milliseconds',ig_reels_video_view_total_time:'milliseconds',
  reels_skip_rate:'percent',facebook_views:'views',crossposted_views:'views',profile_visits:'visits',follows:'followers',profile_activity:'actions'},
 node:{like_count:'actions',comments_count:'actions',is_ai_generated:'flag',is_shared_to_feed:'flag',is_comment_enabled:'flag',media_audio_type:'flag'},
 shared:{like_count:'actions',comments_count:'actions',shares_count:'actions',saved_count:'actions',reposts_count:'actions',total_views_count:'views'}
} as const
export type Group=keyof typeof definitions
export type Fact={group:Group;key:string;value:number;ref?:string;format?:string;dimension?:string;bucket?:string;start?:string;end?:string;collected?:string}
export const unit=(group:Group,key:string)=>Object.hasOwn(definitions[group],key)?(definitions[group] as Record<string,string>)[key]:undefined
export function validFact(row:Fact){
 const u=unit(row.group,row.key)
 if(!u||!Number.isFinite(row.value)||row.value<0||row.value>Number.MAX_SAFE_INTEGER)return false
 if(u==='percent')return row.value<=100
 if(u==='present'||u==='flag')return row.value===1||row.value===0
 return u==='milliseconds'||Number.isSafeInteger(row.value)
}
export function scopeFacts(facts:Fact[],page:string){
 const access:Record<string,Group[]>={
  'Overview':['profile','account','owned'],
  'Growth Analytics':['native','account','profile'],'Growth Forecast':['native'],
  'Engagement Analytics':['account','owned','native'],'Audience Intelligence':['audience','native','account'],
  'Audience Quality':['audience','account','native','owned'],'Content Analytics':['owned','node','shared','account'],
  'Posting Intelligence':['native','owned'],'Content Studio':['owned','account','node'],
  'Weekly plan':['account','native','owned'],'Growth & experiments':['account','native','owned'],
  'Potential Market Finder':['audience','account','native','owned'],'Areas to Improve':['native','owned','account','audience'],
  'Goal planner':['native']
 }
 const aliases=new Map<string,string>()
 return facts.filter(f=>access[page]?.includes(f.group)&&
  (f.key!=='online_followers'||['Audience Intelligence','Posting Intelligence'].includes(page))&&
  (page!=='Growth Forecast'||f.key==='active_follower_count')).map(f=>{
   if(f.group!=='shared'||!f.ref)return f
   // Keep foreign provider identifiers out of the page response.
   if(!aliases.has(f.ref))aliases.set(f.ref,'shared-'+aliases.size)
   return {...f,ref:aliases.get(f.ref)}
  })
}
export const day=86400000
export function periodFacts(facts:Fact[],days:number,lag:number,today:string){
 const end=Date.parse(today)-19800000-lag*day
 return facts.filter(f=>f.group==='account'&&Date.parse(f.start??'')===end-days*day&&Date.parse(f.end??'')===end)
}
export function mediaIndex(rows:Fact[],owned:Set<string>){
 const posts=new Map<string,{ref:string;format:string;published:string;shared:boolean;values:Record<string,number>}>()
 for(const f of rows){
  if(!f.ref||!f.end||!f.format||!['shared','owned','node'].includes(f.group)||!validFact(f))continue
  const shared=f.group==='shared'
  if(shared===owned.has(f.ref))continue
  if(!posts.has(f.ref))posts.set(f.ref,{ref:f.ref,format:f.format,published:f.end,shared,values:{}})
  const p=posts.get(f.ref)!
  if(!f.dimension)p.values[f.key]=f.value
 }
 return posts
}

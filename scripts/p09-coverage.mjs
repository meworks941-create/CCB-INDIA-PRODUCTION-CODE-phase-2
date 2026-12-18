// Read-only internal diagnostic. Never emit Graph payloads, URLs, IDs or credentials.
import {internal} from './p09-internal.mjs'
import {UnifiedInstagram} from '../lib/instagram/unified.ts'
import {metaTransport} from '../lib/instagram/transport.ts'
import {identifier, pagination, ProviderError, version, metrics, retrieve} from '../lib/instagram/provider.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import {dashboardInsights} from '../lib/instagram/recommendations.ts'
import {buildDays} from '../lib/instagram/overview.ts'

const env=process.env
const day=86400, now=Math.floor(Date.now()/1000)
const retention=Number(env.INSTAGRAM_RETENTION_DAYS||60)
const counts=items=>Object.fromEntries(Object.entries(Object.groupBy(items,x=>x)).map(([k,v])=>[k,v.length]))
const equal=(a,b)=>a.size===b.size&&[...a.keys()].every(x=>b.has(x))
const safe=e=>e instanceof ProviderError?[e.kind,e.httpStatus,e.providerCode,e.providerSubcode]:
 [typeof e?.code==='string'&&/^[A-Z0-9_]{4,30}$/.test(e.code)?e.code:'guard']

async function projection(slot,id){
 const db=await internal()
 try{
  await db.query('begin read only')
  const {rows}=await db.query(`select creator_participant_id as owner from ccb_private.instagram_accounts
    where creator_participant_id=ccb_private.p09_slot($1) and external_account_id=$2 and state='connected'`,
    ['ccb-demo-creator'+slot,id])
  if(rows.length!==1)throw Error()
  const {inventory,manifest}=await import('./f01-session.mjs')
  const index=inventory.findIndex(x=>x.id===rows[0].owner)
  if(index<0)throw Error()
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[manifest.accounts[index].id])
  const d=(await db.query('select ccb_private.p10_read($1) as data',[rows[0].owner])).rows[0].data
  if(d.state!=='connected'||d.route!=='unified-login')throw Error()
  const today=new Date((now+19800)*1000).toISOString().slice(0,10)
  const dashboard=dashboardInsights(prepare(d),today)
  console.log('Dashboard',Object.keys(dashboard.metrics).filter(key=>dashboard.metrics[key].value!=null),
   'comparisons',dashboard.comparisons.length,'complete days',
   ['views','reach','total_interactions','profile_views','intensity'].map(m=>buildDays(d.balances,m,retention,today).coverage))
  const distinct=new Set(d.balances.filter(x=>x.value!=null).map(x=>[x.key,x.start,x.ending,x.ending?'':x.collected.slice(0,10)].join('|')))
  console.log('Projected',counts([...distinct].map(k=>{
   const [key,start,end]=k.split('|')
   return start&&end?key+'@'+(Date.parse(end)-Date.parse(start))/86400000:key
  })), 'audience',d.audience.length,'hours',d.activity.length,'posts',d.media.length,
  'lifetime',counts(d.media.flatMap(m=>metrics.filter(k=>m.metrics?.[k]!=null))))
  return {stored:new Map(d.media.map(m=>[m.external,m])),
   follows:new Set(d.balances.filter(x=>x.key==='follower_count'&&x.value!=null).map(x=>Date.parse(x.ending)))}
 }finally{await db.query('rollback').catch(()=>{});await db.end()}
}

async function audit(slot){
 const key='INSTAGRAM_TEST_'+slot+'_'
 const id=identifier(env[key+'ACCOUNT_ID']?.trim()),token=env[key+'ACCESS_TOKEN']?.trim()
 if(!token||env.INSTAGRAM_API_VERSION&&env.INSTAGRAM_API_VERSION!==version||
    !Number.isInteger(retention)||retention<1||retention>60)throw Error()
 console.log('Slot',slot,version,retention,'days')
 const {stored,follows}=await projection(slot,id)
 const send=async(url,init)=>{
  const res=await metaTransport(url,{...init,signal:AbortSignal.timeout(20000)})
  if(new URL(url).pathname.endsWith('/debug_token')&&res.ok){
   const data=(await res.clone().json()).data
   console.log('Scopes',data.scopes.filter(s=>/^[a-z_]{1,60}$/.test(s)))
  }
  return res
 }
 const api=new UnifiedInstagram(send,id,env.INSTAGRAM_APP_ID,env.INSTAGRAM_APP_SECRET)
 const profile=await api.identity(token)
 console.log('Verified profile count',profile.mediaCount)
 const get=async(path,params)=>api.request('https://graph.facebook.com/'+version+'/'+path+'?'+new URLSearchParams(params),token)
 const probe=async(label,path,params,summary)=>{
  try{console.log(label,summary(await get(path,params)))}
  catch(e){if(!(e instanceof ProviderError&&['unsupported','permission-denied'].includes(e.kind)))throw e
   console.log(label,...safe(e))}
 }
 const list=async(limit,extra={})=>{
  const rows=new Map(),pages=[],seen=new Set()
  let after
  do{
   const body=await api.graph(token,id+'/media',{fields:'id,media_type,media_product_type,timestamp',limit:String(limit),...extra,...(after?{after}:{})})
   pages.push(body.data.length)
   for(const m of body.data)rows.set(identifier(m.id),m)
   after=pagination(body)
   if(after&&(seen.has(after)||pages.length>=40))throw Error()
   seen.add(after)
  }while(after)
  console.log('limit',limit,Object.keys(extra),pages,'distinct',rows.size)
  return rows
 }
 const all=await list(100)
 const eligible=new Map([...all].filter(([,m])=>Date.parse(m.timestamp)>=(now-retention*day)*1000))
 const dates=[...all.values()].map(m=>Date.parse(m.timestamp)/1000).sort((a,b)=>a-b)
 console.log('UTC range', [dates.at(0),dates.at(-1)].map(x=>x&&new Date(x*1000).toISOString().slice(0,10)),
  'formats',counts([...all.values()].map(m=>m.media_type+'/'+m.media_product_type)),
  'in policy',eligible.size,'matches projected IDs',equal(eligible,stored))
 if(process.argv.includes('--metrics'))return inspectMetrics({id,eligible,probe,slot})
 if(process.argv.includes('--verify')){
  const page=await retrieve(api,token,id,{phase:'daily',anchor:now,historyDays:2},2,retention)
  const rows=page.account.filter(x=>x.key==='follower_count')
  console.log('Incremental follows',rows.length,'new ends',rows.filter(v=>!follows.has(Date.parse(v.end))).length)
  const retained=new Set(),changed=[]
  let cursor={phase:'media',anchor:now,historyDays:2}
  while(cursor?.phase==='media'){
   const batch=await retrieve(api,token,id,cursor,2,retention)
   if(batch.failures.length)throw Error()
   for(const m of batch.media){
    retained.add(m.id)
    for(const k of metrics)if(m.values[k]!==stored.get(m.id)?.metrics?.[k])changed.push(k)
   }
   cursor=batch.next
  }
  console.log('Worker retrieval matches eligible',equal(eligible,retained),'and stored',equal(stored,retained),
   'lifetime differences since sync',counts(changed))
  if(!equal(eligible,retained)||!equal(stored,retained))throw Error()
  return
 }
 if(process.argv.includes('--history')){
  for(const offset of [0,30,60]){
   await probe('historical followers '+offset,id+'/insights',{metric:'active_follower_count',period:'day',metric_type:'time_series',
    since:now-(offset+29)*day,until:now-offset*day},r=>r.data.map(m=>{
     const valid=m.values.filter(v=>v.end_time&&Number.isSafeInteger(v.value))
     return {rows:m.values.length,valid:valid.length,ends:[...new Set(valid.map(v=>v.end_time.slice(11,16)))]}
    }))
  }
  return
 }
 if(process.argv.includes('--compare')){
  const posts=new Map(),pages=[],seen=new Set()
  let after
  do{
   const r=await get(id+'/collaborative_media',{fields:'id,media_type,media_product_type,timestamp',limit:10,...(after?{after}:{})})
   pages.push(r.data.length)
   for(const m of r.data)posts.set(identifier(m.id),m)
   after=pagination(r)
   if(after&&(seen.has(after)||pages.length>=40))throw Error()
   seen.add(after)
  }while(after)
  console.log('collaboration fields',{pages,distinct:posts.size,overlap:[...posts.keys()].filter(k=>all.has(k)).length,
   formats:counts([...posts.values()].map(m=>m.media_type+'/'+m.media_product_type)),
   dated:[...posts.values()].filter(m=>Number.isFinite(Date.parse(m.timestamp))).length,
   inPolicy:[...posts.values()].filter(m=>Date.parse(m.timestamp)>=(now-retention*day)*1000).length})
  await probe('shared counters',id+'/collaborative_media',{fields:'id,like_count,comments_count,saved_count,shares_count,reposts_count,total_views_count',limit:3},
   r=>counts(r.data.flatMap(m=>Object.keys(m))))
  for(const metric of ['active_follower_count','viewers','follower_count']){
   for(const metric_type of ['total_value','time_series']){
    await probe(metric+' '+metric_type,id+'/insights',{metric,period:'day',metric_type,since:now-day*7,until:now},r=>r.data.map(m=>[
     m.values?.length,m.values?.filter(v=>v.value===profile.followers).length,m.total_value?.value===profile.followers
    ]))
   }
  }
  return
 }
 console.log('same as worker',equal(all,await list(5)))
 await probe('expanded',id,{fields:'media.limit(100){id}'},r=>[r.media.data.length,equal(all,new Set(r.media.data.map(m=>m.id))),!!r.media.paging?.next])
 await probe('accepted collaborations',id+'/collaborative_media',{fields:'id,media_type',limit:100},r=>[r.data.length,
   r.data.filter(m=>!all.has(m.id)).length,!!r.paging?.next])
 for(const n of [2,30])await probe('follows '+n,id+'/insights',{metric:'follower_count',period:'day',since:now-n*day,until:now},r=>{
  const rows=r.data[0].values,valid=rows.filter(v=>Number.isSafeInteger(v.value)&&Date.parse(v.end_time)<=now*1000)
  return {rows:rows.length,valid:valid.length,missing:valid.filter(v=>!follows.has(Date.parse(v.end_time))).length,
   agesInDays:valid.map(v=>Math.floor((now*1000-Date.parse(v.end_time))/86400000))}
 })
 if(dates.length){
  const recent=await list(100,{since:String(now-retention*day),until:String(now)})
  const earlier=await list(100,{until:String(dates[0]-1)})
  console.log('since matches retained',equal(recent,eligible),'earlier unseen', [...earlier.keys()].filter(k=>!all.has(k)).length)
 }
 for(const edge of ['stories','live_media'])await probe(edge,id+'/'+edge,{fields:'id',limit:100},r=>[r.data.length,!!r.paging?.next])
 for(const m of all.values())if(m.media_type==='CAROUSEL_ALBUM')
  await probe('children',m.id+'/children',{fields:'id,media_type',limit:100},r=>[counts(r.data.map(x=>x.media_type)),!!r.paging?.next])
}

async function inspectMetrics({id,eligible,probe,slot}){
 const fields=r=>Object.keys(r).sort()
 const availability=r=>r.data.map(m=>[m.name,m.total_value?.value!=null?'total':null,
  m.values?.filter(v=>v.value!=null).length,m.total_value?.breakdowns?.[0]?.results?.length].filter(x=>x!=null).join('/'))
 const end=Math.floor((now+19800)/day)*day-19800
 const range={since:end-7*day,until:end,period:'day',metric_type:'total_value'}
 const check=(metric,options={})=>probe([metric,options.breakdown].filter(Boolean).join(' '),id+'/insights',{...range,metric,...options},availability)
 await probe('profile fields',id,{fields:'id,username,biography,name,website,follows_count,followers_count,media_count'},fields)
 await check('views,reach,total_interactions,profile_views')
 await check('accounts_engaged,likes,comments,shares,saves,replies,profile_links_taps,follows_and_unfollows')
 await check('reposts')
 await check('follows_and_unfollows',{breakdown:'follow_type'})
 await check('reach,views',{breakdown:'follow_type'})
 await check('views,reach,total_interactions,likes,comments,shares,saves',{breakdown:'media_product_type'})
 await check('profile_links_taps',{breakdown:'contact_button_type'})
 await probe('native 30',id+'/insights',{metric:'reach,follower_count',period:'day',since:now-30*day,until:now},availability)
 await probe('online dated samples',id+'/insights',{metric:'online_followers',period:'lifetime',since:now-29*day,until:now},
   r=>r.data.map(m=>[m.values.length,m.values.filter(v=>v.end_time&&Object.keys(v.value??{}).length).length]))
 await check('views,reach,total_interactions,profile_views',{since:end-80*day,until:end-73*day})
 for(const [product,m] of Object.entries(Object.fromEntries([...eligible.values()].map(m=>[m.media_product_type,m])))){
  await probe(product+' metadata',m.id,{fields:'id,like_count,comments_count,shortcode,is_comment_enabled,is_ai_generated,alt_text,media_audio_type,is_shared_to_feed'},fields)
  const media=(metric,opts={})=>probe(product+' '+metric,m.id+'/insights',{metric,...opts},availability)
  await media(metrics.join(','))
  await media('reposts')
  if(product==='REELS'){
   await media('ig_reels_avg_watch_time,ig_reels_video_view_total_time')
   await media('reels_skip_rate')
   await media('crossposted_views')
   await media('facebook_views')
  }else if(product==='FEED'){
   await media('profile_visits,follows')
   await media('profile_activity',{breakdown:'action_type'})
  }
 }
 if(slot==='02'){
  for(const metric of ['website_clicks','content_views','viewers','active_follower_count'])await check(metric)
  await probe('follower percent',id+'/insights',{metric:'follower_demographics_percentage',period:'lifetime',timeframe:'last_30_days',metric_type:'total_value',breakdown:'age'},availability)
  await check('views',{breakdown:'follower_type'})
  await check('reach',{since:end-60*day})
  await probe('follower prior',id+'/insights',{metric:'follower_count',period:'day',since:now-45*day,until:now-35*day},availability)
 }
}
for(const s of ['01','02','03','04'])if(env['INSTAGRAM_TEST_'+s+'_ACCOUNT_ID']&&(!process.argv.includes('--second')||s==='02')){
 try{await audit(s)}catch(e){console.error('Stopped at',s,...safe(e));process.exitCode=1}
}

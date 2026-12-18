import {UnifiedInstagram} from '../lib/instagram/unified.ts'
import {metaTransport} from '../lib/instagram/transport.ts'
import {collect} from '../lib/instagram/collect.ts'
import {internal} from './p09-internal.mjs'
const env=process.env
let db
try{
 db=await internal()
 const anchor=Math.floor(Date.now()/1000)
 for(const slot of ['01','02']){
  const id=env['INSTAGRAM_TEST_'+slot+'_ACCOUNT_ID'],token=env['INSTAGRAM_TEST_'+slot+'_ACCESS_TOKEN']
  if((await db.query("select 1 from ccb_private.instagram_accounts where creator_participant_id=ccb_private.p09_slot($1) and state='connected' and external_account_id=$2",['ccb-demo-creator'+slot,id])).rowCount!==1)throw Error()
  const api=new UnifiedInstagram(async(url,init)=>{
   const response=await metaTransport(url,init)
   if(!response.ok){
    const e=(await response.clone().json()).error
    const q=new URL(url).searchParams.get('metric')
    console.log('Rejected',q,e.code,e.error_subcode,/facebook|crosspost/i.test(e.message+' '+e.error_user_msg))
   }
   if(response.ok&&url.includes('ig_reels_avg_watch_time')){
    for(const m of (await response.clone().json()).data)if(m.name.startsWith('ig_reels_')||m.name==='reels_skip_rate')
     console.log(m.name,typeof m.values?.[0].value,Math.floor(Math.log10(m.values?.[0].value)),/millisecond/i.test(m.description))
   }
   return response
  },id,env.INSTAGRAM_APP_ID,env.INSTAGRAM_APP_SECRET)
  await api.identity(token)
  for(const cursor of [{phase:'media',shared:true},{phase:'activity'},{phase:'media'}]){
   const page=await collect(api,token,id,{...cursor,anchor,historyDays:2},2,60)
   console.log(slot,cursor.phase,page.calls,page.failures.map(f=>f.status),JSON.stringify(page).length,
    Object.entries(Object.groupBy(page.facts,x=>x.key)).map(([k,v])=>k+'='+v.length).join(' '),
    page.facts.filter(x=>x.key==='follows_and_unfollows').map(x=>x.bucket))
  }
 }
}catch(e){console.error('Probe stopped',e.code,e.kind,e.providerCode,e.providerSubcode);process.exitCode=1}
finally{await db?.end()}

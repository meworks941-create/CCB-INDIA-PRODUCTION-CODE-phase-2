'use client'
import {commercialAudience} from '@/lib/release-scope'
import {displayDate} from '@/lib/foundation/display-date'
import {useEffect,useRef,useState} from 'react'
import {Shield,LoaderCircle,Eye,EyeOff} from 'lucide-react'
import {categories,sharingStatus,preferenceVersion,primarySharing,type Category,type AnalyticsPreferences,type SharingSettings} from '@/lib/portfolio-sharing-controls'
import {analyticsSettings,saveAnalytics} from '@/app/social/analytics-preferences'
import {invalidateDirectory,privateChoice} from './internal-sharing'
import {useSocialRefresh} from './use-social-refresh'

function description(data:SharingSettings,choices:AnalyticsPreferences){
 if(data.status==='paused')return 'Sharing is paused. You can still turn off saved categories.'
 if(data.status==='missing_draft')return 'Set up your Creator profile before sharing.'
 if(data.status==='ineligible')return 'Check your Instagram connection and workspace eligibility.'
 if(choices.performance&&data.performanceConflict)return 'Earlier interaction sharing restricts Performance. Turn it off to save Audience separately.'
 if(choices.audience&&data.audienceConflict)return 'Earlier follower sharing restricts Audience. Turn it off to save Performance separately.'
 if(!choices.performance&&!choices.audience)return 'Both categories are private.'
 if(data.status==='expired')return 'Sharing expired. Save to authorize another 30 days.'
 if(categories.some(k=>choices[k]!==data.effective[k]))return 'Save to authorize the selected categories.'
 return data.expires?'Access expires '+displayDate(data.expires)+'. Only available insights appear.':'Only available insights appear.'
}

const readSettings=(workspace:string)=>bounded(analyticsSettings(workspace),25000)
async function bounded<T>(pending:Promise<T>,ms:number){
 let timer:ReturnType<typeof setTimeout>|undefined
 try{
  return await Promise.race([pending,new Promise<never>((_,reject)=>{
   timer=setTimeout(()=>reject(Error('Request timeout')),ms)
  })])
 }finally{clearTimeout(timer)}
}

export function SharingPreferences({workspace,binding=workspace,summary=false,compact=false}:{workspace:string;binding?:string;summary?:boolean;compact?:boolean}){
 const [data,set]=useState<SharingSettings>()
 const [draft,edit]=useState<Partial<AnalyticsPreferences>>({})
 const [message,tell]=useState('')
 const [busy,lock]=useState(false)
 const [withdrawing,mark]=useState<Category[]>([])
 const queued=useRef<Category|null>(null)
 const [unverified,remember]=useState<AnalyticsPreferences|null>(null)
 const [retry,refresh]=useState(0)
 const generation=useRef(0)
 const writing=useRef(false)
 const inflight=useRef<{workspace:string;binding:string;read:ReturnType<typeof analyticsSettings>}|null>(null)
 const confirmed=useRef<SharingSettings|null>(null)
 const failedRead=useRef(false)
 const {version}=useSocialRefresh(workspace,writing,0)
 const session=useRef(0)
 const signedOut=useRef(false)
 useEffect(()=>{
  signedOut.current=false
  const end=()=>{
   session.current++;generation.current++;signedOut.current=true
   queued.current=null;confirmed.current=null;inflight.current=null
   set(undefined);remember(null);edit({});mark([]);lock(false);tell('Sign in again to manage analytics.')
  }
  // A second opt-out is bound to the currently visible form. Never start
  // another mutation from a hidden, abandoned or signed-out document.
  const leave=()=>{
   if(queued.current)tell('The second change was interrupted. Check both switches before retrying.')
   queued.current=null
  }
  const hide=()=>{if(document.hidden)leave()}
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('ccb-directory-change')
  if(channel)channel.onmessage=event=>{if(event.data==='logout')end();else if(!writing.current&&!document.hidden)refresh(n=>n+1)}
  window.addEventListener('ccb:directory-logout',end)
  window.addEventListener('pagehide',leave)
  document.addEventListener('visibilitychange',hide)
  return ()=>{
   session.current++;queued.current=null;writing.current=false;channel?.close()
   window.removeEventListener('ccb:directory-logout',end)
   window.removeEventListener('pagehide',leave)
   document.removeEventListener('visibilitychange',hide)
  }
 },[workspace,binding])
 useEffect(()=>{
  if(busy)return
  let timer:ReturnType<typeof setTimeout>
  const load=async()=>{
   if(writing.current||document.hidden||signedOut.current)return
   const request=++generation.current
   // An offline poll can arrive while the previous server action is still
   // queued. Join that read instead of starting another serialized action.
   let pending=inflight.current
   if(!pending||pending.workspace!==workspace||pending.binding!==binding){
    pending={workspace,binding,read:readSettings(workspace)}
    inflight.current=pending
   }
   const result=await pending.read.catch(()=>null)
   if(inflight.current===pending)inflight.current=null
   if(request!==generation.current||writing.current)return
   if(!result?.ok){failedRead.current=true;set(undefined);tell(result?.message??'Could not check sharing. Reload settings or sign in again.');return}
   if(failedRead.current){failedRead.current=false;remember(null);tell('')}
   const next=result.settings
   privateChoice(binding,next)
   // Once another tab commits a pending addition, a subsequent withdrawal
   // must not be masked by this tab's old draft.
   edit(current=>next.status==='paused'?current:Object.fromEntries(categories.filter(k=>current[k]&&!next.proposed[k]).map(k=>[k,true])))
   set(next)
   schedule(next)
  }
  function schedule(next:SharingSettings){
   clearTimeout(timer)
   const expiry=Date.parse(next.expires??'')
   const wake=Math.min(next.refreshAt,expiry>Date.now()?expiry:Infinity,Date.now()+120000)
   timer=setTimeout(load,Math.max(5000,wake-Date.now()))
  }
  const visibility=()=>{if(document.hidden){generation.current++;inflight.current=null;clearTimeout(timer)}}
  let active=true
  if(confirmed.current){schedule(confirmed.current);confirmed.current=null}
  else queueMicrotask(()=>{if(active)void load()})
  document.addEventListener('visibilitychange',visibility)
  return ()=>{active=false;generation.current++;clearTimeout(timer);document.removeEventListener('visibilitychange',visibility)}
 },[workspace,binding,version,busy,retry])
 const base=data?.proposed
 const choices=base?{performance:draft.performance??base.performance,audience:draft.audience??base.audience}:undefined
 async function persist(remove?:Category){
  if(!data||!choices||writing.current||signedOut.current||document.hidden)return
  if(!remove&&categories.every(k=>!choices[k]&&!data.proposed[k]&&!data.authorized[k])){
   tell('Both categories are private.')
   return
  }
  const owner=session.current
  if(!remove&&data.status==='paused'&&(choices.performance||choices.audience))return
  writing.current=true
  inflight.current=null
  generation.current++
  lock(true);tell('')
  if(remove)mark([remove])
  let snapshot=data
  try{
   do{
    // A switch can withdraw only its own category. Only an explicit Save
    // submits the pair, including an intentional all-off selection.
    const form=new FormData()
    const intent=remove??(choices.performance||choices.audience?'save':'all')
    form.set('intent',intent);form.set('state',snapshot.state);form.set('notice',snapshot.distributionNotice??snapshot.reportedNotice??preferenceVersion);form.set('workspace',workspace)
    if(intent==='save')for(const key of categories)form.set(key,choices[key]?'on':'off')
    const result=await bounded(saveAnalytics(form),25000).catch(()=>null)
    if(owner!==session.current)return
    invalidateDirectory(workspace)
    const latest=await readSettings(workspace).catch(()=>null)
    if(owner!==session.current)return
    if(!latest?.ok){
     failedRead.current=true;remember(snapshot.proposed);set(undefined);tell('Could not verify the change. Reload settings before retrying.');return
    }
    snapshot=latest.settings
    set(snapshot)
    if(!result?.ok){
     edit(current=>Object.fromEntries(categories.filter(k=>current[k]&&!latest.settings.proposed[k]).map(k=>[k,true])))
     tell(result?.message??'Connection interrupted. Check the latest switches before retrying.')
     return
    }
    if(result.revision!==snapshot.revision){edit({});tell('Settings changed elsewhere. Check the latest switches.');return}
    if(!remove){edit({});break}
    const key=remove
    // Keep edits made to the other switch while the server was responding.
    edit(current=>{const next={...current};delete next[key];return next})
    remove=document.hidden?undefined:queued.current??undefined
    queued.current=null
   }while(remove)
   confirmed.current=snapshot
  }finally{if(owner===session.current){queued.current=null;writing.current=false;mark([]);lock(false)}}
 }
 function toggle(key:Category){
  if(!data||!choices||withdrawing.includes(key)||busy&&!withdrawing.length)return
  tell('')
  if(data.proposed[key]&&choices[key]){
   if(!writing.current)return void persist(key)
   // A second opt-out needs the revision returned by the first withdrawal.
   queued.current=key
   mark(current=>[...current,key])
   return
  }
  edit(current=>{
   const next={...current}
   if(choices[key]!==base?.[key])delete next[key]
   else next[key]=!choices[key]
   return next
  })
 }
 if(summary)return <div className="sharing-summary" role="status">
  {data?categories.map((key,i)=><span key={key}>{primarySharing[i].name} · {sharingStatus(data,key)}</span>):
    message?<>{message} <button type="button" className="text-action" onClick={()=>{tell('');refresh(n=>n+1)}}>Retry</button></>:'Checking sharing…'}
 </div>
 return <section className={compact?'cp-sharing consent-card':'panel consent-card'} aria-labelledby="sharing-heading">
  <header className={compact?'sr-only':undefined}><h2 id="sharing-heading"><Shield aria-hidden="true" size={21}/>Analytics sharing</h2></header>
  {!compact&&<p>Share selected insights on cards and profiles with eligible internal {commercialAudience} for 30 days, even without a connection. Totals may include paid activity. Turning off takes effect immediately.</p>}
  <form onSubmit={event=>{event.preventDefault();if(data)void persist();else {tell('');refresh(n=>n+1)}}} aria-busy={busy}>
   <div className="vi-groups">{categories.map((key,index)=>{
    const {name,description}=primarySharing[index]
    const removing=withdrawing.includes(key)
    const enabled=!removing&&(choices?.[key]??unverified?.[key]??false)
    const visible=enabled&&data?.effective[key]&&data.available?.[key]&&!!data.expires&&Date.parse(data.expires)>Date.now()
    return <div key={key} className="vi-category" data-visible={!!visible}>
     <div className="vi-control"><strong>{name}</strong>
      {compact&&<span>{key==='performance'?'Reach, Views, Likes, Comments, Shares, Saves':'Age, Gender, City, Country'}</span>}
      <span className={compact?'sr-only':undefined} id={'description-'+key}>{key==='audience'&&data?.reportedNotice?
       'My Audience lets eligible internal ' + commercialAudience + ', even without a connection, see eligible breakdowns. When Instagram reports only some groups, they may see the largest reported adult age group or country by name. These appear on cards and profiles until your sharing period ends, up to 30 days. You can turn sharing off immediately.':description}</span>
      <small>{compact&&(visible?<Eye size={15}/>:<EyeOff size={15}/>)}{!data?message?'Unverified':'Checking…':removing?'Turning off…':enabled!==data.proposed[key]?(enabled?'On · private':'Off'):compact&&visible?'Sharing eligible insights':sharingStatus(data,key)}</small>
     </div>
     <button type="button" role="switch" disabled={removing||busy&&!withdrawing.length||!data||!enabled&&!data.canSave} aria-checked={enabled}
      aria-label={name} aria-describedby={'description-'+key} onClick={()=>toggle(key)}/>
    </div>
   })}</div>
   {compact&&choices&&(choices.audience||choices.performance)&&<p className="cp-notice">Save to share eligible insights with internal {commercialAudience} for up to 30 days, even without a connection. Turning off takes effect immediately. {choices.performance&&'Totals can include paid activity and take priority over individual interactions. '}{choices.audience&&!data?.distributionNotice&&'Only eligible breakdowns or largest reported age and country labels can appear. Gender is unavailable.'}</p>}
   {data?.distributionNotice&&choices?.audience&&<p className="cp-notice" id="reported-disclosure">
    Saving My Audience shares percentages for all reported follower groups by age, gender, city and country, including small groups, on your full profile with eligible internal Brands. Brands can view these without connecting. Sharing lasts up to 30 days. Turn off My Audience to stop sharing.
   </p>}
   <div className="preference-footer">
    <span role="status">{busy?'Checking preferences…':message||(data&&choices?description(data,choices):'Loading preferences…')}</span>
    <button type="submit" aria-describedby={choices?.audience&&data?.distributionNotice?'reported-disclosure':undefined} className="small-button primary" disabled={busy||(!data?!message:!data.canSave&&!!(choices?.performance||choices?.audience))}>
     {busy&&<LoaderCircle className="animate-spin" size={16} aria-hidden="true"/>}{!data&&message?'Reload settings':'Save Preferences'}</button>
   </div>
  </form>
 </section>
}

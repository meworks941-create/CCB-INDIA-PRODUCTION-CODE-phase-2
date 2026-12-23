'use client'
import {useEffect,useRef,useState} from 'react'
import {Shield,LoaderCircle} from 'lucide-react'
import {categories,preferenceVersion,primarySharing,type Category,type AnalyticsPreferences,type SharingSettings} from '@/lib/portfolio-sharing-controls'
import {analyticsSettings,saveAnalytics} from '@/app/social/analytics-preferences'
import {invalidateDirectory,privateChoice,readPrivateChoice} from './internal-sharing'
import {useSocialRefresh} from './use-social-refresh'

function description(data:SharingSettings,choices:AnalyticsPreferences){
 if(data.status==='paused')return 'Sharing paused. Save for private preview in this tab only.'
 if(data.status==='missing_draft')return 'Set up your Creator profile before sharing.'
 if(data.status==='ineligible')return 'Check your Instagram connection and workspace eligibility.'
 if(choices.performance&&data.performanceConflict)return 'Earlier interaction sharing restricts Performance. Turn it off to save Audience separately.'
 if(choices.audience&&data.audienceConflict)return 'Earlier follower sharing restricts Audience. Turn it off to save Performance separately.'
 if(!choices.performance&&!choices.audience)return 'Both categories are private.'
 if(data.status==='expired')return 'Sharing expired. Save to authorize another 30 days.'
 if(categories.some(k=>choices[k]!==data.effective[k]))return 'Save to authorize the selected categories.'
 return data.expires?'Access expires '+new Date(data.expires).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'})+'. Only available insights appear.':'Only available insights appear.'
}

export function SharingPreferences({workspace,binding}:{workspace:string;binding:string}){
 const [data,set]=useState<SharingSettings>()
 const [draft,edit]=useState<Partial<AnalyticsPreferences>>({})
 const [message,tell]=useState('')
 const [busy,lock]=useState(false)
 const [retry,refresh]=useState(0)
 const generation=useRef(0)
 const writing=useRef(false)
 const inflight=useRef<{workspace:string;binding:string;read:ReturnType<typeof analyticsSettings>}|null>(null)
 const confirmed=useRef<SharingSettings|null>(null)
 const failedRead=useRef(false)
 const {version}=useSocialRefresh(workspace)
 useEffect(()=>{
  if(busy)return
  let timer:ReturnType<typeof setTimeout>
  const load=async()=>{
   if(writing.current||document.hidden)return
   const request=++generation.current
   // An offline poll can arrive while the previous server action is still
   // queued. Join that read instead of starting another serialized action.
   let pending=inflight.current
   if(!pending||pending.workspace!==workspace||pending.binding!==binding){
    pending={workspace,binding,read:analyticsSettings(workspace)}
    inflight.current=pending
   }
   const result=await pending.read.catch(()=>null)
   if(inflight.current===pending)inflight.current=null
   if(request!==generation.current||writing.current)return
   if(!result?.ok){failedRead.current=true;set(undefined);tell(result?.message??'Could not load settings.');return}
   if(failedRead.current){failedRead.current=false;tell('')}
   const next=result.settings
   if(next.status!=='paused')privateChoice(binding,next)
   // Once another tab commits a pending addition, a subsequent withdrawal
   // must not be masked by this tab's old draft.
   edit(current=>next.status==='paused'?current:Object.fromEntries(categories.filter(k=>current[k]&&!next.proposed[k]).map(k=>[k,true])))
   set(next)
   schedule(next)
  }
  function schedule(next:SharingSettings){
   clearTimeout(timer)
   const expiry=Date.parse(next.expires??'')
   const wake=Math.min(next.refreshAt,expiry>Date.now()?expiry:Infinity)
   timer=setTimeout(load,Math.max(5000,wake-Date.now()))
  }
  const visibility=()=>{if(document.hidden){generation.current++;inflight.current=null;clearTimeout(timer)}}
  if(confirmed.current){schedule(confirmed.current);confirmed.current=null}
  else void load()
  document.addEventListener('visibilitychange',visibility)
  return ()=>{generation.current++;clearTimeout(timer);document.removeEventListener('visibilitychange',visibility)}
 },[workspace,binding,version,busy,retry])
 const local=data?.status==='paused'?readPrivateChoice(binding):undefined
 const base=local&&local.revision===data?.revision&&local.draftRevision===data.draftRevision?local:data?.proposed
 const choices=base?{performance:draft.performance??base.performance,audience:draft.audience??base.audience}:undefined
 async function persist(remove?:Category){
  if(!data||!choices||writing.current)return
  if(!remove&&data.status==='paused'){
   if(!privateChoice(binding,data,choices)){tell('Enable session storage to keep a private preview.');return}
   edit({});tell('Private preview saved for 30 minutes in this tab. Nothing was shared.')
   return
  }
  writing.current=true
  inflight.current=null
  generation.current++
  lock(true);tell('')
  const form=new FormData()
  const other=remove==='performance'?'audience':'performance'
  const intent=remove?(data.proposed[other]?remove:'all'):choices.performance||choices.audience?'save':'all'
  form.set('intent',intent);form.set('state',data.state);form.set('notice',preferenceVersion);form.set('workspace',workspace)
  if(intent==='save')for(const key of categories)form.set(key,choices[key]?'on':'off')
  try{
   const result=await saveAnalytics(form).catch(()=>null)
   invalidateDirectory(workspace)
   const latest=await analyticsSettings(workspace).catch(()=>null)
   if(!latest?.ok){
    failedRead.current=true;set(undefined);tell('Could not verify the change. Reload settings before retrying.');return
   }
   confirmed.current=latest.settings
   set(latest.settings)
   if(!result?.ok){
    edit(current=>Object.fromEntries(categories.filter(k=>current[k]&&!latest.settings.proposed[k]).map(k=>[k,true])))
    tell(result?.message??'Connection interrupted. Check the latest switches before retrying.')
    return
   }
   if(result.revision!==latest.settings.revision){edit({});tell('Settings changed elsewhere. Check the latest switches.');return}
   if(remove&&latest.settings.status==='paused')privateChoice(binding,latest.settings,{...latest.settings.proposed,[other]:base?.[other]??false,[remove]:false})
   edit(remove&&draft[other]?{[other]:true}:{})
   tell(remove&&draft[other]?'Access withdrawn. Save to enable the other category.':'')
  }finally{writing.current=false;lock(false)}
 }
 function toggle(key:Category){
  if(!data||!choices||busy)return
  tell('')
  if(data.proposed[key]&&choices[key])return void persist(key)
  edit(current=>{
   const next={...current}
   if(choices[key]!==base?.[key])delete next[key]
   else next[key]=!choices[key]
   return next
  })
 }
 return <section className="panel consent-card" aria-labelledby="sharing-heading">
  <header><h2 id="sharing-heading"><Shield aria-hidden="true" size={21}/>Analytics sharing</h2></header>
  <p>Share selected insights on cards and profiles with eligible internal Brands and Agencies for 30 days, even without a connection. Totals may include paid activity. Turning off takes effect immediately.</p>
  <form onSubmit={event=>{event.preventDefault();if(data)void persist();else {tell('');refresh(n=>n+1)}}} aria-busy={busy}>
   <div className="vi-groups">{categories.map((key,index)=>{
    const {name,description}=primarySharing[index]
    const enabled=choices?.[key]??false
    return <div key={key} className="vi-category">
     <div className="vi-control"><strong>{name}</strong>
      <span id={'description-'+key}>{description}</span>
      <small>{!data?'Checking…':data.effective[key]?'Sharing enabled':data.authorized[key]?'Authorized · inactive':enabled?'On · private':'Off'}</small>
     </div>
     <button type="button" role="switch" disabled={busy||!data||!enabled&&!data.canSave&&data.status!=='paused'} aria-checked={enabled}
      aria-label={name} aria-describedby={'description-'+key} onClick={()=>toggle(key)}/>
    </div>
   })}</div>
   <div className="preference-footer">
    <span role="status">{busy?'Checking preferences…':message||(data&&choices?description(data,choices):'Loading preferences…')}</span>
    <button type="submit" className="small-button primary" disabled={busy||(!data?!message:data.status!=='paused'&&!data.canSave&&!!(choices?.performance||choices?.audience))}>
     {busy&&<LoaderCircle className="animate-spin" size={16} aria-hidden="true"/>}{!data&&message?'Reload settings':'Save Preferences'}</button>
   </div>
  </form>
 </section>
}

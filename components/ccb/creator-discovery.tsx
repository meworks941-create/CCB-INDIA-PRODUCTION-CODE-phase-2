'use client'
import {commercialAudience} from '@/lib/release-scope'
import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {useSearchParams} from 'next/navigation'
import {X,ArrowLeft,Ellipsis,LockKeyhole,Search,UsersRound,MessageSquare,UserPlus} from 'lucide-react'
import type {discoverCreators,previewCreator} from '@/app/commercial/actions'
import {changeRelationship} from '@/app/social/actions'
import {relationshipLabels} from '@/lib/foundation/social-input'
import {relationshipActions} from '@/lib/foundation/social-model'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import type {CreatorProfile} from '@/lib/foundation/creator-directory'
import type {Action} from '@/lib/connections/model'
import {SaveCreator} from './authenticated-shortlists'
import {InviteToCampaign} from './authenticated-invitation'
import {SafetyReportButton} from './authenticated-safety'
import {directoryRenewalDelay,useSocialRefresh} from './use-social-refresh'
import {SharingPreferences} from './sharing-preferences'
import {DirectoryHighlights,DirectoryAnalytics} from './consent-preview'
import {CreatorCard} from './creator-profile'

export type Results=Extract<Awaited<ReturnType<typeof discoverCreators>>,{ok:true}>['value']
type Preview=Extract<Awaited<ReturnType<typeof previewCreator>>,{ok:true}>['value']
const defaults={query:'',category:'',location:'',connected:false,order:'name',offset:0}

// One in-memory response per mounted view. Only background checks for the same
// selection may retain it. Hard invalidation cancels the in-flight generation.
export function useDirectory<T>(workspace:string,body:string){
 const {version,refresh}=useSocialRefresh(workspace,undefined,0)
 const [snapshot,set]=useState<{key:string;result:T}|null>(null)
 const generation=useRef(0)
 const ended=useRef(false)
 const renew=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const labelDeadline=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const deadline=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const [error,fail]=useState('')
 const recovering=useRef(false)
 const active=useRef<AbortController|null>(null)
 const fingerprint=useRef('')
 const lastRead=useRef({key:'',time:0})
 useEffect(()=>{
  if(!body)return
  // useSocialRefresh coalesces the subsequent read. Revoke immediately here.
  const clear=()=>{fingerprint.current='';generation.current++;recovering.current=false;clearTimeout(renew.current);lastRead.current.time=0;clearTimeout(deadline.current);clearTimeout(labelDeadline.current);active.current?.abort();set(null)}
  const revoke=(event:Event)=>{if((event as CustomEvent).detail===workspace){clear();refresh()}}
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('ccb-directory-change')
  const logout=()=>{ended.current=true;clear();fail(body)}
  window.addEventListener('ccb:directory-logout',logout)
  if(channel)channel.onmessage=event=>{if(event.data==='logout')logout();else {clear();refresh()}}
  const focus=()=>{if(!document.hidden)refresh()}
  window.addEventListener('focus',focus)
  const hide=()=>{if(document.hidden)clear()}
  window.addEventListener('ccb:permissions-changed',revoke)
  window.addEventListener('pagehide',clear)
  const restore=(event:PageTransitionEvent)=>{if(event.persisted){clear();refresh()}}
  window.addEventListener('pageshow',restore)
  document.addEventListener('visibilitychange',hide)
  return ()=>{
   channel?.close()
   window.removeEventListener('ccb:directory-logout',logout)
   window.removeEventListener('focus',focus)
   window.removeEventListener('ccb:permissions-changed',revoke)
   window.removeEventListener('pagehide',clear)
   window.removeEventListener('pageshow',restore)
   document.removeEventListener('visibilitychange',hide)
  }
 },[workspace,refresh,body])
 // A slow read must be allowed to finish even if the offline poll fires.
 // Selection changes and hard revocations always abort immediately.
 useEffect(()=>()=>{
  fingerprint.current=''
  generation.current++
  recovering.current=false
  clearTimeout(renew.current)
  lastRead.current.time=0
  clearTimeout(deadline.current);clearTimeout(labelDeadline.current)
  active.current?.abort()
  active.current=null
 },[body,workspace])
 useEffect(()=>{
  if(!body||ended.current||document.hidden||active.current&&!active.current.signal.aborted)return
  if(lastRead.current.key===body&&Date.now()-lastRead.current.time<750)return
  set(old=>old?.key===body?old:null)
  const request=++generation.current
  const controller=new AbortController()
  active.current=controller
  const load=async()=>{
   if(controller.signal.aborted)return
   const started=Date.now(),clock=performance.now()
   // Keep only a previously authorized identity for this exact selection
   // during transport loss. A refusal, account change or logout clears it.
   const interrupted=()=>{
    if(request!==generation.current||document.hidden||ended.current)return
    clearTimeout(renew.current)
    clearTimeout(deadline.current);clearTimeout(labelDeadline.current)
    fingerprint.current=''
    lastRead.current.time=0
    set(old=>{
     if(!old||old.key!==body)return null
     const page=old.result as {rows?:CreatorProfile[];row?:CreatorProfile}|null
     if(!page)return null
     const identity=(row:CreatorProfile)=>({...row,reported:undefined,insights:undefined,reviews:undefined,validUntil:undefined,validForMs:undefined,metrics:[],username:null})
     return {key:body,result:{...old.result,audienceNotice:undefined,publication:null,...(page.rows?{rows:page.rows.map(identity)}:page.row?{row:identity(page.row)}:{})}}
    })
    if(recovering.current){fail(body);return}
    recovering.current=true
    fail('')
    renew.current=setTimeout(refresh,2000)
   }
   const timeout=setTimeout(()=>{controller.abort();interrupted()},30_000)
   const stop=()=>clearTimeout(timeout)
   controller.signal.addEventListener('abort',stop,{once:true})
   try{
    const response=await fetch('/social/creators',{method:'POST',headers:{'Content-Type':'application/json'},
     body,cache:'no-store',signal:controller.signal})
    if(controller.signal.aborted||document.hidden||generation.current!==request)return
    if(response.status===503||response.status===504){interrupted();return}
    if(!response.ok){
     fingerprint.current=''
     clearTimeout(renew.current)
     clearTimeout(deadline.current);clearTimeout(labelDeadline.current)
     set(null);fail(body)
     return
    }
    const result:T=await response.json()
    if(controller.signal.aborted||document.hidden||generation.current!==request)return
    if(Date.now()-started>=30000){interrupted();return}
    recovering.current=false
    lastRead.current={key:body,time:started}
    clearTimeout(deadline.current);clearTimeout(labelDeadline.current)
    clearTimeout(renew.current)
    const page=result as {row?:CreatorProfile;rows?:CreatorProfile[];audienceNotice?:{validForMs:number}}|null
    const visible=page?.rows??(page?.row?[page.row]:[])
    // Bound SQL lifetime from the browser's request start, independently
    // of differences between the device, server and database clocks.
    const expires=Math.min(started+30000,started+(page?.audienceNotice?.validForMs??30000),...visible.filter(r=>r.insights).map(r=>
     r.validForMs===undefined?r.validUntil??0:started+r.validForMs))
    const remaining=expires-Date.now()
    if(!(remaining>0)){
     // Expired in transit. Throw away all measurements, preserving the
     // freshly authorized identities until the next read.
     if(page)delete page.audienceNotice
     for(const row of visible){delete row.reported;delete row.insights;delete row.reviews;delete row.validUntil;delete row.validForMs}
    }
    // One expiry timer for this page, independent of performance. A renewed
    // response can reuse the same rendered rows, so use its fresh deadlines
    // even when the fingerprint ignores lifetime changes.
    const elapsed=()=>Math.max(performance.now()-clock,Date.now()-started)
    const limits=new Map<string,number>()
    for(const row of visible){
     if(!row.reported)continue
     const ms=row.reported.validForMs
     if(!(Number.isFinite(ms)&&ms>elapsed()&&ms<=30000))delete row.reported
     else limits.set(row.participant_id,ms)
    }
    const scheduleLabels=()=>{
     if(!limits.size)return
     labelDeadline.current=setTimeout(()=>{
      const age=elapsed()
      for(const [id,ms] of limits)if(age>=ms)limits.delete(id)
      fingerprint.current=''
      set(old=>{
       if(!old||old.key!==body)return old
       const current=old.result as {row?:CreatorProfile;rows?:CreatorProfile[]}|null
       if(!current)return old
       const strip=(row:CreatorProfile)=>row.reported&&!limits.has(row.participant_id)?{...row,reported:undefined}:row
       return {key:body,result:{...old.result,...(current.rows?{rows:current.rows.map(strip)}:current.row?{row:strip(current.row)}:{})}}
      })
      scheduleLabels()
     },Math.max(1,Math.ceil(Math.min(...limits.values())-elapsed())))
    }
    scheduleLabels()
    // Begin the regular recheck early enough for a slow connection. Preserve
    // identity on measurement expiry, but evict everything on access changes.
    const delay=directoryRenewalDelay(remaining,Date.now()-started)
    const timeLimited=limits.size>0||!!page?.audienceNotice||visible.some(row=>row.insights||row.reviews?.length)
    if(delay!==null&&timeLimited)renew.current=setTimeout(refresh,delay)
    // The approval clock is independent of rendering. A fresh response with
    // unchanged fields may reset the deadline without rebuilding any cards.
    const signature=JSON.stringify(result,(key,value)=>key==='validUntil'||key==='validForMs'?undefined:value)
    deadline.current=setTimeout(()=>{
     if(timeLimited)fingerprint.current=''
     lastRead.current.time=0
     set(old=>{
      if(!old||old.key!==body||!timeLimited)return old
      const identity=(row:CreatorProfile)=>({...row,reported:undefined,insights:undefined,reviews:undefined,validUntil:undefined,validForMs:undefined})
      return {key:body,result:{...result,audienceNotice:undefined,...(page?.rows?{rows:page.rows.map(identity)}:page?.row?{row:identity(page.row)}:{})}}
     })
     refresh()
    },remaining>0?remaining:Math.max(1,started+30000-Date.now()))
    fail('')
    const same=fingerprint.current===signature
    fingerprint.current=signature
    set(old=>controller.signal.aborted||document.hidden||generation.current!==request?null:
     old?.key===body&&same?old:{key:body,result})
   }catch(error){
    if(!controller.signal.aborted&&generation.current===request){
     if(error instanceof TypeError){interrupted();return}
     fingerprint.current=''
     clearTimeout(renew.current)
     clearTimeout(deadline.current);clearTimeout(labelDeadline.current)
     set(null)
     fail(body)
    }
   }
   finally{
    stop()
    controller.signal.removeEventListener('abort',stop)
    if(active.current===controller)active.current=null
   }
  }
  queueMicrotask(load)
 },[body,version,refresh])
 return {data:snapshot?.key===body?snapshot.result:undefined,failed:!!body&&error===body,
  retry:(retain:unknown=false)=>{lastRead.current.time=0;active.current?.abort();fail('');if(!error&&retain!==true)set(null);refresh()}}
}

function Loading(){
 return <div className="creator-grid" role="status" aria-label="Loading creators">
  <span className="sr-only">Loading creators</span>
  {[0,1].map(i=><div className="creator-skeleton" key={i} aria-hidden><i/><span/><span/></div>)}
 </div>
}
function DirectoryState({title,children,retry}:{title:string;children?:React.ReactNode;retry?:()=>void}){
 return <div className="creator-empty" role="status">
  <UsersRound aria-hidden size={30}/><h2>{title}</h2>{children&&<p>{children}</p>}
  {retry&&<button className="small-button" onClick={retry}>Try again</button>}
 </div>
}

function ProfileActions({row,workspace,reload}:{row:CreatorProfile;workspace:string;reload:()=>void}){
 const [busy,lock]=useState(false),[notice,tell]=useState('')
 const pending=useRef<{key:string;id:string}|null>(null)
 const href=(page:string)=>workspaceHref(workspace,page)
 async function act(action:Action){
  if(busy)return
  if(action!=='request'&&action!=='accept'&&!window.confirm(relationshipLabels[action]+'?'))return
  const key=JSON.stringify([row.participant_id,row.revision,action])
  if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()}
  lock(true)
  try{
   const result=await changeRelationship(workspace,row.participant_id,action,row.revision,pending.current.id)
   if(result.ok){pending.current=null;reload()}
   else tell(result.message)
  }catch{tell('Connection interrupted. Retry to check the same operation.')}
  finally{lock(false)}
 }
 return <div className="creator-actions">
  {row.can_message&&<a className="small-button primary" href={href('Messages')+'&relationship='+row.relationship_id}><MessageSquare size={15}/>Message</a>}
  {relationshipActions(row,workspace).filter(a=>a!=='remove'&&a!=='block').map(a=>
   <button key={a} className={'small-button '+(a==='decline'?'':'primary')} disabled={busy} onClick={()=>void act(a)}>{a==='request'&&<UserPlus size={16}/>}{relationshipLabels[a]}</button>)}
  <SaveCreator workspace={workspace} creator={row.participant_id}/>
  <details onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
   <summary className="small-button" aria-label="More actions" title="More actions"><Ellipsis size={18}/></summary>
   <div className="campaign-card-actions">
    <a className="small-button" href={href('Creator Evaluation')+'&evaluate='+row.participant_id}>Evaluate creator</a>
    <InviteToCampaign workspace={workspace} creator={row.participant_id}/>
    <SafetyReportButton workspace={workspace} target={{kind:'profile',party:{side:'creator',id:row.participant_id}}} title="profile"/>
    {relationshipActions(row,workspace).filter(a=>a==='remove'||a==='block').map(a=>
     <button key={a} className="small-button" data-tone="danger" disabled={busy} onClick={()=>void act(a)}>{relationshipLabels[a]}</button>)}
   </div>
  </details>
  {notice&&<p role="status">{notice}</p>}
 </div>
}
export function CreatorPopup({target,workspace,binding,close,onChange}:{
 target:string;workspace:string;binding:string;close:()=>void;onChange?:()=>void
}){
 const dialog=useRef<HTMLDialogElement>(null)
 const {data,failed,retry}=useDirectory<Results>(workspace,JSON.stringify({workspace,binding,target}))
 const profile=data?.state==='profile'&&data.row?.participant_id===target?data:null
 const row=profile?.row
 useEffect(()=>{
  const el=dialog.current!
  const opener=document.activeElement
  const previous=document.documentElement.style.overflow
  document.documentElement.style.overflow='hidden'
  el.showModal()
  el.querySelector('button')?.focus({preventScroll:true})
  return ()=>{
   el.close()
   document.documentElement.style.overflow=previous
   if(opener instanceof HTMLElement&&opener.isConnected)opener.focus({preventScroll:true})
  }
 },[])
 return <dialog className="cp-popup creator-directory" aria-label="Creator profile" ref={dialog}
  onCancel={event=>{event.preventDefault();close()}}
  onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <div className="cp-scroll">
   <div className="cp-close"><strong>Creator profile</strong><button type="button" aria-label="Close creator profile" onClick={close}><X size={21}/></button></div>
   {failed&&<DirectoryState title="Unable to check profile access" retry={retry}/>}
   {row?<DirectoryAnalytics key={target} profile={{row,publication:profile?.publication??null,omitEmptyAnalytics:true,
    actions:<ProfileActions row={row} workspace={workspace} reload={()=>{retry(true);onChange?.()}}/>}}/>:
    !failed&&(data?<DirectoryState title="Profile unavailable"/>:<div role="status" className="cp-loading">Loading profile…</div>)}
  </div>
 </dialog>
}
export function CreatorDiscovery({workspace,binding}:{workspace:string;binding:string}){
 const params=useSearchParams()
 const target=params.get('creator')??undefined
 const [filters,change]=useState(()=>({...defaults,query:params.get('term')??'',category:params.get('category')??'',
  location:params.get('location')??'',connected:params.get('connected')==='1',order:params.get('order')??'name',offset:Number(params.get('offset')??0)}))
 const {query,category,location,connected,order,offset}=filters
 const [{term,start},commit]=useState({term:query,start:offset})
 useEffect(()=>{
  if(query===term&&start===offset)return
  const timer=setTimeout(()=>commit({term:query,start:offset}),query!==term&&query?240:0)
  return ()=>clearTimeout(timer)
 },[query,term,start,offset])
 const {data,failed,retry}=useDirectory<Results>(workspace,JSON.stringify({workspace,binding,...filters,query:term,offset:query===term?offset:start}))
 const page=data?.state==='ready'?data:null
 const choices=page??{categories:[],locations:[]}
 useEffect(()=>{
  if(page&&query===term&&!target&&offset&&offset>=page.total)change(old=>({...old,offset:0}))
 },[page,target,offset,query,term])
 const set=(value:Partial<typeof defaults>)=>change(old=>({...old,offset:0,...value}))
 const root=useRef<HTMLElement>(null)
 const focus=useRef(false)
 useEffect(()=>{
  if(focus.current&&!target){root.current?.focus({preventScroll:true});if(root.current&&root.current.getBoundingClientRect().top<70)root.current.scrollIntoView({block:'start'})}
  focus.current=true
 },[offset])
 const open=useCallback((id?:string)=>{
  const url=new URL(window.location.href)
  for(const key of ['creator','term','category','location','connected','order','offset'])url.searchParams.delete(key)
  if(id){
   url.searchParams.set('creator',id)
   if(query)url.searchParams.set('term',query)
   if(location)url.searchParams.set('location',location)
   if(category)url.searchParams.set('category',category)
   if(connected)url.searchParams.set('connected','1')
   if(order!=='name')url.searchParams.set('order',order)
   if(offset)url.searchParams.set('offset',String(offset))
  }
  if(id)window.history.pushState(null,'',url)
  else window.history.replaceState(null,'',url)
 },[query,category,location,connected,order,offset])
 const cards=useMemo(()=>page?.rows.map(r=><CreatorCard key={r.participant_id} row={r} open={()=>open(r.participant_id)}>{r.insights&&<DirectoryHighlights data={r.insights}/>}</CreatorCard>),[page,open])
 const status=failed&&!data?<DirectoryState title="Unable to check profile access" retry={retry}>Check your connection and try again.</DirectoryState>:
  !data?<Loading/>:null
 const options=(list:string[],current:string)=>[...new Set([...list,current])].filter(Boolean).map(v=><option key={v}>{v}</option>)
 return <section className="creator-directory" ref={root} tabIndex={-1} aria-label={target?'Creator profile':'Discover creators'}>
  {failed&&data&&<p role="status">Unable to refresh. <button type="button" className="text-action" onClick={retry}>Retry</button></p>}
  {target&&<CreatorPopup key={target} target={target} workspace={workspace} binding={binding} close={()=>open()} onChange={()=>retry(true)}/>}
   <div className="creator-filters">
    <label><Search size={18}/><input type="search" className="form-control" maxLength={120} aria-label="Search creators" placeholder="Search name, category or location" value={query} onChange={e=>set({query:e.target.value})}/></label>
    <select className="form-control" aria-label="Category" value={category} onChange={e=>set({category:e.target.value})}><option value="">All categories</option>{options(choices.categories,category)}</select>
    <select className="form-control" aria-label="Location" value={location} onChange={e=>set({location:e.target.value})}><option value="">All locations</option>{options(choices.locations,location)}</select>
    <select className="form-control" aria-label="Sort creators" value={order} onChange={e=>set({order:e.target.value})}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="connected">Connections first</option></select>
   </div>
   <div className="creator-tools"><label><input type="checkbox" checked={connected} onChange={e=>set({connected:e.target.checked})}/> Connections only</label>
    {(query||category||location||connected||order!=='name')&&<button className="text-action" onClick={()=>change(defaults)}>Clear filters</button>}
    <span role="status">{query!==term?'Searching…':page&&page.total+' '+(page.total===1?'result':'results')}</span></div>
   {status??(page?.rows.length?<div className="creator-grid">{cards}</div>:
    <DirectoryState title="No matching creators">Try a different name or broaden your filters.</DirectoryState>)}
   {page&&page.total>20&&<nav className="creator-tools" aria-label="Matching profiles"><button className="small-button" disabled={!offset} onClick={()=>set({offset:offset-20})}>Previous</button>
    {offset/20+1} of {Math.ceil(page.total/20)}
    <button className="small-button" disabled={!page.more} onClick={()=>set({offset:offset+20})}>Next</button></nav>}
 </section>
}

export function BrandPreview({workspace,binding}:{workspace:string;binding:string}){
 // Preserve only the requested surface across reloads. Always reauthorize it.
 const full=useSearchParams().get('surface')==='profile'
 const show=useCallback((profile:boolean)=>{
  const url=new URL(window.location.href)
  if(profile)url.searchParams.set('surface','profile')
  else url.searchParams.delete('surface')
  window.history.replaceState(null,'',url)
 },[])
 const {data,failed,retry}=useDirectory<Preview>(workspace,JSON.stringify({workspace,binding,preview:true,surface:full?'profile':'card'}))
 const tile=useMemo(()=>!full&&data?<CreatorCard row={data.row} open={()=>show(true)}>{data.row.insights&&<DirectoryHighlights privateOnly={data.privateOnly} data={data.row.insights}/>}</CreatorCard>:null,[full,data,show])
 if(failed&&!data)return <DirectoryState title="Preview unavailable" retry={retry}/>
 if(data===undefined)return <Loading/>
 if(!data)return <DirectoryState title="Your profile isn’t listed">Discovery requires an eligible professional profile with an active Instagram connection.</DirectoryState>
 const {row,publication}=data
 const profile={row,publication,ownerPreview:true,actions:<button className="small-button" onClick={()=>show(false)}><ArrowLeft size={15}/>Discovery card</button>}
 return <div className="creator-directory owner-preview">
  {failed&&<p role="status">Unable to refresh. <button type="button" className="text-action" onClick={retry}>Retry</button></p>}
  <div className="preview-caption">
   <span><LockKeyhole size={15}/>{data.privateOnly?'Recipient analytics unavailable':'What eligible ' + commercialAudience + ' can see'}</span>
   {data.sharing&&<a className="text-action" href={workspaceHref(workspace,'Sharing')}>Manage Analytics →</a>}
  </div>
  {data.sharing&&(!failed&&!data.privateOnly&&data.audienceNotice&&!row.insights?.audience.length?
   <div className="sharing-summary items-baseline" role="status">
    <span>My Performance · {data.audienceNotice.performanceStatus}</span>
    <span>{row.reported
     ? 'Audience highlights are shared. Full distributions are unavailable.'
     : 'Audience sharing is on. No audience breakdown currently qualifies for this profile.'}
     {data.audienceNotice.canExplore&&<> <a className="text-action" href={workspaceHref(workspace,'Audience Intelligence')}>Audience Intelligence →</a></>}
    </span>
   </div>:<SharingPreferences workspace={workspace} binding={binding} summary/>)}
  {full?<DirectoryAnalytics privateOnly={data.privateOnly} profile={profile}/>:
   <div className="preview-tile">{tile}</div>}
  {data.privateOnly&&row.insights?.performance.length ? <p className="measure-note">Instagram totals may include paid activity.</p>:null}
 </div>
}

'use client'
import {useEffect,useMemo,useState,type FormEvent} from 'react'
import {useSocialRefresh} from './use-social-refresh'
import {syncInstagram,beginInstagram,changeInstagram,instagramPage,saveTool} from '@/app/instagram/actions'
import {prepare,type WorkspaceData,type Connected,type Draft} from '@/lib/instagram/prepare'
import type {Period} from '@/lib/growth/contracts'
import {PrivateInsights,ReportEvidence} from './private-insights'
import {CreatorDashboard} from './creator-dashboard'
import {InstagramData,useInstagram} from './instagram-context'
import {MeasurementHistory} from './measurement-history'
import {GrowthIntelligence} from './growth-intelligence'
import {GrowthForecast} from './growth-forecast'
import {AudienceIntelligence} from './audience-intelligence'
import {AudienceQuality} from './audience-quality'
import {EngagementIntelligence} from './engagement-intelligence'
import {ContentIntelligence} from './content-intelligence'
import {PublishingIntelligence} from './publishing-intelligence'
import {creatorCalendar} from '@/app/commercial/actions'
import {generatePlan} from '@/lib/growth-planner/planner'
import {plannerCalendar} from '@/lib/growth-planner/constraints'
import {schedulePlan} from '@/lib/growth-planner/schedule'
import {prepareForecast} from '@/lib/growth-forecasting/engine'
import {localDateAt,localDateTimeToInstant} from '@/lib/collaborations/scheduling'
import {followerHistory} from '@/lib/instagram/observation-history'
import {goalProgress} from '@/lib/growth-planner/calculations'
import {kolkataToday} from './insight-kit'
import {emptyActionState,reconcileActions,prioritizeActions} from '@/lib/action-center/engine'
import {defaultActionPreferences,notificationCategories} from '@/lib/action-center/settings'
import {compareAssignments,plannerEvidence,dashboardInsights} from '@/lib/instagram/recommendations'

const views={'Growth Analytics':GrowthIntelligence,'Growth Forecast':GrowthForecast,'Audience Intelligence':AudienceIntelligence,
 'Audience Quality':AudienceQuality,'Engagement Analytics':EngagementIntelligence,'Content Analytics':ContentIntelligence,'Posting Intelligence':PublishingIntelligence}
const studio=['Content Studio','Content Calendar','Drafts']
const plans=['Notifications','Growth & experiments','Weekly plan','Goal planner','Experiment lab']
export const instagramViews=['Overview','Settings','Potential Market Finder','Areas to Improve','Reports','Reports & portfolio',...Object.keys(views),...studio,...plans]
type Save=(cmd:string,fields:Record<string,string>,id?:string,revision?:number)=>Promise<boolean>
type Props={workspace:string;page:string;onNavigate:(page:string)=>void}
export function InstagramWorkspace({workspace,page,onNavigate}:Props){
 const [data,setData]=useState<WorkspaceData|null>(null),[configured,setConfigured]=useState(false),[revision,refresh]=useState(0)
 const [internal,setInternal]=useState(false),[syncing,setSyncing]=useState(false)
 const [notice,message]=useState(''),[pending,busy]=useState(false),[period,changePeriod]=useState<Period>(30)
 const {version:invalidation}=useSocialRefresh(workspace)
 const monitoring=data?.state==='connected'&&(data.sync==='running'||data.sync==='retry-scheduled')
 const prepared=useMemo(()=>data?.state==='connected'?prepare(data):null,[data])
 const reload=()=>refresh(n=>n+1)
 useEffect(()=>{
  let live=true,request=0
  const load=()=>{
   const current=++request
   return instagramPage(workspace,page).then(r=>{
   if(!live||request!==current)return
   if(r.ok){setData(r.value.data);setConfigured(r.value.configured);setInternal(r.value.internal)}
   else{setData(null);message(r.message)}
  }).catch(()=>{if(live&&request===current){setData(null);message('Unable to load Instagram settings.')}})
  }
  void load()
  const focus=()=>{setData(null);void load()}
  window.addEventListener('focus',focus)
  return ()=>{live=false;window.removeEventListener('focus',focus)}
 },[workspace,page,revision])
 useEffect(()=>{
  if(!monitoring)return
  const timer=setTimeout(reload,5000)
  return ()=>clearTimeout(timer)
 },[monitoring,data])
 useEffect(()=>{
  // A private wake-up carries no job data. Re-read only while a job is outstanding.
  if(invalidation&&monitoring)refresh(n=>n+1)
 },[invalidation,monitoring])
 const save:Save=async(cmd,fields,id=crypto.randomUUID(),rev=0)=>{
  if(!data||pending)return false
  busy(true)
  try{
   const response=await saveTool(workspace,cmd,id,rev,{...fields,account:data.state==='connected'?data.account:''},crypto.randomUUID())
   message(response.ok?'Saved to your workspace.':response.message)
   reload()
   return response.ok
  }catch{message('Unable to save changes.');return false}finally{busy(false)}
 }
 const runSync=async()=>{
  if(syncing||pending)return
  setSyncing(true);message('')
  try{
   const result=await syncInstagram(workspace)
   message(result.ok?(result.value.startsWith('Sync in progress')?'':result.value):result.message)
   reload()
  }catch{message('Instagram sync was interrupted. Please retry.')}finally{setSyncing(false)}
 }
 const connection=async(cmd:'connect'|'sync'|'disconnect'|'erase')=>{
  if(cmd==='erase'&&!confirm('Disconnect and erase imported Instagram analytics and media details? This also clears growth baselines. Private drafts, agreements and identity references remain. This cannot be undone.'))return
  if(cmd==='disconnect'&&!confirm('Disconnect Instagram and stop future synchronization?'))return
  busy(true)
  try{
   if(cmd==='connect'){
    const r=await beginInstagram(workspace)
    if(r.ok)window.location.assign(r.value)
    else message(r.message)
   }else if(data?.connection){
    const r=await changeInstagram(workspace,data.connection,cmd)
    message(r.ok?cmd==='sync'?'Sync queued. Refresh to check progress.':'Instagram disconnected.':r.message)
    setData(null);reload()
   }
  }catch{message('Unable to update connection.')}finally{busy(false)}
 }
 const Active=views[page as keyof typeof views]
 const syncPanel=<section className="panel studio-sync" aria-label="Instagram connection"><div className="panel-head intelligence-panel-head"><div>
 <h2 className="panel-title">{data?.state==='connected'?'Instagram · @'+data.username:'Instagram insights'}</h2>
 <p className="panel-description" aria-live="polite">{!data?notice||'Loading account…':syncing?'Checking the assigned account and retrieving available insights…':data.state==='connected'?
  (data.lastSync?'Updated '+new Date(data.lastSync).toLocaleString('en-IN')+(Date.now()-Date.parse(data.lastSync)>86400000?' · Stale':''):'Awaiting first sync')+' · '+
  (data.sync==='running'?'Sync in progress':data.sync==='complete'?'Sync complete':data.sync==='partial'?'Partial data · some insights were unavailable':data.sync==='retry-scheduled'?'Retry scheduled · try syncing again later':data.sync==='terminal-failure'?'Sync failed · retry':'Pending')+
  (data.progress?' · '+data.progress.records+' account and media entries · '+data.progress.calls+' requests':''):
  (data.state==='expired'?'Authorization expired. ':'')+'Sync your assigned professional account for read-only insights.'}</p>
 {data?.progress?.error&&['invalid','expired'].includes(data.progress.error)&&<p role="status">Instagram authorization is invalid or expired. Replace the server token and retry.</p>}
 {data?.progress?.error==='rate-limited'&&<p role="status">Instagram is limiting requests. Wait a few minutes before retrying.</p>}
 {data?.progress?.error==='permission-denied'&&<p role="status">Some Instagram permissions are missing. Update the authorized token and retry.</p>}
 {data&&internal&&!configured&&!notice&&<p className="panel-description">Instagram configuration required. Add the assigned account ID and access token to .env.local and restart the server.</p>}
 </div><div className="campaign-card-actions">
 {internal&&<button disabled={pending||syncing} aria-busy={syncing} className="small-button primary" onClick={runSync}>{syncing?'Checking Instagram…':'Sync Instagram Data'}</button>}
 {!internal&&configured&&<button className="small-button primary" disabled={pending||!data} onClick={()=>connection('connect')}>{data?.connection?'Reconnect':'Connect Instagram'}</button>}
 {data?.connection&&<button disabled={pending||syncing} className="small-button" onClick={()=>connection('disconnect')}>Disconnect</button>}
 {page==='Settings'&&data?.connection&&<button className="small-button" disabled={pending||syncing} onClick={()=>connection('erase')}>Erase imported data</button>}
 <button className="small-button" onClick={reload}>Refresh</button></div></div>
 {notice&&data&&<p role="status">{notice}</p>}
 {page==='Settings'?<div className="studio-consent">
  <h3>Instagram data & privacy</h3>
  <p>Sync reads your professional profile, post details and available insights for private reports and recommendations. CCB does not store your photos or videos.</p>
  <p>Disconnect stops future syncs. Erasing imported data also removes imported analytics, media details and growth baselines. Private drafts and agreements remain.</p>
  <p>Manage disclosure separately. Commercial Instagram sharing is paused. For access or deletion requests beyond imported data, contact the internal account administrator.</p>
  <button className="small-button" onClick={()=>onNavigate('Sharing')}>Review sharing preferences</button>
 </div>:<button className="text-action" onClick={()=>onNavigate('Settings')}>Connection & privacy settings</button>}
 </section>

 return <InstagramData.Provider value={prepared}>
 {page==='Overview'?<CreatorDashboard authenticated onNavigate={onNavigate} sync={syncPanel}/>:syncPanel}
 {data&&studio.includes(page)&&<Studio calendar={page==='Content Calendar'} drafts={data.drafts} save={save} busy={pending}/>}
 {data?.state==='connected'&&<>
 {['Growth Analytics','Goal planner','Areas to Improve'].includes(page)&&<MeasurementHistory key={data.account+data.generation} data={data}/>}
 {prepared&&['Potential Market Finder','Areas to Improve'].includes(page)&&<PrivateInsights key={workspace+page} navigate={onNavigate} workspace={workspace} page={page} data={data} prepared={prepared} save={save}/>}
 {['Reports','Reports & portfolio'].includes(page)&&<ReportEvidence data={data} workspace={workspace} save={save}/>}
 {Active===AudienceIntelligence?<AudienceIntelligence countries={data.preferences?.countries} persist={next=>save('countries',{values:JSON.stringify(next)},data.account,data.preferences?.revision??0)}/>:Active===PublishingIntelligence?<PublishingIntelligence period={period} onPeriod={changePeriod} persist={prefs=>save('preferences',{schedule:JSON.stringify(prefs),weekly:String(prefs.postsPerWeek),objective:prefs.objective==='reach'?'reach':prefs.objective==='views'?'views':'interactions'},data.account,data.preferences?.revision??0)}/>:Active&&<Active period={period} onPeriod={changePeriod}/>}
 {plans.includes(page)&&<GrowthTools data={data} page={page} workspace={workspace} save={save}/>}
 {['Content Studio','Weekly plan'].includes(page)&&<section className="panel"><h2 className="panel-title">Weekly content target</h2>
 <form key={data.preferences?.revision??0} className="toolkit-form-grid" onSubmit={e=>save('preferences',fields(e),data.account,data.preferences?.revision??0)}>
 <label>Posts per week<input required name="weekly" type="number" min="0" max="70" defaultValue={data.preferences?.weekly}/></label>
 <label>Objective<select name="objective" defaultValue={data.preferences?.objective}>{['views','reach','interactions'].map(v=><option key={v}>{v}</option>)}</select></label>
 <button className="small-button" disabled={pending}>Save preferences</button></form></section>}
 {['Content Analytics','Overview'].includes(page)&&<section className="panel"><h2 className="panel-title">Instagram content · latest lifetime observations</h2>
 <div className="table-wrap"><table className="data-table"><thead><tr><th>Published</th><th>Format</th><th>Views</th><th>Reach</th><th>Interactions</th>{page==='Content Analytics'&&<th>Creator labels</th>}</tr></thead>
 <tbody>{data.media.map(m=><tr key={m.id}><td>{new Date(m.published).toLocaleDateString('en-IN')}</td><td>{m.format}</td>
 {['views','reach','total_interactions'].map(k=><td key={k}>{m.metrics?.[k]??'Unavailable'}</td>)}{page==='Content Analytics'&&<td><details><summary>{m.category??'Add labels'}</summary><form onSubmit={e=>save('classify',fields(e),m.id,m.classificationRevision)}><label>Category<input name="category" maxLength={80} defaultValue={m.category??''}/></label><label>Tags separated by commas<input name="tags" maxLength={240} defaultValue={m.tags?.join(', ')}/></label><button className="small-button">Save labels</button></form></details></td>}</tr>)}</tbody></table></div>
 {!data.media.length&&<p>No eligible media observations yet.</p>}</section>}
 </>}
 </InstagramData.Provider>
}

function fields(event:FormEvent<HTMLFormElement>){
 event.preventDefault()
 return Object.fromEntries(Array.from(new FormData(event.currentTarget),([key,value])=>[key,String(value)]))
}
function Studio({calendar,drafts,save,busy}:{calendar:boolean;drafts:Draft[];save:Save;busy:boolean}){
 const [month,chooseMonth]=useState(kolkataToday().slice(0,7))
 const source=useInstagram()
 const ideas=useMemo(()=>source&&!calendar?dashboardInsights(source,kolkataToday()).insights:[],[source,calendar])
 const [filter,setFilter]=useState(''),[search,setSearch]=useState(''),[copy,setCopy]=useState<Draft|null>(null)
 const [dirty,setDirty]=useState(false),[caption,count]=useState(0),[status,tell]=useState('')
 useEffect(()=>{
  if(!dirty)return
  const protect=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
  const stop=(e:Event)=>{if(!confirm('Discard unsaved draft changes?'))e.preventDefault()}
  window.addEventListener('ccb:leave-draft',stop)
  window.addEventListener('beforeunload',protect)
  return ()=>{window.removeEventListener('beforeunload',protect);window.removeEventListener('ccb:leave-draft',stop)}
 },[dirty])
 const planned=drafts.filter(d=>(!calendar||d.day?.startsWith(month))&&(!filter||filter===d.status)&&[d.title,d.caption].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 const [edit,setEdit]=useState<Draft|null>(null)
 const change=(d:Draft|null,duplicate=false)=>{
  if(dirty&&!confirm('Discard unsaved changes?'))return
  setCopy(duplicate?d:null);setEdit(duplicate?null:d);setDirty(duplicate);count(d?.caption?.length??0)
 }
 const initial=copy??edit
 return <section className="panel panel-spaced"><h2 className="panel-title">Content library</h2>
 {ideas.map(idea=><details key={idea.id}><summary>{idea.title}</summary><p>{idea.explanation}</p><p>{idea.action}</p><p>{idea.limitations.join(' ')}</p></details>)}
 {calendar&&<><label className="form-field">Planning month<input className="form-control" type="month" value={month} onChange={e=>chooseMonth(e.target.value)}/></label>
 <p>{planned.length} dated items · {drafts.filter(d=>!d.day).length} undated items in Drafts</p></>}
 <form className="toolkit-form-grid" key={copy?'copy'+copy.id:edit?.id??'new'} onChange={()=>setDirty(true)} onSubmit={async e=>{
  const form=e.currentTarget
  if(await save('draft',fields(e),edit?.id,edit?.revision)){form.reset();setEdit(null);setCopy(null);setDirty(false);count(0)}
 }}>
 <label className="form-field">Title<input className="form-control" name="title" required maxLength={140} defaultValue={copy?('Copy of '+copy.title).slice(0,140):edit?.title}/></label>
 <label className="form-field">Format<select className="form-control" name="format" defaultValue={initial?.format}>{['reel','image','carousel','video','story'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="form-field">Caption<textarea name="caption" maxLength={2200} defaultValue={initial?.caption} onChange={e=>count(e.target.value.length)}/>{caption} / 2200</label>
 <label className="form-field">Planning date<input type="date" name="day" defaultValue={edit?.day??''}/></label>
 <label className="form-field">Reference URL<input type="url" name="link" defaultValue={edit?.link??''}/></label>
 <label className="form-field">Status<select name="status" defaultValue={copy?'draft':edit?.status}><option>idea</option><option>draft</option><option>planned</option></select></label>
 <button className="small-button primary" disabled={busy}>Save draft</button>
 {initial&&<button type="button" className="small-button" onClick={()=>change(null)}>Cancel edit</button>}</form>
 <p>Planning dates are private reminders. Nothing will be published.</p>
 <div className="campaign-card-actions"><label>Search drafts<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
 <label>Status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All</option><option>idea</option><option>draft</option><option>planned</option></select></label>
 <button className="small-button" onClick={()=>{setFilter('');setSearch('')}}>Reset filters</button></div>
 <p role="status">{status}</p>{!planned.length&&<p>No matching drafts.</p>}
 {[...planned].sort((a,b)=>(a.day??'z').localeCompare(b.day??'z')).map(d=><article key={d.id}><strong>{d.title}</strong> · {d.format} · {d.status} · {d.day??'No date'}
 <button className="small-button" onClick={()=>change(d)}>Edit</button>
 <button className="small-button" onClick={()=>change(d,true)}>Duplicate</button>
 {d.caption&&<button className="small-button" onClick={async()=>{try{await navigator.clipboard.writeText(d.caption);tell('Caption copied.')}catch{tell('Unable to copy. Open Edit to select your caption.')}}}>Copy caption</button>}
 <button disabled={busy} className="small-button" onClick={async()=>{if(confirm('Archive this draft? It will leave your active library.')&&await save('archive',{},d.id,d.revision)&&edit?.id===d.id){setDirty(false);setEdit(null);count(0)}}}>Archive</button></article>)}
 </section>
}

function GrowthTools({data,save,page,workspace}:{data:Connected;save:Save;page:string;workspace:string}){
 const [calendar,setCalendar]=useState<Extract<Awaited<ReturnType<typeof creatorCalendar>>,{ok:true}>['value']|null>(null)
 const work=calendar?.items.flatMap(i=>i.commitments)??null
 const [revision,revise]=useState<Connected['experiments'][number]|null>(null)
 const live=useInstagram()
 const index=useMemo(()=>new Map(data.media.map(m=>[m.id,m])),[data.media])
 const today=kolkataToday()
 const suggestions=useMemo(()=>{
  if(!live||!calendar||!['Weekly plan','Growth & experiments'].includes(page))return []
  const {momentum}=prepareForecast(live.growth.records,live.growth.context,today)
  const growth=momentum.recent!==null&&momentum.previous!==null?{median:momentum.recent,previous:momentum.previous}:null
  const at=data.balances.find(row=>row.key==='followers_count')?.at
  const goals=data.goals.filter(g=>g.status==='active').map(g=>({...g,account:workspace,createdAt:g.start,completedAt:null}))
  const plan=generatePlan(workspace,today,goals,live.followers,at?localDateAt(at,'Asia/Kolkata'):null,growth,plannerEvidence(live,today),{includeUnplaced:true})
  if(!plan)return []
  const availability=calendar.settings
  const unique=plan.actions.filter(a=>!data.actions.some(old=>old.title===a.title&&old.start.slice(0,10)>=plan.week))
  if(!availability||availability.timezone&&availability.timezone!=='Asia/Kolkata')return unique
  const schedule=plannerCalendar({account:workspace,week:plan.week,start:Date.now(),availability,
   collaborations:calendar.items.map(item=>({id:item.id,workflow:{...item,ownerCreatorId:workspace}}))})
  return schedulePlan({...plan,actions:unique},schedule).plan.actions
 },[live,data,page,workspace,today,calendar])
 const [warning,setWarning]=useState('')
 useEffect(()=>{let live=true
  if(!['Weekly plan','Growth & experiments'].includes(page))return
  creatorCalendar(workspace).then(r=>{if(live&&r.ok&&r.value.items.length<=200)setCalendar(r.value)}).catch(()=>{})
  return ()=>{live=false}
 },[workspace,page])
 const prioritized=useMemo(()=>{
  const now=new Date().toISOString()
  const state=reconcileActions({ownerId:workspace,now,previous:emptyActionState(workspace),candidates:data.actions.filter(a=>a.status==='planned'&&(!a.snoozedUntil||Date.parse(a.snoozedUntil)<=Date.parse(now))).map(a=>({
   ownerId:workspace,source:'C08',entityType:'planned-activity',entityId:a.id,kind:'planned-activity',title:a.title,
   description:a.waiting?'Waiting for '+a.waiting:'Weekly plan',actionability:a.waiting?'blocked':'creator-action',deadline:new Date(a.ending).toISOString(),
   timezone:'Asia/Kolkata',destination:'Growth & experiments',sourceRevision:String(a.revision)
  }))})
  return prioritizeActions({state,preferences:{...defaultActionPreferences(workspace,now),enabledCategories:data.preferences?.groups??[...notificationCategories]},now}).filter(row=>row.visible)
 },[workspace,data.actions,data.preferences])
 if(page==='Notifications')return <section className="panel"><h2 className="panel-title">Private plan actions</h2>
 <form key={data.preferences?.revision??0} onSubmit={e=>{e.preventDefault();void save('action-groups',{values:JSON.stringify(new FormData(e.currentTarget).getAll('group'))},data.account,data.preferences?.revision??0)}}>
 <fieldset><legend>Display private actions by priority</legend>{notificationCategories.map(g=><label key={g}><input type="checkbox" name="group" value={g} defaultChecked={(data.preferences?.groups??[...notificationCategories]).includes(g)}/>{g.replaceAll('-',' ')}</label>)}</fieldset>
 <button className="small-button">Save action preferences</button></form>
 {!prioritized.length&&<p>No open plan actions.</p>}
 {prioritized.map(({action,urgencyLabel})=>{
  const item=data.actions.find(a=>a.id===action.entityId)!
  return <article key={action.id}><h3>{action.title}</h3><p>{urgencyLabel} · {action.description}</p>
   <button disabled={!!item.waiting} className="small-button" onClick={()=>save('done',{},item.id,item.revision)}>Complete</button>
   <button className="small-button" onClick={()=>save('snooze',{},item.id,item.revision)}>Snooze 24 hours</button>
   <button className="small-button" onClick={()=>save('dismissed',{},item.id,item.revision)}>Dismiss</button></article>
 })}</section>
 const followers=followerHistory(data.balances,Date.now())[0]?.value
 return <section className="panel panel-spaced">
 {['Goal planner','Growth & experiments'].includes(page)&&<><h2>Growth goals</h2>
 <form className="toolkit-form-grid" onSubmit={e=>save('goal',fields(e))}><label>Target followers<input name="target" type="number" min="1" required/></label>
 <label>Deadline<input type="date" name="deadline" required/></label><button className="small-button" disabled={followers==null}>Save goal</button></form>
 {data.goals.map(g=>{
  const progress=followers==null?null:goalProgress(g,followers,kolkataToday())
  return <article key={g.id+':'+g.revision}><p>{g.status} · {g.baseline} at start · {followers??'Unavailable'} now · Target {g.target} by {g.deadline} · {progress?.state==='available'?progress.displayed.toFixed(1)+'% complete · '+progress.remaining+' remaining':'Progress unavailable'}</p>
 {['active','paused'].includes(g.status)&&<><form className="toolkit-form-grid" onSubmit={e=>save('edit-goal',fields(e),g.id,g.revision)}>
 <label>New follower target<input required type="number" name="target" min={g.baseline+1} defaultValue={g.target}/></label>
 <label>New deadline<input required type="date" name="deadline" defaultValue={g.deadline}/></label><button className="small-button">Update goal</button></form>
 <button className="small-button" onClick={()=>save(g.status==='active'?'pause-goal':'resume-goal',{},g.id,g.revision)}>{g.status==='active'?'Pause':'Resume'}</button></>}
 {g.status==='active'&&followers!=null&&followers>=g.target&&<button className="small-button" onClick={()=>save('complete-goal',{},g.id,g.revision)}>Complete goal</button>}
 {g.status!=='archived'&&<button className="small-button" onClick={()=>{if(confirm('Archive this goal?'))void save('archive-goal',{},g.id,g.revision)}}>Archive goal</button>}</article>
 })}</>}
 {['Weekly plan','Growth & experiments'].includes(page)&&<><h2>Weekly plan · India time</h2>
 {suggestions.map(a=>{
  const slot=a.placement
  const free=slot&&!data.actions.some(x=>x.status==='planned'&&Date.parse(x.start)<slot.end&&Date.parse(x.ending)>slot.start)
  return <article key={a.id}><strong>{a.title}</strong> · {a.minutes} min<p>{a.description}</p>
   {slot&&free?<button className="small-button" onClick={()=>save('action',{title:a.title,start:new Date(slot.start).toISOString(),ending:new Date(slot.end).toISOString()})}>Plan for {new Date(slot.start).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</button>:<small>Choose a time below after checking availability.</small>}</article>
 })}
 <form className="toolkit-form-grid" onSubmit={e=>{
  const f=fields(e),start=localDateTimeToInstant(f.day,f.start,'Asia/Kolkata'),ending=localDateTimeToInstant(f.day,f.ending,'Asia/Kolkata')
  if(!start||!ending||ending<=start){setWarning('Check your start and end times.');return}
  if((!work||work.some(w=>Date.parse(w.startAt)<Date.parse(ending)&&Date.parse(w.endAt)>Date.parse(start)))&&!confirm(work?'Overlaps a collaboration. Continue?':'Capacity unavailable. Continue?'))return
  setWarning('');void save('action',{title:f.title,start,ending,dependency:f.dependency})
 }}><label>Action<input name="title" required maxLength={140}/></label><label>Date<input type="date" name="day" required/></label><label>Start<input name="start" type="time" required/></label><label>End<input name="ending" type="time" required/></label><label>Earlier action this week<select name="dependency"><option value="">None</option>{data.actions.filter(a=>a.status==='planned').map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label><button className="small-button">Plan action</button></form>
 <p role="status">{warning}</p>{data.actions.map(a=><article key={a.id+':'+a.revision}>{a.title} · {new Date(a.start).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} · {a.status}
 {a.waiting&&' · Waiting for '+a.waiting}
 {a.status==='planned'&&<><button disabled={!!a.waiting} className="small-button" onClick={()=>save('done',{},a.id,a.revision)}>Complete</button><button className="small-button" onClick={()=>save('dismissed',{},a.id,a.revision)}>Dismiss</button>
 <details><summary>Reschedule within this week</summary>
 <form onSubmit={e=>{
  const f=fields(e),start=localDateTimeToInstant(f.day,f.start,'Asia/Kolkata'),ending=localDateTimeToInstant(f.day,f.ending,'Asia/Kolkata')
  if(!start||!ending||ending<=start){setWarning('Check the new time range.');return}
  if((!work||work.some(w=>Date.parse(w.startAt)<Date.parse(ending)&&Date.parse(w.endAt)>Date.parse(start)))&&!confirm('Capacity unavailable or conflicting. Continue?'))return
  setWarning('');void save('reschedule',{start,ending},a.id,a.revision)
 }}><label>Date<input name="day" type="date" required/></label><label>Start<input name="start" type="time" required/></label><label>End<input name="ending" type="time" required/></label><button className="small-button">Move action</button></form></details>
 </>}</article>)}</>}
 {['Experiment lab','Growth & experiments'].includes(page)&&<><h2>Content experiments</h2>
 <form className="toolkit-form-grid" key={revision?.id??'new'} onSubmit={async e=>{
  const form=e.currentTarget
  if(await save(revision?'revise-experiment':'experiment',fields(e),revision?.id,revision?.revision)){revise(null);form.reset()}
 }}>
 <label>Experiment<input defaultValue={revision?.title} name="title" required maxLength={140}/></label><label>Hypothesis<input defaultValue={revision?.hypothesis} name="hypothesis" required maxLength={500}/></label>
 <label>Compare<select name="metric" defaultValue={revision?.metric??'reach'}>{['reach','views','total_interactions','saved','shares'].map(k=><option key={k} value={k}>{k.replaceAll('_',' ')}</option>)}</select></label>
 <label>Variant A<input defaultValue={revision?.variants[0]?.label} name="left" required maxLength={80}/></label><label>Variant B<input defaultValue={revision?.variants[1]?.label} name="right" required maxLength={80}/></label>
 <label>Start<input defaultValue={revision?.start} name="start" type="date" required/></label><label>Through<input defaultValue={revision?.ending} name="ending" type="date" required/></label><button className="small-button">{revision?'Start new version':'Create experiment'}</button>
 {revision&&<><p>The previous assignments stay with the previous version.</p><button type="button" className="small-button" onClick={()=>revise(null)}>Cancel</button></>}</form>
 {data.experiments.map(e=>{
  const ids=new Set(e.variants.flatMap(v=>v.media))
  const result=compareAssignments(e,index)
  const frozen=!!e.archived||e.current!=null&&e.current!==e.revision
  return <article key={e.id+':'+e.revision}><h3>{frozen?'Earlier experiment':e.title} · v{e.revision}</h3><p>{frozen?e.start+' – '+e.ending:e.hypothesis}</p>{frozen?<small>{e.archived?'Archived':'Previous version'}</small>:<button className="small-button" onClick={()=>revise(e)}>Revise experiment</button>}
  {result&&<p>Comparable posts · {result.first.n} vs {result.second.n} · {result.evidence}</p>}
  <p>{(e.metric??'reach').replaceAll('_',' ')} · {result?.absolute!=null?e.variants[1].label+' minus '+e.variants[0].label+': '+result.absolute+' · descriptive only':'Insufficient comparable media at the same age and format'}</p>
  {!frozen&&<button className="small-button" onClick={()=>{if(confirm('Archive this experiment and retain all versions?'))void save('archive-experiment',{},e.id,e.revision)}}>Archive experiment</button>}
  {!frozen&&<form onSubmit={event=>save('assign',fields(event),e.id,e.revision)}><select name="variant" aria-label="Variant">{e.variants.map(v=><option key={v.id} value={v.id}>{v.label} ({v.media.length})</option>)}</select>
  <select name="media" required aria-label="Instagram content">{data.media.filter(m=>!ids.has(m.id)).map(m=><option key={m.id} value={m.id}>{m.format} · {m.published} · {m.caption?.slice(0,50)}</option>)}</select>
  <button className="small-button">Assign content</button></form>}</article>
 })}</>}
 </section>
}

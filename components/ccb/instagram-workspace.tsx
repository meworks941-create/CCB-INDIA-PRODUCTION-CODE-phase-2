'use client'
import dynamic from 'next/dynamic'
import {displayDate} from '@/lib/foundation/display-date'
import {SharingPreferences} from './sharing-preferences'
import {useContext,useEffect,useMemo,useRef,useState,type FormEvent} from 'react'
import {StudioDraftEditor,type Seed} from './studio-draft-editor'
import {TrendExplorer} from './trend-explorer'
import {AccountTrends,Activity,PostTable} from './live-overview'
import {LibraryEmpty} from './workspace-editor'
import {Plus,RefreshCw,ChevronDown} from 'lucide-react'
import {InstagramDisconnect} from './instagram-disconnect'
import {InstagramEntry} from './instagram-entry'
import {ImportProgress} from './instagram-connection'
import {syncInstagram,beginInstagram,changeInstagram,instagramPage,saveTool} from '@/app/instagram/actions'
import {prepare,type WorkspaceData,type Connected,type Draft} from '@/lib/instagram/prepare'
import type {Period} from '@/lib/growth/contracts'
import {PrivateInsights,ReportEvidence} from './private-insights'
import {CreatorDashboard} from './creator-dashboard'
import {InstagramData,InstagramHandoff,useInstagram} from './instagram-context'
import {MeasurementHistory} from './measurement-history'
const GrowthIntelligence=dynamic(()=>import('./growth-intelligence').then(m=>m.GrowthIntelligence))
const GrowthForecast=dynamic(()=>import('./growth-forecast').then(m=>m.GrowthForecast))
import {InstagramSignals} from './instagram-signals'
const AudienceIntelligence=dynamic(()=>import('./audience-intelligence').then(m=>m.AudienceIntelligence))
const AudienceQuality=dynamic(()=>import('./audience-quality').then(m=>m.AudienceQuality))
const EngagementIntelligence=dynamic(()=>import('./engagement-intelligence').then(m=>m.EngagementIntelligence))
const ContentIntelligence=dynamic(()=>import('./content-intelligence').then(m=>m.ContentIntelligence))
const PublishingIntelligence=dynamic(()=>import('./publishing-intelligence').then(m=>m.PublishingIntelligence))
import {creatorCalendar} from '@/app/commercial/actions'
import {generatePlan} from '@/lib/growth-planner/planner'
import {plannerCalendar} from '@/lib/growth-planner/constraints'
import {schedulePlan} from '@/lib/growth-planner/schedule'
import {prepareForecast} from '@/lib/growth-forecasting/engine'
import {localDateAt,localDateTimeToInstant} from '@/lib/collaborations/scheduling'
import {followerHistory} from '@/lib/instagram/observation-history'
import {goalProgress} from '@/lib/growth-planner/calculations'
import {Explainer,kolkataToday} from './insight-kit'
import {emptyActionState,reconcileActions,prioritizeActions} from '@/lib/action-center/engine'
import {defaultActionPreferences,notificationCategories} from '@/lib/action-center/settings'
import {compareAssignments,plannerEvidence,dashboardInsights} from '@/lib/instagram/recommendations'

const views={'Growth Analytics':GrowthIntelligence,'Growth Forecast':GrowthForecast,'Audience Intelligence':AudienceIntelligence,
 'Audience Quality':AudienceQuality,'Engagement Analytics':EngagementIntelligence,'Content Analytics':ContentIntelligence,'Posting Intelligence':PublishingIntelligence}
const studio=['Content Studio','Content Calendar','Drafts']
const plans=['Notifications','Growth & experiments','Weekly plan','Goal planner','Experiment lab']
export const instagramViews=['Overview','Settings','Potential Market Finder','Areas to Improve','Reports','Reports & portfolio',...Object.keys(views),...studio,...plans]
type Save=(cmd:string,fields:Record<string,string>,id?:string,revision?:number,operation?:string)=>Promise<boolean>
type Props={workspace:string;page:string;onNavigate:(page:string)=>void}
const disconnectedData:WorkspaceData={state:'disconnected',connection:null,drafts:[]}
export function InstagramWorkspace({workspace,page,onNavigate}:Props){
 const {receipt,remember}=useContext(InstagramHandoff)
 const initial=page==='Overview'?receipt:null
 const [data,setData]=useState<WorkspaceData|null>(initial?disconnectedData:null)
 const [configured,setConfigured]=useState(initial?.configured??false),[revision,refresh]=useState(0)
 const [setup,setSetup]=useState(initial?.setup??''),[preview,setPreview]=useState(false)
 const [oauth,setOAuth]=useState(initial?.oauth??false)
 const [disconnected,setDisconnected]=useState(!!initial&&!initial.warning)
 const [loadError,setLoadError]=useState('')
 const request=useRef(0),disconnecting=useRef(false),mounted=useRef(false)
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
 useEffect(()=>{
  if(!disconnected)return
  const timer=setTimeout(()=>setDisconnected(false),4000)
  return ()=>clearTimeout(timer)
 },[disconnected])
 const [internal,setInternal]=useState(false),[syncing,setSyncing]=useState(false)
 const [notice,message]=useState(initial?.warning??''),[pending,busy]=useState(false),[period,changePeriod]=useState<Period>(page==='Content Analytics'||page==='Posting Intelligence'?60:30)
 const monitoring=data?.state==='connected'&&(data.import?['pending','running','retry-scheduled'].includes(data.import.state):data.sync==='running'||data.sync==='retry-scheduled')
 const prepared=useMemo(()=>page!=='Settings'&&data?.state==='connected'?prepare(data):null,[data,page])
 const reload=()=>refresh(n=>n+1)
 useEffect(()=>{
  const url=new URL(location.href)
  const result=url.searchParams.get('instagram')
  if(result==='cancelled'||result==='failed'){
   message(result==='cancelled'?'Connection cancelled. You can try again.':'Connection failed. Check your professional account and try again.')
   url.searchParams.delete('instagram')
   history.replaceState(history.state,'',url)
  }
 },[])
 useEffect(()=>{
  let live=true,reading=false,last=0,rechecked=false
  let poll:ReturnType<typeof setTimeout>
  const load=()=>{
   if(!live||disconnecting.current||reading)return
   if(document.hidden){last=0;return}
   clearTimeout(poll)
   reading=true
   const current=++request.current
   return instagramPage(workspace,page).then(r=>{
   if(!live||request.current!==current)return
   if(r.ok){
    const next=r.value.data
    rechecked=false
    setLoadError('')
    if(next.state!=='disconnected')setDisconnected(false)
    message(m=>m==='Sync queued. Refresh to check progress.'&&next.import?'':m)
    setData(old=>old&&JSON.stringify(old)===JSON.stringify(next)?old:next)
    const running=next.state==='connected'&&(next.import?['pending','running','retry-scheduled'].includes(next.import.state):next.sync==='running'||next.sync==='retry-scheduled')
    if(next.state==='connected')poll=setTimeout(load,running?(next.import?.state==='retry-scheduled'?10000:2400):120000)
    setConfigured(r.value.configured);setSetup(r.value.setup);setPreview(r.value.preview);setInternal(r.value.internal);setOAuth(r.value.oauth)}
   else{
    setData(null);setLoadError(r.message)
    if('temporary' in r&&r.temporary&&!rechecked){
     rechecked=true
     poll=setTimeout(load,5000)
    }
   }
  }).catch(()=>{if(live&&request.current===current){setData(null);setLoadError('Unable to load Instagram settings.')}})
    .finally(()=>{reading=false;last=Date.now()})
  }
  const timer=setTimeout(load,0)
  const resume=()=>{if(!document.hidden&&(!poll||Date.now()-last>3000)){clearTimeout(timer);void load()}}
  const restore=(event:PageTransitionEvent)=>{if(event.persisted)resume()}
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('online',resume)
  window.addEventListener('pageshow',restore)
  return ()=>{live=false;clearTimeout(timer);clearTimeout(poll);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);window.removeEventListener('pageshow',restore)}
 },[workspace,page,revision])
 const save:Save=async(cmd,fields,id=crypto.randomUUID(),rev=0,operation=crypto.randomUUID())=>{
  if(!data||pending)return false
  busy(true)
  try{
   const response=await saveTool(workspace,cmd,id,rev,{...fields,account:cmd!=='draft'&&data.state==='connected'?data.account:''},operation)
   message(response.ok?'Saved to your workspace.':response.message)
   reload()
   return response.ok
  }catch{message('Unable to save changes.');return false}finally{busy(false)}
 }
 const runSync=async(reconnect=false)=>{
  if(syncing||pending)return
  setSyncing(true);message('')
  try{
   const result=await syncInstagram(workspace,reconnect||!!retry)
   message(result.ok?(result.value.startsWith('Sync in progress')?'':result.value):result.message)
   if(result.ok&&page==='Settings'&&result.value.startsWith('Sync in progress'))onNavigate('Overview')
   else reload()
  }catch{message('Instagram sync was interrupted. Please retry.')}finally{setSyncing(false)}
 }
 const disconnect=async()=>{
  if(!data?.connection||pending||syncing||disconnecting.current)return
  // Invalidate reads already in flight and ignore focus/poll events until the mutation settles.
  disconnecting.current=true
  request.current++
  try{
   const result=await changeInstagram(workspace,data.connection,'disconnect')
   if(!mounted.current)return
   if(!result.ok){message(result.message);reload();return}
   setData(disconnectedData)
   setLoadError('')
   setDisconnected(!result.value)
   message(result.value??'')
   if(page!=='Overview'){
    remember({warning:result.value,configured,setup,oauth})
    onNavigate('Overview')
   }
  }catch{
   if(mounted.current){message('Unable to update connection.');reload()}
  }finally{disconnecting.current=false}
 }
 const connection=async(cmd:'connect'|'sync'|'erase')=>{
  if(cmd==='erase'&&!confirm('Disconnect and erase imported Instagram analytics and media details? This also clears growth baselines. Private drafts, agreements and identity references remain. This cannot be undone.'))return
  if(pending||syncing)return
  busy(true);message('')
  try{
   if(cmd==='connect'){
    const r=await beginInstagram(workspace)
    if(r.ok){window.location.assign(r.value);return}
    else message(r.message)
   }else if(data?.connection){
    const r=await changeInstagram(workspace,data.connection,cmd)
    message(r.ok?r.value??(cmd==='sync'?'Sync queued. Refresh to check progress.':'Instagram disconnected.'):r.message)
    if(r.ok&&cmd==='erase')setData(disconnectedData)
    reload()
   }
  }catch{message('Unable to update connection.')}finally{busy(false)}
 }
 const Active=views[page as keyof typeof views]
 const connected=data?.state==='connected'
 const retry=connected&&(data.import?.state==='terminal-failure'||data.import?.state==='cancelled'||data.progress?.error==='permission-denied'&&!monitoring)
 const updated=data?.lastSuccess??(connected&&!data.import?data.lastSync:null)
 const refreshInsights=connected&&!retry&&!monitoring&&<button className="small-button" disabled={pending||syncing} aria-busy={syncing}
  onClick={internal&&!oauth?()=>runSync():()=>connection('sync')} aria-label={page==='Overview'?'Refresh insights':undefined} title={page==='Overview'?'Refresh insights':undefined}>
  {page==='Overview'?<RefreshCw size={18}/>:syncing?'Updating insights...':'Refresh insights'}</button>
 const connect=()=>{
  setDisconnected(false)
  if(!configured){
   message('')
   reload()
   return
  }
  return oauth?connection('connect'):runSync()
 }
 if((page==='Overview'||disconnected)&&!connected){
  if(!data)return <section className="ccb-connect" aria-live="polite"><p>{loadError||'Checking Instagram connection…'}</p>
   {loadError&&<button className="small-button primary" onClick={reload}>Retry</button>}</section>
  return <InstagramEntry disconnected={disconnected} busy={pending||syncing} connect={connect}
   notice={notice||(data.state==='expired'?'Authorization expired. Connect again to resume updates.':setup)}/>
 }
 const compact=connected&&!monitoring&&!syncing&&page!=='Settings'
 const syncPanel=compact?<section className="ig-compact studio-sync" aria-label="Instagram connection">
  <details className={page==='Overview'?'cp-connection':'connection-strip'}><summary>
   {page==='Overview'?<>
    <span className="cp-ig" aria-hidden="true"/><strong>@{data.username}</strong>
    <span className="cp-state" data-retry={!!retry}>{retry?'Update failed':'Connected'}</span>
    {updated&&<time dateTime={new Date(updated).toISOString()} title={displayDate(updated,'Asia/Kolkata',true)}>
     Updated {displayDate(updated)===displayDate(kolkataToday())?new Date(updated).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',hour12:true}):displayDate(updated)}
    </time>}<ChevronDown size={15}/></>:<>
   <strong>Connected &middot; @{data.username}</strong>
   {updated&&<time dateTime={new Date(updated).toISOString()}>Updated {displayDate(updated,'Asia/Kolkata',true)}</time>}
   <span>{data.import?.state==='terminal-failure'?'Update failed':data.sync==='partial'?'Partial import':'Import details'}</span></>}
  </summary>
   <p>Instagram supplies account totals for up to 30 days at once. Daily charts use individual measurements. Only eligible posts from the retained period are included.</p>
   {data.import&&<ImportProgress job={data.import} partial={data.sync==='partial'} concise={page==='Overview'}/>}
   <div className="campaign-card-actions">
   {page!=='Overview'&&refreshInsights}
   <button className="small-button" onClick={()=>onNavigate('Settings')}>Manage connection</button>
   {retry&&<button className="small-button" disabled={pending} onClick={connect}>Reconnect Instagram</button>}
   <InstagramDisconnect disabled={pending||syncing} disconnect={disconnect}/></div>
  </details>
  {page==='Overview'&&refreshInsights}
  {notice&&<p role="status">{notice}</p>}
 </section>:<section className="panel studio-sync" aria-label="Instagram connection"><div className="panel-head intelligence-panel-head"><div>
 <h2 className="panel-title">{data?.state==='connected'?'Instagram · @'+data.username:'Instagram insights'}</h2>
 <p className="panel-description" aria-live="polite">{!data?loadError||'Loading account…':syncing?(page==='Overview'?'Checking Instagram access…':'Verifying account and permissions · 0% of import stages'):connected?
 'Connected · '+(updated?'Last successful update '+displayDate(updated,'Asia/Kolkata',true):'Preparing your first insights'):
 (data.state==='expired'?'Authorization expired. ':'')+'Read-only access to your professional profile and insights.'}</p>
 {syncing&&<progress max={100} value={0} aria-label="Verifying Instagram connection"/>}
 {!connected&&data?.progress?.error&&<p role="status">{data.progress.error==='expired'?'Access expired.':data.progress.error==='permission-denied'?'Insights permission required.':'Check authorization before reconnecting.'}</p>}
 {data&&!configured&&!notice&&!connected&&<p className="panel-description">{setup}</p>}
 </div><div className="campaign-card-actions">
 {refreshInsights}
 {data&&(!connected||retry)&&<button disabled={pending||syncing} aria-busy={syncing} className="small-button primary" onClick={connect}>{syncing?'Connecting…':retry||data?.state==='expired'||data?.progress?.error?'Reconnect Instagram':'Connect Instagram'}</button>}
 {preview&&page==='Settings'&&configured&&connected&&!retry&&<button className="small-button" disabled={pending||syncing} onClick={()=>runSync(true)}>Reconnect Instagram</button>}
 {connected&&data.connection&&<InstagramDisconnect disabled={pending||syncing} disconnect={disconnect}/>}
 {page==='Settings'&&data?.connection&&<button className="small-button" disabled={pending||syncing} onClick={()=>connection('erase')}>Erase imported data</button>}
 {!data&&loadError&&<button className="small-button" onClick={reload}>Retry</button>}</div></div>
 {connected&&data.import&&!syncing&&<ImportProgress job={data.import} partial={data.sync==='partial'} concise={page==='Overview'}/>}
 {notice&&data&&<p role="status">{notice}</p>}
 {page==='Settings'?<div className="studio-consent">
  <p>Disconnect stops future syncs. Erasing removes imported analytics, media details and growth baselines. Drafts and agreements remain.</p>
  <SharingPreferences workspace={workspace} summary/>
  <button type="button" className="text-action" onClick={()=>onNavigate('Sharing')}>Manage Analytics</button>
  <details><summary>How Instagram data is used</summary>
  <p>Profile, post and insight data inform private reports and recommendations. CCB does not store your photos or videos.</p>

  <p>Disconnecting or erasing imports does not delete your CCB account. To request account deletion, follow the deletion policy.</p>
  <nav className="policy-links" aria-label="Instagram data policies">
   <a href="https://www.ccbindia.org/privacy-policy">Privacy Policy</a>
   <a href="https://www.ccbindia.org/terms-and-conditions">Terms and Conditions</a>
   <a href="https://www.ccbindia.org/data-deletion">Account and Data Deletion</a>
  </nav></details>
 </div>:<button className="text-action" onClick={()=>onNavigate('Settings')}>Connection & privacy settings</button>}
 </section>

 return <InstagramData.Provider value={prepared}>
 {page==='Overview'?<CreatorDashboard authenticated data={connected?data:undefined} onNavigate={onNavigate} sync={syncPanel}/>:compact&&studio.includes(page)&&!notice&&!retry?null:syncPanel}
 {data&&studio.includes(page)&&<Studio trends={internal&&page==='Content Studio'?{workspace,page,navigate:onNavigate,updated}:undefined} calendar={page==='Content Calendar'} drafts={data.drafts} save={save} busy={pending}/>}
 {data?.state==='connected'&&<>
 {['Growth Analytics','Growth Forecast'].includes(page)&&prepared?.forecast.context.source==='instagram.active_follower_count.v27'&&
  <p className="ig-compact">Active followers · {prepared.forecast.records.length} daily balances through {prepared.forecast.records.at(-1)?.end} UTC. Instagram excludes disabled accounts and can report with a delay.</p>}
 <InstagramSignals key={page+data.account+data.generation} data={data} page={page}/>
 {['Growth Analytics','Engagement Analytics'].includes(page)&&<AccountTrends key={page} initial={page==='Growth Analytics'?'follower_count':'intensity'} data={data} go={onNavigate}/>}
 {['Audience Intelligence','Posting Intelligence'].includes(page)&&<Activity data={data}/>}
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
 {page==='Content Analytics'&&<PostTable data={data} labels={m=><details><summary>{m.category??'Add labels'}</summary><form onSubmit={e=>save('classify',fields(e),m.id,m.classificationRevision)}><label>Category<input name="category" maxLength={80} defaultValue={m.category??''}/></label><label>Tags separated by commas<input name="tags" maxLength={240} defaultValue={m.tags?.join(', ')}/></label><button className="small-button">Save labels</button></form></details>}/>}
 </>}
 {data&&internal&&['Overview','Posting Intelligence'].includes(page)&&<TrendExplorer workspace={workspace} page={page} navigate={onNavigate} updated={updated}/>}
 </InstagramData.Provider>
}

function fields(event:FormEvent<HTMLFormElement>){
 event.preventDefault()
 return Object.fromEntries(Array.from(new FormData(event.currentTarget),([key,value])=>[key,String(value)]))
}
function Studio({calendar,drafts,save,busy,trends}:{trends?:{workspace:string;page:string;navigate:(p:string)=>void;updated?:string|null};calendar:boolean;drafts:Draft[];save:Save;busy:boolean}){
 const [month,chooseMonth]=useState(kolkataToday().slice(0,7))
 const source=useInstagram()
 const ideas=useMemo(()=>source&&!calendar?dashboardInsights(source,kolkataToday()).insights:[],[source,calendar])
 const [filter,setFilter]=useState(''),[search,setSearch]=useState(''),[copy,setCopy]=useState<Draft|null>(null)
 const [seed,seedDraft]=useState<Seed|null>(null)
 const [dirty,setDirty]=useState(false),[status,tell]=useState('')
 useEffect(()=>{
  if(!dirty)return
  const protect=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
  const stop=(e:Event)=>{if(!confirm('Discard unsaved draft changes?'))e.preventDefault()}
  window.addEventListener('ccb:leave-draft',stop)
  window.addEventListener('beforeunload',protect)
  return ()=>{window.removeEventListener('beforeunload',protect);window.removeEventListener('ccb:leave-draft',stop)}
 },[dirty])
 const planned=drafts.filter(d=>(!calendar||d.day?.startsWith(month))&&(!filter||filter===d.status)&&[d.title,d.caption].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 const [opened,open]=useState(false)
 const [edit,setEdit]=useState<Draft|null>(null)
 const change=(d:Draft|null,duplicate=false,next:Seed|null=null)=>{
  if(dirty&&!confirm('Discard unsaved changes?'))return
  seedDraft(next);open(true);setCopy(duplicate?d:null);setEdit(duplicate?null:d);setDirty(duplicate)
 }
 const done=()=>{open(false);setDirty(false);setEdit(null);setCopy(null);seedDraft(null)}
 const cancel=()=>{if(!dirty||confirm('Discard unsaved changes?'))done()}
 return <>
 {trends&&<TrendExplorer {...trends} compose={idea=>change(null,false,idea)}/>}
 <section className="panel panel-spaced draft-library">
 <div className="library-heading"><h2 className="panel-title">{calendar?'Monthly plan':'Content library'}</h2>
 <button type="button" className="small-button primary" disabled={busy} onClick={()=>change(null)}><Plus size={17}/>Create draft</button></div>

 {!!ideas.length&&<div className="vi-advice">{ideas.map(idea=><article key={idea.id}><h3>{idea.title}</h3><p>{idea.explanation}</p><strong>{idea.action}</strong>{!!idea.limitations.length&&<Explainer title="Limitations"><p>{idea.limitations.join(' ')}</p></Explainer>}</article>)}</div>}
 {calendar&&<><label className="form-field">Planning month<input className="form-control" type="month" value={month} onChange={e=>chooseMonth(e.target.value)}/></label>
 <p>{planned.length} dated items · {drafts.filter(d=>!d.day).length} undated items in Drafts</p></>}
 {opened&&<StudioDraftEditor edit={edit} copy={copy} seed={seed} busy={busy} cancel={cancel} dirty={()=>setDirty(true)} done={done} save={save}/>}
 <div className="campaign-card-actions record-filters"><label>Search drafts<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
 <label>Status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All</option><option>idea</option><option>draft</option><option>planned</option></select></label>
 {(filter||search)&&<button className="small-button" onClick={()=>{setFilter('');setSearch('')}}>Reset filters</button>}</div>
 <p role="status">{status}</p>{!planned.length&&<LibraryEmpty title={filter||search?'No matching drafts':calendar?'Nothing planned this month':'Your library is ready'} detail={filter||search?'Try a different title or status.':calendar?'Add a planning date to a draft to see it here.':'Save an idea, write a caption or plan your next post.'}/>}
 {[...planned].sort((a,b)=>(a.day??'z').localeCompare(b.day??'z')).map(d=><article className="library-item" key={d.id}><h3>{d.title}</h3><p>{d.format} &middot; {d.day??'No date'} <span className="status-pill">{d.status}</span></p>
 <div className="campaign-card-actions"><button className="small-button" onClick={()=>change(d)}>Edit</button>
 <button className="small-button" onClick={()=>change(d,true)}>Duplicate</button>
 {d.caption&&<button className="small-button" onClick={async()=>{try{await navigator.clipboard.writeText(d.caption);tell('Caption copied.')}catch{tell('Unable to copy. Open Edit to select your caption.')}}}>Copy caption</button>}
 <button disabled={busy} className="small-button" onClick={async()=>{if(confirm('Archive this draft? It will leave your active library.')&&await save('archive',{},d.id,d.revision)&&edit?.id===d.id){done()}}}>Archive</button></div></article>)}
 </section></>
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
  const {momentum}=prepareForecast(live.forecast.records,live.forecast.context,today)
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
  return <article key={g.id+':'+g.revision}><p>{g.status} · {g.baseline} at start · {followers??'Unavailable'} now · Target {g.target} by {displayDate(g.deadline)} · {progress?.state==='available'?progress.displayed.toFixed(1)+'% complete · '+progress.remaining+' remaining':'Progress unavailable'}</p>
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
   {slot&&free?<button className="small-button" onClick={()=>save('action',{title:a.title,start:new Date(slot.start).toISOString(),ending:new Date(slot.end).toISOString()})}>Plan for {displayDate(new Date(slot.start).toISOString(),'Asia/Kolkata',true)}</button>:<small>Choose a time below after checking availability.</small>}</article>
 })}
 <form className="toolkit-form-grid" onSubmit={e=>{
  const f=fields(e),start=localDateTimeToInstant(f.day,f.start,'Asia/Kolkata'),ending=localDateTimeToInstant(f.day,f.ending,'Asia/Kolkata')
  if(!start||!ending||ending<=start){setWarning('Check your start and end times.');return}
  if((!work||work.some(w=>Date.parse(w.startAt)<Date.parse(ending)&&Date.parse(w.endAt)>Date.parse(start)))&&!confirm(work?'Overlaps a collaboration. Continue?':'Capacity unavailable. Continue?'))return
  setWarning('');void save('action',{title:f.title,start,ending,dependency:f.dependency})
 }}><label>Action<input name="title" required maxLength={140}/></label><label>Date<input type="date" name="day" required/></label><label>Start<input name="start" type="time" required/></label><label>End<input name="ending" type="time" required/></label><label>Earlier action this week<select name="dependency"><option value="">None</option>{data.actions.filter(a=>a.status==='planned').map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label><button className="small-button">Plan action</button></form>
 <p role="status">{warning}</p>{data.actions.map(a=><article key={a.id+':'+a.revision}>{a.title} · {displayDate(a.start,'Asia/Kolkata',true)} · {a.status}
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

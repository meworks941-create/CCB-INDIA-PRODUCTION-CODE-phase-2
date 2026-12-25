'use client'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,ArrowUpRight,ArrowUpDown,BadgeCheck,Ban,Check,ChevronDown,Clock3,Ellipsis,LayoutGrid,List,MapPin,MessageCircle,Search,SlidersHorizontal,Undo2,UserPlus,UsersRound} from 'lucide-react'
import {useRouter} from 'next/navigation'
import {changeRelationship,connectionPage} from '@/app/social/actions'
import {agenciesVisible} from '@/lib/release-scope'
import {relationshipLabels,type NetworkKind,type NetworkList} from '@/lib/foundation/social-input'
import {relationshipActions,type NetworkPerson} from '@/lib/foundation/social-model'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import type {CreatorProfile} from '@/lib/foundation/creator-directory'
import type {Action,Side} from '@/lib/connections/model'
import {useSocialRefresh} from './use-social-refresh'
import {SafetyReportButton} from './authenticated-safety'
import {InviteToCampaign} from './authenticated-invitation'
import {SaveCreator} from './authenticated-shortlists'
import {CreatorPopup,useDirectory,type Results} from './creator-discovery'
import {FullCreatorProfile,ReportedGroups} from './creator-profile'
import {DirectoryAnalytics,DirectoryHighlights} from './consent-preview'
import {Avatar,Cover} from './profile-media'
import './connections.css'

const tabs=[['discover','Discover'],['received','Received'],['sent','Sent'],['connected','Connected']] as const
type Tab=Exclude<NetworkList,'recipient'>
type Person=NetworkPerson&Partial<CreatorProfile>&{changed?:string|null}
type Page=Extract<Awaited<ReturnType<typeof connectionPage>>,{ok:true}>['value']
type Mode='grid'|'list'
const placeholders={discover:'Search by name or specialty',received:'Search received requests',sent:'Search sent requests',connected:'Search connections',blocked:'Search blocked accounts'}
const titles={creator:'Creator',brand:'Brand',agent:'Agency'}
const success={request:'Request sent.',accept:'Connection accepted.',decline:'Request declined.',withdraw:'Request withdrawn.',block:'Account blocked.',unblock:'Account unblocked.',remove:'Connection removed.'}
const timeFormat=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short'})
function Age({date,sent}:{date:string;sent:boolean}){
 const stamp=Date.parse(date)
 if(!Number.isFinite(stamp))return null
 const minutes=Math.max(0,Math.floor((Date.now()-stamp)/60000))
 const label=minutes<1?'Just now':minutes<60?minutes+'m ago':minutes<1440?Math.floor(minutes/60)+'h ago':minutes<2880?'Yesterday':Math.floor(minutes/1440)+' days ago'
 return <time dateTime={date} title={timeFormat.format(stamp)}>{sent?'Sent '+label.toLowerCase():label}</time>
}
function Options({label,children,main=false}:{label:string;children:ReactNode;main?:boolean}){
 const ref=useRef<HTMLDetailsElement>(null)
 const [open,set]=useState(false)
 useEffect(()=>{
  if(!open)return
  const el=ref.current!
  const outside=(e:Event)=>{if(!el.contains(e.target as Node)&&!el.querySelector('[role="dialog"]'))el.open=false}
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
 },[open])
 return <details ref={ref} className={'cn-options'+(main?' cn-more':'')} onToggle={e=>set(e.currentTarget.open)}
  onKeyDown={e=>{if(e.key==='Escape'&&!e.currentTarget.querySelector('[role="dialog"]')){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
  <summary aria-label={label}><Ellipsis size={21}/>{main&&'More'}</summary>
  {open&&<div className="cn-pop">{children}</div>}
 </details>
}
function usePage(workspace:string,tab:Tab,kind:NetworkKind,term:string,order:string,offset:number,after:string|null,version:number){
 const selection=JSON.stringify([workspace,tab,kind,term,order,offset,after])
 const [snapshot,set]=useState<{selection:string;page:Page}>()
 const [error,fail]=useState('')
 useEffect(()=>{
  let active=true
  const pending=setTimeout(async()=>{
   if(document.hidden)return
   const result=await connectionPage(workspace,tab,kind,term,order,offset,after).catch(()=>null)
   if(!active)return
   if(!result?.ok){
    if(result)set(undefined)
    fail(result?.message??'Could not refresh connections.')
    return
   }
   fail('')
   set(old=>old?.selection===selection&&JSON.stringify(old.page)===JSON.stringify(result.value)?old:{selection,page:result.value})
  },0)
  return ()=>{active=false;clearTimeout(pending)}
 },[workspace,tab,kind,term,order,offset,after,selection,version])
 return {counts:snapshot?.page,page:snapshot?.selection===selection?snapshot.page:undefined,error}
}

export function AuthorizedConnections({workspace,side,page:route,binding}:{workspace:string;side:Side;page:string;binding:string}){
 const router=useRouter()
 const [tab,select]=useState<Tab>('discover'),[kind,filter]=useState<NetworkKind>('all')
 const [query,search]=useState(''),[term,commit]=useState('')
 const [order,sort]=useState('name'),[cursors,paginate]=useState<(string|null)[]>([null])
 const [modes,setModes]=useState<Partial<Record<Tab,Mode>>>({})
 const [target,inspect]=useState(''),[notice,tell]=useState(''),[busy,lock]=useState(false)
 const selected=useRef({y:0,id:''}),guard=useRef(false)
 const operation=useRef<{key:string;id:string}|null>(null)
 const {version,refresh}=useSocialRefresh(workspace)
 const mode=modes[tab]??(tab==='discover'||tab==='connected'?'grid':'list')
 const offset=(cursors.length-1)*20
 const discover=tab==='discover'
 const directory=discover&&side!=='creator'&&route==='Connections'&&(kind==='all'||kind==='creator')
 const {counts,page,error}=usePage(workspace,tab,directory?'creator':route==='Discover Brands'?'brand':kind,directory?'':term,directory?'name':order,directory?0:offset,cursors.at(-1)??null,version)
 const [popup,showPopup]=useState('')
 const selectedRow=page?.rows.find(p=>p.participant_id===target)
 const detailed=!!target&&(directory||side!=='creator'&&selectedRow?.kind==='creator')
 const body=detailed?{workspace,binding,target}:directory?{workspace,binding,query:term,category:'',location:'',connected:false,order,offset}:null
 const {data,failed,retry}=useDirectory<Results>(workspace,body?JSON.stringify(body):'')
 const listing=data?.state==='ready'?data:null
 const profile=data?.state==='profile'&&data.row?.participant_id===target?data:null
 const row=profile?.row??selectedRow
 const rows:Person[]|undefined=directory?listing?.rows:page?.rows
 const more=directory?listing?.more:page?.more
 const total=directory?listing?.total:discover?undefined:page?.total
 const key='ccb.connections.view.'+side+'.'+tab
 useEffect(()=>{
  try{
   const stored=localStorage.getItem(key)
   if(stored==='grid'||stored==='list')setModes(old=>({...old,[tab]:stored}))
  }catch{/* Session-only layout. */}
 },[key,tab])
 useEffect(()=>{
  if(query===term)return
  const timer=setTimeout(()=>{commit(query);paginate([null])},query?240:0)
  return ()=>clearTimeout(timer)
 },[query,term])
 useEffect(()=>{
  if(!target&&rows&&!rows.length&&offset)paginate(old=>old.slice(0,-1))
 },[target,rows,offset])
 useEffect(()=>{
  if(!notice)return
  const timer=setTimeout(()=>tell(''),4500)
  return ()=>clearTimeout(timer)
 },[notice])
 useEffect(()=>{
  const back=()=>inspect(history.state?.connectionProfile??'')
  window.addEventListener('popstate',back)
  return ()=>window.removeEventListener('popstate',back)
 },[])
 useEffect(()=>{
  if(target){
   window.scrollTo({top:0,behavior:'instant'})
   document.querySelector<HTMLButtonElement>('.cn-back')?.focus({preventScroll:true})
  }else if(selected.current.id&&rows){
   document.getElementById(selected.current.id)?.focus({preventScroll:true})
   window.scrollTo({top:selected.current.y,behavior:'instant'})
   selected.current.id=''
  }
 },[target,rows])
 function open(id:string){
  selected.current={y:scrollY,id:'cn-'+id}
  history.pushState({...history.state,connectionProfile:id},'',location.href)
  inspect(id)
 }
 function back(){
  if(history.state?.connectionProfile)history.back()
  else inspect('')
 }
 function switchTo(next:Tab){
  select(next);filter('all');search('');commit('');paginate([null]);sort(next==='discover'||next==='blocked'?'name':'new')
 }
 async function act(person:Person,action:Action){
  if(guard.current)return
  if(action!=='request'&&action!=='accept'&&!window.confirm(action==='block'?'Block this account? Ordinary social access stops immediately.':relationshipLabels[action]+'?'))return
  guard.current=true
  const op=JSON.stringify([person.participant_id,action,person.revision])
  if(operation.current?.key!==op)operation.current={key:op,id:crypto.randomUUID()}
  lock(true)
  try{
   const result=await changeRelationship(workspace,person.participant_id,action,person.revision,operation.current.id)
   if(result.ok){
    operation.current=null
    tell(success[action])
    if(target)back()
   }else tell(result.message)
   if(body&&!target)retry(true)
   refresh()
  }catch{tell('Connection interrupted. Retry to check the same operation.')}
  finally{guard.current=false;lock(false)}
 }
 function actions(person:Person,full=false){
  const allowed=relationshipActions(person,workspace)
  const incoming=allowed.includes('accept')
  const creator=side!=='creator'&&person.kind==='creator'&&!person.own_block
  const pending=allowed.includes('withdraw')
  const connected=person.state==='accepted'&&!person.own_block
  const options=!person.own_block&&<Options label={'More actions for '+person.name}>
   {allowed.filter(a=>a==='remove'||a==='block').map(a=><button key={a} disabled={busy} onClick={()=>void act(person,a)}>{relationshipLabels[a]}</button>)}
   <SafetyReportButton workspace={workspace} target={{kind:'profile',party:{side:person.kind,id:person.participant_id}}} title="account"/>
   {creator&&<><a href={workspaceHref(workspace,'Creator Evaluation')+'&evaluate='+person.participant_id}>Evaluate creator</a>
    <SaveCreator workspace={workspace} creator={person.participant_id}/><InviteToCampaign workspace={workspace} creator={person.participant_id}/></>}
  </Options>
  const status=connected?<span className="cn-connected"><Check size={17}/>Connected</span>:pending||incoming?
   <div className="cn-when">{pending?<span><Clock3 size={16}/>{full?'Request pending':'Pending'}</span>:full?'Sent you a request':null}
    {person.changed&&<Age date={person.changed} sent={pending}/>}</div>:null
  const buttons=<div className="cn-actions">
   {!full&&!person.own_block&&<button className="cn-view" id={'cn-'+person.participant_id} onClick={()=>side==='brand'&&person.kind==='creator'?showPopup(person.participant_id):open(person.participant_id)}>View profile{incoming&&<ArrowUpRight size={15}/>}</button>}
   {person.can_message&&person.relationship_id&&<button className="primary" onClick={()=>router.push(workspaceHref(workspace,'Messages')+'&relationship='+person.relationship_id)}><MessageCircle size={18}/>Message</button>}
   {allowed.filter(a=>a!=='remove'&&a!=='block').map(a=><button key={a} className={a==='request'||a==='accept'?'primary':a} disabled={busy} onClick={()=>void act(person,a)}>
    {a==='request'?<UserPlus size={18}/>:a==='withdraw'?<Undo2 size={17}/>:a==='accept'?<Check size={18}/>:null}
    {{accept:'Accept',decline:'Decline',withdraw:'Withdraw',request:'Connect',unblock:'Unblock'}[a]}
   </button>)}
   {full&&options}
  </div>
  return {status,buttons,options}
 }
 function identity(person:Person){
  return <div className="cn-identity">
   <div><h2>{person.name} {person.verified&&<BadgeCheck aria-label="Verified creator" size={17}/>}</h2><span className="cn-role">{titles[person.kind]}</span></div>
   {(person.location||person.category)&&<p>{person.location&&<MapPin size={15}/>}{[person.location,person.category].filter(Boolean).join(' · ')}</p>}
  </div>
 }
 function renderProfile(person:Person){
  const {buttons,status}=actions({...person,changed:selectedRow?.changed},true)
  const controls=<div className="cn-profile-actions">{profile?.row?.state!=='accepted'&&status}{buttons}</div>
  const full=profile?.row&&{omitEmptyAnalytics:true,row:profile.row,publication:profile.publication,actions:<><span className="cn-role">Creator</span>{controls}</>}
  return <article className="cn-profile creator-directory">
   <Cover id={person.participant_id}/>
   {full?full.row.insights||full.row.reported?<DirectoryAnalytics key={target} profile={full}/>:<FullCreatorProfile {...full}/>:<>
    <div className="cn-bio"><Avatar id={person.participant_id} name={person.name} brand={person.kind==='brand'}/>{identity(person)}{controls}</div>
    {person.description&&<section><h3>About</h3><p>{person.description}</p></section>}
   </>}
  </article>
 }
 const sorted=rows&&discover&&!directory?[...rows].sort((a,b)=>a.name.localeCompare(b.name)*(order==='reverse'?-1:1)):rows
 return <section className="cn-page" aria-label="Professional connections">
  {target?<><button className="cn-back" onClick={back}><ArrowLeft size={18}/>Back to {tab==='blocked'?'blocked accounts':tabs.find(([t])=>t===tab)?.[1]}</button>
   <h1 className="sr-only">Professional profile</h1>
   {row?renderProfile(row):<p role="status">{!failed&&!error&&(directory?!data:!page)?'Loading profile…':'Profile unavailable.'}</p>}
  </>:<>
   <div className="cn-title"><h1>{route}</h1>
    <div className="cn-switch" role="group" aria-label="Layout">{(['grid','list'] as const).map(value=>
     <button key={value} aria-label={value==='list'?'List view':'Grid view'} aria-pressed={value===mode} onClick={()=>{
      setModes(old=>({...old,[tab]:value}));try{localStorage.setItem(key,value)}catch{/* Layout remains usable. */}
     }}>{value==='list'?<List size={20}/>:<LayoutGrid size={18}/>}</button>)}</div>
    {route==='Connections'&&<Options main label="More"><button onClick={e=>{e.currentTarget.closest('details')!.open=false;switchTo('blocked')}}><Ban size={17}/>Blocked accounts</button></Options>}
   </div>
   {route==='Connections'&&<nav className="cn-tabs" aria-label="Connection lists">{tabs.map(([id,label])=>
    <button key={id} aria-pressed={tab===id} onClick={()=>switchTo(id)}>{label}{id!=='discover'&&counts&&<span>{counts[id]}</span>}</button>)}</nav>}
   {tab==='blocked'&&<h2>Blocked accounts</h2>}
   <div className="cn-tools">
    <label><Search size={19}/><input type="search" maxLength={120} aria-label={placeholders[tab]} placeholder={placeholders[tab]} value={query} onChange={e=>search(e.target.value)}/></label>
    {route==='Connections'&&<label><SlidersHorizontal size={18}/><select aria-label="Participant type" value={kind} onChange={e=>{filter(e.target.value as NetworkKind);paginate([null])}}>
     <option value="all">All professionals</option><option value="creator">Creators</option>
     {(!discover||side!=='brand')&&<option value="brand">Brands</option>}
     {agenciesVisible&&(!discover||side!=='agent')&&<option value="agent">Agencies</option>}
    </select><ChevronDown size={18}/></label>}
   </div>
   <div className={'cn-cards cn-'+mode} data-list={tab}>
    {sorted?.map(person=>{
     const {options,status,buttons}=actions(person)
     return <article key={person.participant_id} className="cn-card">
      <div className="cn-visual"><Cover id={person.participant_id}/><Avatar id={person.participant_id} name={person.name} src={person.photo} brand={person.kind==='brand'}/></div>
      {options}{identity(person)}{status}
      {person.insights||person.reported?<div className="cn-metrics">{person.insights&&<DirectoryHighlights data={person.insights}/>}<ReportedGroups value={person.reported}/></div>:null}
      {buttons}
     </article>
    })}
   </div>
   {!failed&&!error&&!rows?.length&&<div className="cn-empty" role="status"><UsersRound size={30}/>{!rows?'Loading professionals…':query||kind!=='all'?'No matching professionals.':{discover:'No professionals available.',received:'No incoming requests.',sent:'No pending requests.',connected:'No connections yet.',blocked:'No blocked accounts.'}[tab]}</div>}
   <footer className="cn-footer">
    <span>{total!=null?total+' '+(tab==='received'||tab==='sent'?(total===1?'request ':'requests ')+tab:tab==='connected'?(total===1?'connection':'connections'):'professionals'):''}</span>
    {(offset>0||more)&&<div><button disabled={!offset} onClick={()=>paginate(old=>old.slice(0,-1))}>Previous</button> {offset/20+1} <button disabled={!more} onClick={()=>paginate(old=>[...old,discover&&!directory?page?.rows.at(-1)?.participant_id??null:null])}>Next</button></div>}
    <label><ArrowUpDown size={16}/><select aria-label="Sort professionals" value={order} onChange={e=>{sort(e.target.value);paginate([null])}}>
     {!discover&&tab!=='blocked'&&<><option value="new">Newest first</option><option value="old">Oldest first</option></>}
     <option value="name">Name A–Z{discover&&!directory&&((more||offset)?' on page':'')}</option><option value="reverse">Name Z–A{discover&&!directory&&((more||offset)?' on page':'')}</option>
    </select></label>
   </footer>
  </>}
  {(failed||error)&&<p role="alert">{error||'Could not refresh creator details.'} <button onClick={()=>{if(failed)retry();if(error)refresh()}}>Retry</button></p>}
  {popup&&<CreatorPopup key={popup} workspace={workspace} binding={binding} target={popup} close={()=>showPopup('')} onChange={()=>{showPopup('');refresh();if(body)retry(true)}}/>}
  <div className="cn-toast" role="status">{notice}</div>
 </section>
}

'use client'
import {commercialInstagramDisclosure} from '@/lib/release-scope'
import {BrandPermissions} from './brand-permissions'
import { SafetyReportButton } from './authenticated-safety'
import {InviteToCampaign} from './authenticated-invitation'
import {SaveCreator} from './authenticated-shortlists'
import {useEffect,useRef,useState} from 'react'
import {useRouter} from 'next/navigation'
import {changeRelationship,getNetwork} from '@/app/social/actions'
import {relationshipLabels,type NetworkKind,type NetworkList} from '@/lib/foundation/social-input'
import {relationshipActions,type NetworkPerson} from '@/lib/foundation/social-model'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import type {Action,Side} from '@/lib/connections/model'
import {useSocialRefresh} from './use-social-refresh'
import {PublishedPortfolioPreview} from './authenticated-portfolio'

const tabs=[['discover','Discover'],['received','Received'],['sent','Sent'],['connected','Connected'],['blocked','Blocked accounts']] as const
export function AuthorizedConnections({workspace,side,page}:{workspace:string;side:Side;page:string}){
 const router=useRouter()
 const [list,setList]=useState<NetworkList>('discover'),[kind,setKind]=useState<NetworkKind>('all')
 const commercialSearch=page==='Connections'&&list==='discover'&&side!=='creator'
 const fixed=page==='Discover Brands'?'brand':commercialSearch?(side==='brand'?'agent':'brand'):null
 const [query,setQuery]=useState(''),[cursor,setCursor]=useState<(string|null)[]>([null])
 const [rows,setRows]=useState<NetworkPerson[]>([]),[more,setMore]=useState(false),[status,setStatus]=useState('Loading professionals...')
 const [expanded,expand]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const {version,refresh}=useSocialRefresh(workspace)
 const operation=useRef<{key:string;id:string}|null>(null)
 useEffect(()=>{
  let active=true
  const timer=setTimeout(async()=>{
   const result=await getNetwork(workspace,list,fixed??kind,query,cursor.at(-1)??null).catch(()=>null)
   if(!active)return
   if(result?.ok){setRows(result.value.rows);setMore(result.value.more);setStatus(result.value.rows.length?'':'No accounts in this view.')}
   else {setRows([]);setMore(false);setStatus(result?.message??'Connections are temporarily unavailable.');expand('')}
  },query?200:0)
  return ()=>{active=false;clearTimeout(timer)}
 },[workspace,list,fixed,kind,query,cursor,version])
 function select(next:NetworkList){
  setList(next);setCursor([null]);setKind('all');setRows([]);setMore(false);setStatus('Loading professionals...');expand('')
 }
 async function act(row:NetworkPerson,action:Action){
  if(busy)return
  if(action!=='request'&&action!=='accept'&&!window.confirm(action==='block'?'Block this account? Ordinary social access stops immediately.':relationshipLabels[action]+'?'))return
  const key=JSON.stringify([row.participant_id,action,row.revision])
  if(operation.current?.key!==key)operation.current={key,id:crypto.randomUUID()}
  setBusy(true)
  try{
   const result=await changeRelationship(workspace,row.participant_id,action,row.revision,operation.current.id)
   if(result.ok){operation.current=null;setNotice('Connection updated.')}
   else setNotice(result.message)
   setRows([]);expand('');refresh()
  }catch {setNotice('Connection interrupted. Retry to check the same operation.')}
  finally{setBusy(false)}
 }
 return <section className="panel e02-workspace" aria-label="Professional connections">
  {side==='brand'&&page==='Connections'&&<BrandPermissions key={workspace} workspace={workspace} side="brand"/>}
  {page==='Connections' && <div className="audience-tabs" aria-label="Connection lists">{tabs.map(([key,label])=><button key={key} className={list===key?'selected':''} aria-pressed={list===key} onClick={()=>select(key)}>{label}</button>)}</div>}
  <div className="module-toolbar">
   <label className="form-field">{fixed==='brand'?'Search brands':fixed==='agent'?'Search agencies':'Search professionals'}<input placeholder="Name or specialty" className="form-control" value={query} maxLength={120} onChange={e=>{setQuery(e.target.value);setCursor([null]);expand('')}}/></label>
   {commercialSearch&&<a className="small-button primary" href={workspaceHref(workspace,'Discover Creators')+(query?'&term='+encodeURIComponent(query):'')}>Discover Creators</a>}
   {!fixed&&list==='discover'&&<label className="form-field">Participant type<select className="form-control" value={kind} onChange={e=>{setKind(e.target.value as NetworkKind);setCursor([null]);expand('')}}>
    <option value="all">All professionals</option><option value="creator">Creators</option>{side!=='brand'&&<option value="brand">Brands</option>}{side!=='agent'&&<option value="agent">Agencies</option>}
   </select></label>}
  </div>
  {rows.map(row=>{const actions=relationshipActions(row,workspace);return <article className="e02-row directory-entry" key={row.participant_id}><div className="person-heading"><span aria-hidden="true">{row.name.trim().charAt(0).toUpperCase()}</span><h3>{row.name}</h3></div>
   {!row.own_block&&<>{(!fixed||row.category||row.location)&&<p className="person-summary">{[!fixed&&(row.kind==='agent'?'Agency':row.kind==='brand'?'Brand':'Creator'),row.category,row.location].filter(Boolean).join(' · ')}</p>}
    <button className="small-button profile-trigger" aria-expanded={expanded===row.participant_id} onClick={()=>expand(expanded===row.participant_id?'':row.participant_id)}>Professional profile</button>
    {expanded===row.participant_id&&<section aria-label="Professional profile">{row.kind==='creator'&&side==='brand'&&!commercialInstagramDisclosure?<p>Instagram audience &middot; Private<br/>Audience cities &middot; Private</p>:null}<p>{row.description}</p><SafetyReportButton workspace={workspace} target={{kind:'profile',party:{side:row.kind,id:row.participant_id}}} title="profile"/>{row.kind==='creator'&&side==='brand'&&<PublishedPortfolioPreview workspace={workspace} owner={row.participant_id} version={version}/>}</section>}
   </>}
   <div className="e02-actions">{(row.own_block||row.state==='accepted'||row.state==='pending')&&<span className="status-pill">{row.own_block?'Blocked':row.state==='accepted'?'Connected':row.sender===workspace?'Sent':'Received'}</span>}
    {row.can_message&&<button className="small-button" onClick={()=>router.push(workspaceHref(workspace,'Messages')+'&relationship='+row.relationship_id)}>Message</button>}
    {row.kind==='creator'&&side!=='creator'&&!row.own_block&&<><a className="small-button" href={workspaceHref(workspace,'Creator Evaluation')+'&evaluate='+row.participant_id}>Evaluate creator</a><SaveCreator workspace={workspace} creator={row.participant_id}/><InviteToCampaign workspace={workspace} creator={row.participant_id}/></>}
    {actions.filter(a=>a!=='block'&&a!=='remove').map(action=><button className="small-button" key={action} disabled={busy} onClick={()=>void act(row,action)}>{relationshipLabels[action]}</button>)}
   </div>
   {actions.some(a=>a==='block'||a==='remove')&&<details className="relationship-options">
    <summary>Manage connection</summary><div className="campaign-card-actions">
    {actions.filter(a=>a==='block'||a==='remove').map(action=><button type="button" className="small-button" key={action} data-tone="danger" disabled={busy} onClick={()=>void act(row,action)}>{relationshipLabels[action]}</button>)}
    </div></details>}
  </article>})}
  {notice&&<p role="status">{notice}</p>}{status&&<p role="status">{status}</p>}
  {status.startsWith('Unable')&&<button className="small-button" onClick={refresh}>Retry</button>}
  {(cursor.length>1||more)&&<nav aria-label="Connection pages"><button className="small-button" disabled={cursor.length===1} onClick={()=>setCursor(cursor.slice(0,-1))}>Previous</button> {cursor.length} <button className="small-button" disabled={!more||!rows.length} onClick={()=>setCursor([...cursor,rows.at(-1)!.participant_id])}>Next</button></nav>}
 </section>
}

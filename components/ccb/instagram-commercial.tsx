'use client'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import {commercialInstagramDisclosure} from '@/lib/release-scope'
import {useWorkspaceDialog} from './use-workspace-dialog'
import {useSocialRefresh} from './use-social-refresh'
import {linkedCreators} from '@/lib/foundation/commercial-links'
import {useSearchParams} from 'next/navigation'
import {useEffect,useMemo,useCallback,useRef,useState} from 'react'
import {commercialFeatures,changeShortlist} from '@/app/commercial/actions'
import {profile,type DirectoryEntry} from '@/lib/instagram/disclosure'
import {CreatorEvaluation} from './creator-evaluation'
import {CreatorComparison} from './creator-comparison'
import {changeComparison} from '@/lib/creator-comparison/selection'
import type {Match} from '@/lib/brand-matching/scoring'
import {CreatorCard} from './creator-profile'
import {CampaignPicker} from './campaign-picker'
export function CommercialAnalytics({workspace,page,navigate}:{workspace:string;page:string;navigate:(page:string)=>void}){
 const params=useSearchParams()
 const requested=useMemo(()=>linkedCreators(params),[params])
 const [offset,move]=useState(0),[more,next]=useState(false),[loading,wait]=useState(true)
 const pinned=useRef<string[]>([])
 const [evaluation,evaluate]=useState(requested.evaluate)
 const [people,setPeople]=useState<DirectoryEntry[]>([]),[selection,select]=useState<string[]>(requested.compare),[query,search]=useState('')
 const [choice,setChoice]=useState(''),[candidates,setCandidates]=useState<Match[]|null>(null)
 const [total,count]=useState(0),[visible,show]=useState<string[]>([]),[warnings,warn]=useState<string[]>([])
 const [failed,fail]=useState(false)
 const {version}=useSocialRefresh(workspace)
 const lastSearch=useRef('')
 const [notice,message]=useState(''),[revision,reload]=useState(0),[detail,open]=useState('')
 useEffect(()=>{pinned.current=[...selection,evaluation].filter(Boolean)},[selection,evaluation])
 const day=new Date().toISOString().slice(0,10)
 useEffect(()=>{
  let live=true
  if(document.hidden)return
  const key=JSON.stringify([workspace,page,query,offset,choice])
  const clear=()=>{setPeople([]);setCandidates(null);show([]);count(0);warn([]);next(false)}
  if(lastSearch.current!==key){clear();wait(true)}
  fail(false)
  const timer=setTimeout(()=>commercialFeatures(workspace,page,[...new Set(pinned.current)],query,offset,choice).then(rows=>{
   if(!live)return
   if(rows.ok){
    const r=rows.value
    lastSearch.current=key
    if(offset>=r.total&&offset){move(0);return}
    const allowed=new Set(r.rows.map(p=>p.id))
    select(old=>old.filter(id=>allowed.has(id)))
    evaluate(old=>allowed.has(old)?old:'')
    setPeople(old=>JSON.stringify(old)===JSON.stringify(r.rows)?old:r.rows);next(r.more);setCandidates(r.matches);show(r.visible);count(r.total);warn(r.limitations)
   }else {clear();fail(true);warn([rows.message])}
  }).catch(()=>{if(live){clear();fail(true);message('Unable to retrieve current permissions.')}}).finally(()=>{if(live)wait(false)}),query?240:0)
  const reset=()=>{live=false;clearTimeout(timer);lastSearch.current='';open('');clear();wait(true)}
  const revoke=(event:Event)=>{if((event as CustomEvent).detail===workspace)reset()}
  const hide=()=>{if(document.hidden)reset()}
  window.addEventListener('ccb:permissions-changed',revoke)
  document.addEventListener('visibilitychange',hide)
  return ()=>{live=false;clearTimeout(timer);window.removeEventListener('ccb:permissions-changed',revoke);document.removeEventListener('visibilitychange',hide)}
 },[workspace,page,query,offset,revision,choice,version])
 const directory=useMemo(()=>new Map(people.map(row=>[row.id,profile(row,day)])),[people,day])
 const filtered=useMemo(()=>new Map(visible.flatMap(id=>{const p=directory.get(id);return p?[[id,p] as const]:[]})),[directory,visible])
 const visibleMatches=candidates?.filter(row=>filtered.has(row.id))
 const save=async(id:string)=>{
  try{
  const r=await changeShortlist(workspace,{action:'add',members:[id],list:null,revision:'0',operation:crypto.randomUUID()})
  message(r.ok?'Saved to your Creator list.':r.message)
  reload(n=>n+1)
  }catch{message('Unable to save creator. Try again.')}
 }
 const chooseCampaign=useCallback((id:string)=>{setChoice(id);move(0)},[])
 const selected=directory.get(detail)
 const dialog=useWorkspaceDialog(!!selected,()=>open(''),false)
 return <>
 <section className="panel match-browser"><div className="panel-head intelligence-panel-head"><div><h2 className="panel-title">{page==='Creator Comparison'?'Build your comparison':page==='Creator Evaluation'?'Find a creator':'Creator recommendations'}</h2>
</div>
 <button className="small-button" onClick={()=>navigate('Saved Creators')}>Open shortlists</button></div>
 <details><summary>{choice?'Campaign selected':'Match by campaign'}</summary>
 <CampaignPicker workspace={workspace} value={choice} onSelect={chooseCampaign}/></details>
 {(choice||query||evaluation||selection.length>0)&&<button className="small-button" onClick={()=>{setChoice('');setCandidates(null);search('');move(0);message('');select([]);open('');evaluate('')}}>Reset brief and selection</button>}
 {notice&&<p role="status">{notice}</p>}
 <label className="form-field">Search creators<input placeholder="Name, category or location" className="form-control" type="search" maxLength={120} value={query} onChange={e=>{search(e.target.value);move(0)}}/></label>
 {warnings.map(w=><p key={w} role="status">{w}</p>)}
 {loading?<p role="status">Loading current profiles…</p>:failed?null:!filtered.size?<p role="status">No matching creators.</p>:<p>{total} matching creators · {choice?'Campaign fit across eligible profiles':'Sorted by name'}</p>}
 <div className="campaign-card-actions">
 {failed&&<button className="small-button" disabled={loading} onClick={()=>reload(n=>n+1)}>Try again</button>}
 {offset>0&&<button disabled={loading} className="small-button" onClick={()=>move(offset-20)}>Previous creators</button>}
 {more&&<button disabled={loading} className="small-button" onClick={()=>move(offset+20)}>Next creators</button>}</div>
 {page==='Creator Comparison'&&filtered.size>0&&<div className="match-options" role="group" aria-label="Choose creators to compare">
 {[...filtered].map(([id,p])=>{
  const chosen=selection.includes(id)
  return <button key={id} aria-pressed={chosen} disabled={!chosen&&selection.length>=4} onClick={()=>select(old=>changeComparison(old,directory,id))}>
   <span>{p.row.name}</span><small>{[...p.row.fields.category,...p.row.fields.location].join(' \u00b7 ')||'Creator'}</small>
   <b aria-hidden="true">{chosen?'\u2713':'+'}</b>
  </button>
 })}</div>}
 {filtered.size>0&&page!=='Creator Comparison'&&page!=='Creator Evaluation'&&<>
 {choice&&!loading&&!candidates&&<p>Matching requires a compatible current brief.</p>}
 <div className="creator-directory related-creators"><div className="creator-grid">
  {[...filtered].map(([id,p])=>{
   const match=visibleMatches?.find(row=>row.id===id)
   const identity={name:p.row.name,category:p.row.fields.category.join(' · '),location:p.row.fields.location.join(' · '),
    description:null,languages:p.row.fields.language,photo:null,verified:false,username:null,state:'',metrics:[]}
   return <CreatorCard key={id} row={identity} href={workspaceHref(workspace,'Discover Creators')+'&creator='+id}
    tools={<button type="button" className="text-action" onClick={()=>open(id)}>Review</button>}>
    {choice&&match&&<div className="match-summary">
     <strong>{match.group}</strong>
     {match.score&&<span>Evidence coverage · {Math.round(100*match.score.coverage)}%</span>}
     {match.checks.length>0&&<details><summary>Checks</summary>{match.checks.map(c=><p key={c.key}>{c.key} · {c.status} · {c.detail}</p>)}</details>}
    </div>}
    {commercialInstagramDisclosure&&p.row.values.followers!=null&&<p>Followers · {p.row.values.followers}</p>}
   </CreatorCard>
  })}
 </div></div></>}
 {selected&&<div className="dialog-backdrop"><section ref={dialog.panel} className="dialog-card" role="dialog" aria-modal="true" aria-label="Professional profile"><h2>{selected.row.name}</h2>
 <p>{[...selected.row.fields.category,...selected.row.fields.location].join(' · ')}</p>{selected.row.values.followers!==undefined&&<p>Followers · {selected.row.values.followers}</p>}
 <a className="small-button primary" href={workspaceHref(workspace,'Discover Creators')+'&creator='+detail}>View Full Profile</a>
 <button className="small-button" onClick={()=>{select(old=>changeComparison(old,directory,detail));open('')}} disabled={!selection.includes(detail)&&selection.length>=4}>{selection.includes(detail)?'Remove from comparison':'Add to comparison'}</button>
 <button className="small-button" onClick={()=>{open('');void save(detail)}}>Save creator</button>
 <button className="small-button" onClick={()=>open('')}>Close</button></section></div>}
 </section>
 {page==='Creator Evaluation'&&<CreatorEvaluation completed={people.find(p=>p.id===evaluation)?.completedWork} authenticated directory={directory} brand={workspace} day={day} id={directory.has(evaluation)?evaluation:''} select={evaluate}
  outcomes={new Map(people.flatMap(p=>p.outcomes?[[p.id,p.outcomes] as const]:[]))} saved={people.filter(p=>p.saved).map(p=>p.id)} compared={selection} open={open} compare={id=>select(old=>changeComparison(old,directory,id))} save={save}/>}
 <CreatorComparison authenticated directory={directory} selected={selection.filter(id=>directory.has(id))} saved={people.filter(p=>p.saved).map(p=>p.id)} day={day}
 toggle={(id,replace)=>select(old=>changeComparison(old,directory,id,replace))} save={save} open={open}
 matches={candidates?new Map(candidates.map(m=>[m.id,m])):undefined} matching={()=>navigate('Recommended Creators')}/>
 </>
}

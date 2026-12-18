'use client'
import {useWorkspaceDialog} from './use-workspace-dialog'
import {linkedCreators} from '@/lib/foundation/commercial-links'
import {useSearchParams} from 'next/navigation'
import {useEffect,useMemo,useCallback,useRef,useState} from 'react'
import {commercialFeatures,changeShortlist} from '@/app/commercial/actions'
import {profile,type DirectoryEntry} from '@/lib/instagram/disclosure'
import {CreatorEvaluation} from './creator-evaluation'
import {CreatorComparison} from './creator-comparison'
import {changeComparison} from '@/lib/creator-comparison/selection'
import type {Match} from '@/lib/brand-matching/scoring'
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
 const [notice,message]=useState(''),[revision,reload]=useState(0),[detail,open]=useState('')
 useEffect(()=>{pinned.current=[...selection,evaluation].filter(Boolean)},[selection,evaluation])
 const day=new Date().toISOString().slice(0,10)
 useEffect(()=>{
  let live=true
  fail(false);setPeople([]);setCandidates(null);show([]);count(0);warn([]);next(false);wait(true)
  const timer=setTimeout(()=>commercialFeatures(workspace,page,[...new Set(pinned.current)],query,offset,choice).then(rows=>{
   if(!live)return
   if(rows.ok){
    const r=rows.value
    if(offset>=r.total&&offset){move(0);return}
    const allowed=new Set(r.rows.map(p=>p.id))
    select(old=>old.filter(id=>allowed.has(id)))
    evaluate(old=>allowed.has(old)?old:'')
    setPeople(r.rows);next(r.more);setCandidates(r.matches);show(r.visible);count(r.total);warn(r.limitations)
   }else {fail(true);warn([rows.message])}
  }).catch(()=>{if(live){fail(true);message('Unable to retrieve current permissions.')}}).finally(()=>{if(live)wait(false)}),180)
  const reset=()=>{open('');setPeople([]);setCandidates(null);reload(n=>n+1)}
  window.addEventListener('focus',reset)
  return ()=>{live=false;clearTimeout(timer);window.removeEventListener('focus',reset)}
 },[workspace,page,query,offset,revision,choice])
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
 <section className="panel match-browser"><div className="panel-head intelligence-panel-head"><div><h2 className="panel-title">{page==='Creator Comparison'?'Build your comparison':page==='Creator Evaluation'?'Find a creator':'Match creators to a campaign'}</h2>
 <p className="panel-description">Only shared profile details are shown. Unavailable metrics are excluded from comparisons.</p></div>
 <button className="small-button" onClick={()=>navigate('Saved Creators')}>Open shortlists</button></div>
 <details open={page!=='Creator Comparison'&&page!=='Creator Evaluation'}><summary>{choice?'Campaign selected':'Match by campaign'}</summary>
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
 {page!=='Creator Comparison'&&page!=='Creator Evaluation'&&<>
 {choice&&!loading&&!candidates&&<p>Matching requires a compatible current brief.</p>}
 <div className="table-wrap"><table className="data-table"><thead><tr><th>Creator</th><th data-numeric="">Followers</th><th>Campaign fit</th><th data-numeric="">Evidence coverage</th><th>Checks</th></tr></thead>
 <tbody>{(visibleMatches??Array.from(filtered.keys(),id=>({id,group:'Choose campaign',checks:[],score:null}))).map(row=>{
  const p=filtered.get(row.id)
  return p&&<tr key={row.id}><td><button className="small-button" onClick={()=>open(row.id)}>{p.row.name}</button></td>
  <td data-numeric="">{p.row.values.followers??'Unavailable'}</td><td>{row.group}</td><td data-numeric="">{row.score?Math.round(100*row.score.coverage)+'%':'—'}</td><td>{row.checks.map(c=>c.key+' '+c.status+' '+c.detail).join(' · ')}</td></tr>
 })}</tbody></table></div></>}
 {selected&&<div className="dialog-backdrop"><section ref={dialog.panel} className="dialog-card" role="dialog" aria-modal="true" aria-label="Professional profile"><h2>{selected.row.name}</h2>
 <p>{[...selected.row.fields.category,...selected.row.fields.location].join(' · ')}</p><p>Followers · {selected.row.values.followers??'Unavailable'}</p>
 <button className="small-button" onClick={()=>{select(old=>changeComparison(old,directory,detail));open('')}} disabled={!selection.includes(detail)&&selection.length>=4}>{selection.includes(detail)?'Remove from comparison':'Add to comparison'}</button>
 <button className="small-button" onClick={()=>{open('');void save(detail)}}>Save creator</button>
 <button className="small-button" onClick={()=>open('')}>Close</button></section></div>}
 </section>
 {page==='Creator Evaluation'&&<CreatorEvaluation authenticated directory={directory} brand={workspace} day={day} id={directory.has(evaluation)?evaluation:''} select={evaluate}
  outcomes={new Map(people.flatMap(p=>p.outcomes?[[p.id,p.outcomes] as const]:[]))} saved={people.filter(p=>p.saved).map(p=>p.id)} compared={selection} open={open} compare={id=>select(old=>changeComparison(old,directory,id))} save={save}/>}
 <CreatorComparison authenticated directory={directory} selected={selection.filter(id=>directory.has(id))} saved={people.filter(p=>p.saved).map(p=>p.id)} day={day}
 toggle={(id,replace)=>select(old=>changeComparison(old,directory,id,replace))} save={save} open={open}
 matches={candidates?new Map(candidates.map(m=>[m.id,m])):undefined} matching={()=>navigate('Recommended Creators')}/>
 </>
}

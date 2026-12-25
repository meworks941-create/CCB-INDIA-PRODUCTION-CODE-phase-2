'use client'

import {useSearchParams} from 'next/navigation'
import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,Check,Clock3,Ellipsis,Flag,LockKeyhole,PencilLine,ShieldCheck,Star,ArrowDownWideNarrow} from 'lucide-react'
import {reportIncident,reviewWork,workspaceReviews} from '@/app/commercial/actions'
import {reviewPolicy,validFeedback} from '@/lib/reputation/model'
import {ratingSummary,type Collaboration} from '@/lib/reputation/workspace'
import {Avatar,Cover} from './profile-media'
import {ReportDialog} from './reporting'
import {MessagingProfile} from './messaging-profile'
import './reviews.css'

const tabs=['Received','Given','To review'] as const
type Tab=typeof tabs[number]
const levels=['Poor','Fair','Good','Very good','Excellent']
const date=(value:string)=>new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
const policy='Reviews stay private until both sides submit or 14 days have passed since completion.'

function Stars({rating}:{rating:number}){
 return <span className="rv-stars" role="img" aria-label={rating.toFixed(1)+' out of 5 stars'}>
  {levels.map((label,i)=><span key={label}><Star aria-hidden/><span style={{width:Math.max(0,Math.min(1,rating-i))*100+'%'}}><Star aria-hidden fill="currentColor"/></span></span>)}
 </span>
}
function Summary({rows}:{rows:Collaboration[]}){
 const {count,average}=ratingSummary(rows)
 return <section className="rv-panel rv-score">
  <h2>Your rating</h2>
  {average===null?<p>No reviews yet</p>:<>
   <div className="rv-line"><strong>{average.toFixed(1)}</strong><Stars rating={average}/></div>
   <p>{count} {count===1?'review':'reviews'} received</p>
  </>}
 </section>
}

// Only mounted for the current participant's own professional profile.
export function PersonalReputation({workspace}:{workspace:string}){
 const [rows,set]=useState<Collaboration[]>()
 useEffect(()=>{
  let current=true
  void workspaceReviews(workspace).then(result=>{
   if(current&&result.ok)set(result.value)
  }).catch(()=>{ /* Optional profile section stays hidden on failure. */ })
  return ()=>{current=false}
 },[workspace])
 const published=rows?.filter(r=>r.received?.published)
 if(!rows||!published?.length)return null
 return <section className="rv rv-personal">
  <Summary rows={rows}/>
   {published?.slice(0,2).map(r=><article key={r.id} className="rv-panel">
    <strong>{r.name}</strong> <Stars rating={r.received!.rating}/><p>{r.received!.feedback}</p>
   </article>)}
   <a href={'/?participant='+encodeURIComponent(workspace)+'&page=Reviews'}>View all reviews <ArrowUpRight size={16}/></a>

 </section>
}

type Draft={rating:number;text:string;operation:string}
function Editor({row,draft,update,busy,submit,error}:{row:Collaboration;draft:Draft;update:(change:Partial<Draft>)=>void;busy:boolean;submit:()=>void;error:string}){
 const [hover,preview]=useState(0)
 const value=hover||draft.rating
 return <form className="rv-panel rv-editor" onSubmit={e=>{e.preventDefault();submit()}}>
  <Cover id={'campaign-'+row.id}/>
  <div className="rv-line rv-partner"><Avatar id={row.partner} name={row.name} brand={row.kind==='brand'}/>
   <div><h2>{row.name}</h2><p>{row.campaign}</p></div>
  </div>
  <h2>How was it working with {row.name}?</h2>
  <fieldset disabled={busy} onMouseLeave={()=>preview(0)}>
   <legend className="sr-only">Your rating</legend>
   {levels.map((label,i)=><label key={label} onMouseEnter={()=>preview(i+1)}>
    <input type="radio" name="rating" value={i+1} checked={draft.rating===i+1} aria-label={(i+1)+' '+(i?'stars':'star')+' · '+label}
     onChange={()=>update({rating:i+1})}/>
    <Star aria-hidden strokeWidth={1.6} className={value>i?'filled':''} fill={value>i?'currentColor':'none'}/>
   </label>)}
   <span>{levels[value-1]}</span>
  </fieldset>
  <label className="rv-feedback">Your feedback
   <textarea value={draft.text} disabled={busy} onChange={e=>update({text:e.target.value})} maxLength={reviewPolicy.maxText} rows={5} placeholder="What went well? What could be better?"/>
  </label>
  <div className="rv-line rv-submit"><span>{draft.text.length} / {reviewPolicy.maxText}</span>
   <button className="primary" disabled={busy||!validFeedback(draft)}>{busy?'Submitting…':error?'Retry submission':'Submit review'}</button>
  </div>
  {error&&<p role="alert">{error}</p>}
 </form>
}

function Actions({profile,report}:{profile:()=>void;report?:()=>void}){
 const ref=useRef<HTMLDetailsElement>(null)
 useEffect(()=>{
  const outside=(e:Event)=>{if(ref.current?.open&&!ref.current.contains(e.target as Node))ref.current.open=false}
  document.addEventListener('pointerdown',outside)
  return ()=>document.removeEventListener('pointerdown',outside)
 },[])
 return <details ref={ref} onKeyDown={e=>{if(e.key==='Escape'){ref.current!.open=false;ref.current!.querySelector('summary')?.focus()}}}
  onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}>
  <summary aria-label="Review actions"><Ellipsis/></summary>
  <div onClick={()=>{ref.current!.open=false}}>
   <button onClick={profile}>View profile <ArrowUpRight size={16}/></button>
   {report&&<button onClick={report}><Flag size={16}/>Report review</button>}
  </div>
 </details>
}

const empty={Received:'No reviews yet',Given:"You haven't submitted any reviews yet.",'To review':"You're all caught up."}
const blank:Draft={rating:0,text:'',operation:''}
export function WorkspaceReviews({workspace,binding,side}:{workspace:string;binding:string;side:'creator'|'brand'}){
 const [rows,set]=useState<Collaboration[]>(),[problem,fail]=useState(''),[version,refresh]=useState(0)
 const query=useSearchParams()
 const [tab,select]=useState<Tab>(query.get('reviews')==='pending'?'To review':'Received'),[order,sort]=useState('Newest first'),[limit,more]=useState(8)
 const [target,choose]=useState(''),[profile,open]=useState(''),[report,flag]=useState('')
 const [drafts,save]=useState<Record<string,Draft>>({}),[busy,lock]=useState(false),[error,warn]=useState(''),[notice,notify]=useState('')
 const sending=useRef(false)
 const list=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  let current=true
  void workspaceReviews(workspace).then(result=>{
   if(!current)return
   if(result.ok){set(result.value);fail('')}
   else{set(undefined);fail(result.message)}
  }).catch(()=>{if(current)fail('Unable to refresh reviews.')})
  return ()=>{current=false}
 },[workspace,version])
 const pending=rows?.filter(r=>r.eligible)??[]
 const editing=tab==='To review'?(pending.length===1?pending[0]:pending.find(r=>r.id===target)):undefined
 const key=tab==='Given'?'given':'received'
 const filtered=tab==='To review'?pending:rows?.filter(r=>r[key]).sort((a,b)=>{
  const diff=a[key]!.rating-b[key]!.rating
  const newest=(key==='given'?b.submitted??b.completed:b.completed).localeCompare(key==='given'?a.submitted??a.completed:a.completed)
  return order==='Oldest first'?-newest:order==='Highest rating'?-diff||newest:order==='Lowest rating'?diff||newest:newest
 })??[]
 const draft=editing?drafts[editing.id]??blank:blank
 function change(next:Tab,id=''){
  if(sending.current)return
  choose(id);select(next);more(8);warn('');notify('')
  if(id)requestAnimationFrame(()=>list.current?.focus())
 }
 async function submit(){
  if(!editing||!validFeedback(draft)||sending.current)return
  sending.current=true;lock(true);warn('')
  const reply=await reviewWork(workspace,editing.id,{rating:draft.rating,text:draft.text},draft.operation).catch(()=>null)
  sending.current=false;lock(false)
  if(!reply?.ok&&!reply?.message.includes('already been submitted')){
   warn(reply?.message??'Could not confirm submission. Your feedback is saved here.')
   return
  }
  set(current=>current?.map(r=>r.id===editing.id?{...r,eligible:false}:r))
  change('Given',editing.id)
  notify(reply?.ok?'Review submitted.':reply.message)
  refresh(v=>v+1)
 }
 const opportunity=(r:Collaboration,compact=false)=><article className="rv-panel rv-opportunity" key={r.id}>
  {!compact&&<><h2>To review</h2><Cover id={'campaign-'+r.id}/></>}
  <div className="rv-line rv-partner"><Avatar id={r.partner} name={r.name} brand={r.kind==='brand'}/><div>
   <h3>{r.name}</h3><p>{r.campaign}</p><small>Completed {date(r.completed)}</small>
  </div></div>
  <button className="primary" onClick={()=>change('To review',r.id)}><PencilLine size={18}/>Write review</button>
 </article>
 const visible=target&&!editing?[...filtered.filter(r=>r.id===target),...filtered.filter(r=>r.id!==target)]:filtered
 return <section className="rv" aria-label="Verified reviews">
  <h1>Reviews</h1>
  <div className="rv-grid">
   <div>
    <div className="rv-toolbar"><nav aria-label="Review sections">{tabs.map(t=>
     <button key={t} disabled={busy} aria-pressed={tab===t} onClick={()=>change(t)}>{t}{t==='To review'&&pending.length>0&&<b>{pending.length}</b>}</button>)}</nav>
     {tab!=='To review'&&<label title={tab==='Given'?'By submission date or rating':'By collaboration completion date or rating'}><ArrowDownWideNarrow size={17}/><select aria-label="Sort reviews" value={order} onChange={e=>{choose('');sort(e.target.value);more(8)}}>
      {['Newest first','Oldest first','Highest rating','Lowest rating'].map(o=><option key={o}>{o}</option>)}</select></label>}
    </div>
    <div className="rv-list" ref={list} tabIndex={-1}>
     {notice&&<p role="status">{notice}</p>}
     {problem&&<p role="alert">{problem} <button onClick={()=>{fail('');refresh(v=>v+1)}}>Retry</button></p>}
     {!rows?!problem&&<div role="status" aria-label="Loading reviews" className="rv-skeleton"/>:
      editing?<>{pending.length>1&&<button disabled={busy} onClick={()=>change(tab)}>← All opportunities</button>}
       <Editor key={editing.id} row={editing} draft={draft} busy={busy} submit={submit} error={error} update={v=>{
        warn('');save({...drafts,[editing.id]:{...draft,...v,operation:crypto.randomUUID()}})
       }}/></>:!filtered.length?<div className="rv-panel rv-empty"><ShieldCheck size={30}/><h2>{empty[tab]}</h2>
       {tab!=='To review'&&!!pending.length&&<button onClick={()=>change('To review')}>View pending reviews</button>}</div>:
      visible.slice(0,limit).map(r=>{
       if(tab==='To review')return opportunity(r,true)
       const entry=r[key]!,given=key==='given'
       const show=()=>open(r.partner)
       return <article className="rv-panel rv-card" key={r.id}>
        <button className="rv-face" aria-label={'View '+r.name+' profile'} onClick={show}><Avatar id={r.partner} name={r.name} brand={r.kind==='brand'}/></button>
        <div className="rv-identity">
         <button onClick={show}>{r.name}</button>
         <p>{r.campaign}</p>
         <small><ShieldCheck size={15}/>{r.kind==='brand'?'Brand':'Creator'} · Verified collaboration</small>
        </div>
        <div className="rv-meta"><time dateTime={given?r.submitted:r.completed}>{given&&r.submitted?date(r.submitted):'Completed '+date(r.completed)}</time>
         <Actions profile={show} report={given?undefined:()=>flag(entry.id)}/></div>
        <div className="rv-body">
         <div className="rv-line"><Stars rating={entry.rating}/>{given&&<span className="rv-status" data-published={entry.published}>
          {entry.published?<><Check size={16}/>Published</>:<><Clock3 size={16}/>Awaiting publication</>}</span>}</div>
         <p>{entry.feedback}</p>
         {!entry.published?<small><LockKeyhole size={15}/>{policy}</small>:
          r.given?.published&&r.received&&<button onClick={()=>change(given?'Received':'Given',r.id)}>View {given?'their':'your'} review <ArrowUpRight size={16}/></button>}
        </div>
       </article>
      })}
     {!editing&&visible.length>limit&&<button onClick={()=>more(n=>n+8)}>Show more</button>}
    </div>
   </div>
   {rows&&<aside><Summary rows={rows}/>
    {editing?<section className="rv-panel rv-details">
     <h2><ShieldCheck/>Completed collaboration</h2>
     <p>Completed <time dateTime={editing.completed}>{date(editing.completed)}</time></p>
     <small><LockKeyhole size={19}/>{policy}</small>
    </section>:tab!=='To review'&&!!pending.length&&opportunity(pending[0])}
   </aside>}
  </div>
  {profile&&<MessagingProfile workspace={workspace} binding={binding} side={side} id={profile} pair={null} close={()=>open('')} changed={()=>open('')} version={0} manage={false}/>}
  {report&&<ReportDialog close={()=>flag('')} draft={{title:'review',target:{kind:'review',review:report}}} source={{submit:async input=>{
   const result=await reportIncident(workspace,input)
   if(!result.ok)throw Error(result.message)
   return result.value
  }}}/>}
 </section>
}

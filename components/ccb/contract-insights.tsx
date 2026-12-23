'use client'
import {displayDate} from '@/lib/foundation/display-date'
import {useSearchParams} from 'next/navigation'
import {useState,useEffect} from 'react'
import {DeliveryReport} from './delivery-report'
import {contractHistory} from '@/app/professional/history'
import {historyModes} from '@/lib/foundation/contract-history'
import {CampaignPicker} from './campaign-picker'
import {indiaDay,rupees} from '@/lib/foundation/professional'
type Records=NonNullable<Awaited<ReturnType<typeof contractHistory>>>
export const insightPages=Object.keys(historyModes)
export function ContractInsights({workspace,page,go}:{workspace:string;page:string;go:(p:string)=>void}){
 const requested=useSearchParams().get('campaign')??''
 const [campaign,selectCampaign]=useState(requested)
 const [rows,setRows]=useState<Records|null>(null),[issue,setIssue]=useState(''),[revision,reload]=useState(0)
 const [after,move]=useState(0),[name,search]=useState(''),[from,start]=useState(''),[through,end]=useState(''),[status,choose]=useState('')
 const passport=page==='Passport',rates=page==='Rate intelligence',conflicts=page==='Conflicts',report=page==='Campaign Analytics'||page==='Campaign reporting'||page==='Affiliate & Attribution'
 useEffect(()=>{
  let live=true
  setRows(null);setIssue('')
  const refresh=()=>{setRows(null);reload(n=>n+1)}
  const timer=setTimeout(()=>{
   if(from&&through&&from>through){setIssue('Choose an end date on or after the start.');return}
   contractHistory(workspace,page,name,from,through,status,after).then(r=>{if(live){if(r)setRows(r);else setIssue('History unavailable. Refresh to retry.')}}).catch(()=>{if(live)setIssue('Unable to load contracts.')})
  },180)
  window.addEventListener('focus',refresh)
  return ()=>{live=false;clearTimeout(timer);window.removeEventListener('focus',refresh)}
 },[workspace,page,revision,after,name,from,through,status])
 const shown=rows?.rows??[]
 const [focus,focusOn]=useState<'completed'|'approved'|'published'>('completed')
 const total=shown.reduce((n,r)=>n+r.progress.total,0)
 const measured=shown.reduce((n,r)=>n+r.progress[focus],0)
 return <section className="panel panel-spaced contract-history" aria-label="Contract history"><h2 className="panel-title">{passport?'Verified collaboration history':rates?'Agreed package amounts':conflicts?'Overlapping delivery dates':report?'Campaign fulfillment':'Commercial activity'}</h2>
 <p>{passport?'Only completed platform agreements appear here.':rates?'Historical commitments, independent of payments or market prices.':conflicts?'Shared deadlines across your active agreements are advisory. Other organizations and private Creator schedules are excluded.':report?'Delivery and publication evidence are separate. No sales or conversion source is connected.':page==='Intelligence feed'?'Overdue counts first, then the next outstanding deadline.':'Totals reflect your filters.'}</p>
 <div className="toolkit-form-grid" onChange={()=>move(0)}><label>Search agreements<input type="search" maxLength={120} value={name} onChange={e=>search(e.target.value)}/></label>
 <label>Accepted from (IST)<input type="date" value={from} max={through} onChange={e=>start(e.target.value)}/></label>
 <label>Through (IST)<input type="date" value={through} min={from} onChange={e=>end(e.target.value)}/></label>
 {!passport&&<label>Status<select value={status} onChange={e=>choose(e.target.value)}><option value="">All</option>{['confirmed','in-progress','completed','cancelled'].map(x=><option key={x}>{x}</option>)}</select></label>}
 {(name||from||through||status)&&<button className="small-button" onClick={()=>{search('');choose('');start('');end('');move(0)}}>Reset filters</button>}</div>
 {issue&&<p role="alert">{issue}</p>}{!rows&&!issue&&<p>Loading agreements…</p>}
 {rows&&!shown.length&&<p className="empty-state">{name||from||through||status?'No agreements match these filters.':conflicts?'No overlapping delivery dates on this page.':'No agreements to show here yet.'}</p>}
 {report&&<><CampaignPicker workspace={workspace} value={campaign} onSelect={selectCampaign}/>
 {campaign&&<DeliveryReport key={campaign} workspace={workspace} campaign={campaign}/>}</>}
 {!rates&&total>0&&<section className="ig-live" aria-label="Delivery comparison">
  <div className="ig-head"><h3>Delivery across these agreements</h3><select value={focus} aria-label="Compare delivery" onChange={e=>focusOn(e.target.value as typeof focus)}>
    <option value="completed">Fulfilled</option><option value="approved">Approved</option><option value="published">Published</option></select></div>
  <p>{measured} of {total} deliverables on this page.</p>
  {shown.filter(x=>x.progress.total>0).map(x=><a key={x.id} className="ig-agreement" href={'#agreement-'+x.id}>
   <span>{x.campaign} · {x.partner}</span>
   <progress aria-label={x.campaign+' '+focus} value={x.progress[focus]} max={x.progress.total}/>
   <strong>{x.progress[focus]} / {x.progress.total}</strong></a>)}
 </section>}
 {shown.map(x=><article id={'agreement-'+x.id} key={x.id}><h3>{x.campaign} · {x.partner}</h3>
 <p className="contract-date">{displayDate(x.acceptedAt)} · Agreement v{x.agreementVersion} · {x.lifecycle}</p>
 {(page==='Relationships'||page==='Creator CRM')&&<p>{x.finished} completed of {x.agreements} matching agreements with this creator</p>}
 {report&&<button type="button" className="small-button" onClick={()=>selectCampaign(x.campaignId)}>View campaign report</button>}
 {x.deadline&&<p>Next outstanding deadline · {displayDate(x.deadline)}</p>}
 {rates&&x.amount!==null?<p>₹{rupees(x.amount)} agreed · {x.progress.total} deliverables</p>:<dl className="delivery-stats">{[['Fulfilled',x.progress.completed+' of '+x.progress.total],['Approved',x.progress.approved],['Published',x.progress.published],['Overdue',x.overdue]].map(([name,total])=><div key={name}><dt>{name}</dt><dd>{total}</dd></div>)}</dl>}
 {page==='Affiliate & Attribution'&&<p>Instagram attribution requires a separate campaign release. Creator discovery access does not include campaign results.</p>}
 {!rates&&<details open={conflicts}><summary>Delivery details</summary>{x.units.map(u=><p key={u.id}>{u.title} · {u.state} · {u.dueDate?displayDate(u.dueDate):'No deadline'} {conflicts&&u.dueDate&&u.simultaneous>1?' · Multiple commitments on this date':''}</p>)}</details>}</article>)}
 <div className="campaign-card-actions">{after>0&&<button className="small-button" onClick={()=>move(after-10)}>Previous agreements</button>}
 {rows?.more&&<button className="small-button" onClick={()=>move(after+10)}>Next agreements</button>}
 <button className="small-button" onClick={()=>reload(x=>x+1)}>Refresh history</button>
 <button className="small-button" onClick={()=>go('Collaborations')}>Manage collaborations</button>
 <button className="small-button" onClick={()=>go(passport?'Earnings':'Campaign Payments')}>Payment records</button>
 {!passport&&!report&&<button className="small-button" onClick={()=>go('Campaign reporting')}>Campaign reports</button>}</div></section>
}


'use client'
import {displayDate} from '@/lib/foundation/display-date'
import './visual-insights.css'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'

import { useEffect, useState } from 'react'
import { campaignPage, saveCampaign, transitionCampaign, campaignHistory } from '@/app/commercial/actions'
import { CampaignComposer } from './campaign-composer'
import { allowedCampaignTransitions } from '@/lib/campaigns/lifecycle'
import { formatCampaignBudget } from '@/lib/campaigns/money'
import type { Campaign } from '@/lib/ccb-data'

function History({workspace,id}:{workspace:string;id:string}){
  const [data,setData]=useState<Extract<Awaited<ReturnType<typeof campaignHistory>>,{ok:true}>['value']|null>(null)
  const [error,setError]=useState(false)
  async function load(before:string|null){
    const result=await campaignHistory(workspace,id,before).catch(()=>null)
    setError(!result?.ok)
    if(result?.ok)setData(result.value)
  }
  return <details onToggle={event=>{if(event.currentTarget.open)void load(null)}}><summary>Revision history</summary>
    {error&&<p>History unavailable.</p>}
    {data?.rows.map(r=><p key={r.revision}>{r.title} · Revision {r.revision} · Requirements {r.requirements} · {r.status??'Edited'}</p>)}
    {data?.more&&<button className="small-button" onClick={()=>load(data.rows.at(-1)!.revision)}>Older revisions</button>}
  </details>
}
export function AuthenticatedCampaigns({workspace,name,side,canEdit}:{
  workspace:string;name:string;side:'brand'|'agent';canEdit:boolean
}){
  const [query,setQuery]=useState(''),[cursor,setCursor]=useState<{at:string;id:string}|null>(null)
  const [result,setResult]=useState<{rows:Campaign[];more:boolean}|null>(null)
  const [error,setError]=useState(''),[message,setMessage]=useState(''),[version,setVersion]=useState(0)
  const [editor,setEditor]=useState<Campaign|null|undefined>(undefined),[busy,setBusy]=useState(false)
  useEffect(()=>{
    if(!canEdit)return
    const start=()=>setEditor(current=>current===undefined?null:current)
    const url=new URL(window.location.href)
    if(url.searchParams.get('create')==='1'){
      url.searchParams.delete('create')
      window.history.replaceState(window.history.state,'',url)
      start()
    }
    window.addEventListener('ccb:create-campaign',start)
    return ()=>window.removeEventListener('ccb:create-campaign',start)
  },[canEdit])
  useEffect(()=>{
    let live=true
    setResult(null);setError('')
    const timer=setTimeout(()=>{campaignPage(workspace,query,cursor).then(response=>{
      if(!live)return
      if(response.ok)setResult(response.value)
      else setError(response.message)
    }).catch(()=>{if(live)setError('Unable to load campaigns.')})},150)
    return ()=>{live=false;clearTimeout(timer)}
  },[workspace,query,cursor,version])
  const reload=()=>{setCursor(null);setVersion(value=>value+1)}
  const advance=async(row:Campaign,next:string)=>{
    if(busy||!row.revision)return
    if(!confirm('Change '+row.title+' from '+row.status+' to '+next+'?'))return
    setBusy(true)
    try{
      const response=await transitionCampaign(workspace,row.id,row.revision,next,crypto.randomUUID())
      setMessage(response.ok?'Campaign updated.':response.message)
      if(response.ok)reload()
    }catch{setMessage('Unable to update the campaign.')}finally{setBusy(false)}
  }
  const submit=async(row:Campaign,mode:'draft'|'publish')=>{
    try{
      const response=await saveCampaign(workspace,row,mode,crypto.randomUUID())
      setMessage(response.ok?'Campaign saved.':response.message)
      if(response.ok)reload()
      return response.ok
    }catch{setMessage('Unable to save this campaign.');return false}
  }
  const last=result?.rows.at(-1)
  const [filter,choose]=useState<{source:typeof result;status:string}>()
  const active=filter?.source===result?filter.status:''
  const rows=result?.rows??[]
  const groups=Array.from(new Set(rows.map(row=>row.status))).map(status=>({status,count:rows.filter(row=>row.status===status).length}))
  const visible=active?rows.filter(row=>row.status===active):rows
  return <>
    <div className="panel-head campaign-search"><label className="form-field">Search campaigns<input className="form-control" type="search" placeholder="Find a campaign" maxLength={120} value={query} onChange={e=>{setQuery(e.target.value);setCursor(null)}}/></label>
      {canEdit&&<button className="small-button primary" onClick={()=>{setMessage('');setEditor(null)}}>Create campaign</button>}
    </div>
    {message&&<p role="status">{message}</p>}
    {!!rows.length&&<section className="panel vi-pipeline" aria-label="Campaigns on this page">
     <div><strong>{rows.length}</strong><span>{rows.length===1?'Campaign':'Campaigns'} on this page</span></div>
     <div><strong>{rows.reduce((n,row)=>n+row.creators,0)}</strong><span>Planned creator slots</span></div>
     <div className="vi-filters">{groups.map(({status,count})=><button type="button" className="vi-control" key={status}
      disabled={groups.length===1} aria-pressed={active===status} onClick={()=>choose(active===status?undefined:{source:result,status})}>
      <span>{status} <b>{count}</b></span><i><b style={{width:(100*count/rows.length)+'%'}}/></i></button>)}
      {active&&<button type="button" className="text-action" onClick={()=>choose(undefined)}>Show all</button>}</div>
    </section>}
    <section className="campaign-list managed-campaigns">
      {visible.map(row=><article className="campaign-card" key={row.id}><div className="campaign-brand-mark">{name.slice(0,1)}</div>
        <div className="campaign-main"><h3>{row.title}</h3><p>{row.description}</p><div className="campaign-meta">
          <span>{row.category}</span><span>{row.city}</span><span>{row.creators} planned creator slots</span><span>{row.objective}</span>
          {row.deadline&&<span>Deadline {displayDate(row.deadline)}</span>}</div><History workspace={workspace} id={row.id}/>
 <div className="campaign-card-actions"><a className="small-button" href={workspaceHref(workspace,'Campaign reporting')+'&campaign='+row.id}>Campaign report</a>
 {['Draft','Open','Active'].includes(row.status)&&<a className="small-button" href={workspaceHref(workspace,'Budget optimizer')+'&campaign='+row.id}>Plan budget</a>}</div></div>
        <div className="campaign-budget">{formatCampaignBudget(row)}<span>Budget ceiling</span><div className="campaign-card-actions">
          <span className={'status-pill '+row.status.toLowerCase()}>{row.status}</span>
          {canEdit&&['Draft','Open'].includes(row.status)&&<button className="small-button" onClick={()=>setEditor(row)}>Edit</button>}
          {canEdit&&allowedCampaignTransitions(row.status).length>0&&<details className="campaign-options"><summary>Manage status</summary><div className="campaign-card-actions">{allowedCampaignTransitions(row.status).map(next=><button key={next} data-tone={next==='Cancelled'?'danger':undefined} className="small-button" disabled={busy}
            onClick={()=>next==='Open'?setEditor(row):advance(row,next)}>{{Open:'Review & publish',Active:'Close applications',Completed:'Mark completed',Cancelled:'Cancel campaign',Archived:'Archive campaign',Draft:'Draft'}[next]}</button>)}</div></details>}
        </div></div></article>)}
      {!result?.rows.length&&<div className="empty-state" role="status">{error||(!result?'Loading campaigns…':query?'No matching campaigns':'No campaigns in this workspace yet.')}</div>}
    </section>
    {cursor&&<button className="small-button" onClick={()=>setCursor(null)}>First page</button>}
    {result?.more&&last?.updatedAt&&<button className="small-button" onClick={()=>setCursor({at:last.updatedAt!,id:last.id})}>Next page</button>}
    {editor!==undefined&&<CampaignComposer authenticatedSide={side} brandName={name} existing={editor} onClose={()=>setEditor(undefined)} onSubmit={submit}/>}
  </>
}


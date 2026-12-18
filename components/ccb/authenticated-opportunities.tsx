'use client'
import {useEffect,useState} from 'react'
import {actOnOpportunity,opportunityPage} from '@/app/commercial/actions'
import type {opportunityView} from '@/lib/campaigns/opportunity-view'
import {OpportunityCard,OpportunityDetailDrawer} from './creator-business-workspace'

type Row=ReturnType<typeof opportunityView>
export function AuthenticatedOpportunities({workspace,onNavigate}:{workspace:string;onNavigate:(page:string)=>void}) {
 const [query,setQuery]=useState(''),[saved,setSaved]=useState(false),[after,setAfter]=useState<{at:string;id:string}|null>(null)
 const [page,setPage]=useState<{rows:Row[];more:boolean}|null>(null),[selected,setSelected]=useState<string|null>(null)
 const [version,setVersion]=useState(0),[notice,setNotice]=useState('')
 useEffect(()=>{
  let live=true
  setPage(null);setSelected(null)
  const timer=setTimeout(()=>opportunityPage(workspace,query,saved,after).then(result=>{
   if(!live)return
   if(result.ok)setPage(result.value)
   else setNotice(result.message)
  }).catch(()=>{if(live)setNotice('Unable to load opportunities.')}),150)
  return ()=>{live=false;clearTimeout(timer)}
 },[workspace,query,saved,after,version])
 const act=async(row:Row,action:'apply'|'save'|'unsave',fee:number|null=null,ack=false)=>{
  const campaign=row.match.campaign
  try{
   const result=await actOnOpportunity(workspace,campaign.id,campaign.revision!,action,fee,ack,crypto.randomUUID())
   setNotice(result.ok?(action==='apply'?'Application submitted.':action==='save'?'Opportunity saved.':'Opportunity removed from saved items.'):result.message)
   if(result.ok)setVersion(n=>n+1)
   return result.ok
  }catch{setNotice('Unable to update the opportunity.');return false}
 }
 const [eligibility,filter]=useState('')
 const visible=page?.rows.filter(row=>!eligibility||row.match.eligibility===eligibility)
 const item=page?.rows.find(row=>row.match.campaign.id===selected),last=page?.rows.at(-1)?.match.campaign
 return <>
  {(query||saved||eligibility)&&<button className="small-button" onClick={()=>{setSelected(null);setQuery('');setSaved(false);filter('');setAfter(null)}}>Reset filters</button>}
  <div className="panel-head" style={{flexWrap:"wrap",gap:12}}><label className="form-field" style={{minWidth:0,maxWidth:"100%"}}>Search opportunities<input className="form-control" type="search" maxLength={120} value={query} onChange={e=>{setAfter(null);setQuery(e.target.value)}}/></label>
  <label><input type="checkbox" checked={saved} onChange={e=>{setAfter(null);setSaved(e.target.checked)}}/> Saved opportunities</label>
  <label className="form-field">Eligibility on this page<select className="form-control" value={eligibility} onChange={event=>{setSelected(null);filter(event.target.value)}}>
   <option value="">All</option><option value="eligible">Eligible</option><option value="unconfirmed">Needs confirmation</option><option value="ineligible">Requirements not met</option>
  </select></label></div>
  {notice&&<p role="status">{notice}</p>}
  <div className="opportunity-discovery-grid">{visible?.map(row=><OpportunityCard key={row.match.campaign.id} match={row.match} saved={row.saved}
    application={row.stage?{status:row.stage}:undefined} compensation={row.match.campaign.opportunityCriteria?.compensation}
    onOpen={()=>setSelected(row.match.campaign.id)} onToggleSave={()=>act(row,row.saved?'unsave':'save')}/>)}</div>
  {visible&&!visible.length&&<div className="empty-state">No open opportunities match this view.</div>}
  {!page&&!notice&&<p role="status">Loading opportunities…</p>}
  {after&&<button className="small-button" onClick={()=>setAfter(null)}>First page</button>}
  {page?.more&&last?.updatedAt&&<button className="small-button" onClick={()=>setAfter({at:last.updatedAt!,id:last.id})}>Next page</button>}
  {item&&<OpportunityDetailDrawer campaign={item.match.campaign} match={item.match} compensation={item.match.campaign.opportunityCriteria?.compensation}
    creator={{id:workspace}} application={item.stage?{status:item.stage}:undefined} onClose={()=>setSelected(null)}
    onApply={(_id,fee,_creator,ack)=>act(item,'apply',fee,ack)} onNavigate={onNavigate}/>}
 </>
}


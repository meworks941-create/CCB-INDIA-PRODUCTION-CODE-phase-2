'use client'
import {useWorkspaceDialog} from './use-workspace-dialog'
import {useEffect,useState} from 'react'
import {campaignPage,changeInvitation} from '@/app/commercial/actions'
import type {Campaign} from '@/lib/ccb-data'

export function InviteToCampaign({workspace,creator}:{workspace:string;creator:string}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[rows,setRows]=useState<Campaign[]>([])
 const [campaign,setCampaign]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const dialog=useWorkspaceDialog(open,()=>{setOpen(false);setStatus('')},busy)
 const [cursor,setCursor]=useState<{at:string;id:string}|null>(null),[next,setNext]=useState<typeof cursor>(null)
 useEffect(()=>{
  if(!open)return
  setRows([]);setCampaign('');setNext(null);setStatus('Loading campaigns…')
  let live=true
  const timer=setTimeout(async()=>{
   const reply=await campaignPage(workspace,query,cursor).catch(()=>null)
   if(!live)return
   const page=reply?.ok?reply.value:null
   const eligible=page?.rows.filter(row=>['Open','Active'].includes(row.status))??[]
   setRows(eligible);setCampaign(eligible[0]?.id??'')
   const last=page?.rows.at(-1)
   setNext(page?.more&&last?.updatedAt?{at:last.updatedAt,id:last.id}:null)
   setStatus(!page?'Unable to load campaigns.':!eligible.length?'No open campaigns on this page.':'')
  },150)
  return ()=>{live=false;clearTimeout(timer)}
 },[workspace,open,query,cursor])
 async function invite(){
  const row=rows.find(item=>item.id===campaign)
  if(!row?.revision||busy||!confirm('Send an invitation for '+row.title+'?'))return
  setBusy(true)
  try{
   const reply=await changeInvitation(workspace,row.id,creator,row.revision,0,'invite',crypto.randomUUID())
   setStatus(reply.ok?'Invitation recorded.':reply.message)
   if(reply.ok)setOpen(false)
  }catch{setStatus('Unable to record the invitation.')}finally{setBusy(false)}
 }
 return <><button className="small-button" onClick={()=>{setQuery('');setCursor(null);setOpen(true);setStatus('')}}>Invite to campaign</button>
 {!open&&status&&<p role="status">{status}</p>}
 {open&&<div className="dialog-backdrop"><section ref={dialog.panel} className="dialog-card" role="dialog" aria-modal="true" aria-label="Invite to campaign">
 <h2>Invite to campaign</h2><p role="status">{status}</p><label className="form-field">Search campaigns<input className="form-control" value={query} maxLength={120} onChange={e=>{setRows([]);setQuery(e.target.value);setCursor(null)}}/></label>
 <label className="form-field">Campaign<select className="form-control" value={campaign} onChange={e=>setCampaign(e.target.value)}>{rows.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
 {cursor&&<button className="small-button" onClick={()=>setCursor(null)}>First page</button>}{next&&<button className="small-button" onClick={()=>setCursor(next)}>Next page</button>}
 <div className="dialog-actions"><button className="small-button" disabled={busy} onClick={dialog.dismiss}>Back</button><button className="small-button primary" disabled={busy||!rows.length} onClick={invite}>Send invitation</button></div>
 </section></div>}</>
}

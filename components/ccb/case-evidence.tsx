'use client'
import {useEffect,useState} from 'react'
import {caseNotes,submitEvidence} from '@/app/professional/evidence'

export function CaseEvidence({workspace,id,revision,editable}:{workspace:string;id:string;revision:string;editable:boolean}){
 const [open,expand]=useState(false),[offset,move]=useState(0),[token,refresh]=useState(0)
 const [records,set]=useState<Awaited<ReturnType<typeof caseNotes>>>()
 const [busy,lock]=useState(false),[message,notify]=useState('')
 useEffect(()=>{
  let live=true
  set(undefined)
  if(open)caseNotes(workspace,id,offset).then(v=>{if(live)set(v)}).catch(()=>{if(live)set(null)})
  return ()=>{live=false}
 },[workspace,id,offset,token,open,revision])
 return <details onToggle={e=>expand(e.currentTarget.open)}><summary>External feedback evidence</summary>
 <p>Only attach relevant material you are authorized to share. The assigned reviewer can inspect the selected date, title and text. The case retains this copy even if you edit or archive the private note. This cannot create a verified review.</p>
 {records===undefined?<p>Loading evidence…</p>:!records?<p>Evidence unavailable. Refresh and check your access.</p>:<>
 {records.shared.map((s,i)=><p key={i}>Attached · {s}</p>)}
 {!editable&&!records.shared.length&&<p>No external notes attached.</p>}
 {editable&&<>
 {!records.available.length&&<p>No eligible notes here. Add private feedback to manual work in Capacity.</p>}
 {records.available.slice(0,10).map(x=><details key={x.id}><summary>{x.day} · {x.title}</summary>
 <blockquote style={{whiteSpace:'pre-wrap'}}>{x.body}</blockquote>
 <button className="small-button" disabled={busy} onClick={async()=>{
  if(!confirm('Attach this exact note to this case for audited moderation? The copy will be retained.'))return
  lock(true)
  const ok=await submitEvidence(workspace,id,revision,x.id,x.revision,crypto.randomUUID()).catch(()=>false)
  lock(false);notify(ok?'Evidence attached.':'Check the note version and case status, then retry.')
  if(ok)move(0)
  refresh(x=>x+1)
 }}>Attach this note</button></details>)}
 {offset>0&&<button className="small-button" disabled={busy} onClick={()=>move(offset-10)}>Previous notes</button>}
 {records.available.length>10&&<button className="small-button" disabled={busy} onClick={()=>move(offset+10)}>More notes</button>}</>}
 </>}
 <p role="status">{message}</p></details>
}


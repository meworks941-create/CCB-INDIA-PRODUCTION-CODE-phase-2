'use client'
import {useState,useEffect} from 'react'
import {reportHistory} from '@/app/professional/actions'
export function ReportHistory({workspace,id,creator}:{workspace:string;id:string;creator:boolean}){
 const [open,toggle]=useState(false),[offset,move]=useState(0)
 const [data,set]=useState<Awaited<ReturnType<typeof reportHistory>>>()
 useEffect(()=>{
  let active=true
  set(undefined)
  if(open)reportHistory(workspace,id,creator,offset).then(v=>{if(active)set(v)}).catch(()=>{if(active)set(null)})
  return ()=>{active=false}
 },[workspace,id,creator,open,offset])
 return <details onToggle={e=>toggle(e.currentTarget.open)}><summary>Previous report settings</summary>
 {!data?.length&&<p role="status">{data===undefined?'Loading…':data===null?'History unavailable.':'No previous versions recorded.'}</p>}
 {data?.slice(0,10).map(r=><p key={r.version}>Version {r.version} · {r.objective.replaceAll('_',' ')} · {r.from?r.from+' through '+r.through:'All dates'} {r.minimum!=null?' · Target '+r.minimum:''} · Replaced {new Date(r.replaced).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>)}
 {offset>0&&<button className="small-button" onClick={()=>move(offset-10)}>Newer versions</button>}
 {data&&data.length>10&&<button className="small-button" onClick={()=>move(offset+10)}>Older versions</button>}</details>
}


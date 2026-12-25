'use client'
import {useState,useEffect} from 'react'
import {measure,stages,type ImportStatus} from '@/lib/instagram/progress'
import './instagram-connection.css'
function time(ms:number){
 const s=Math.floor(ms/1000)
 return s>=60?Math.floor(s/60)+'m '+s%60+'s':s+'s'
}
export function ImportProgress({job,partial,concise=false}:{job:ImportStatus;partial:boolean;concise?:boolean}){
 const [now,tick]=useState(()=>Date.parse(job.clock??'')||Date.now())
 useEffect(()=>{
  const start=Date.now(),dbTime=Date.parse(job.clock??'')||start
  tick(dbTime)
  if(job.finished)return
  const id=setInterval(()=>tick(dbTime+Date.now()-start),1000)
  return ()=>clearInterval(id)
 },[job.finished,job.clock])
 const {elapsed,current,complete,stopped,retry,waiting,eta,percent}=measure(job,now)
 const totals=job.totals
 const stage=complete?(partial?'Available insights ready':'Analytics ready'):stopped?'Import stopped':retry?'Waiting to retry':waiting?'Waiting for worker':stages[current]
 return <div className="ig-measure" data-status={job.state}>
 <div className="ig-line"><strong role="status">{concise&&!complete&&!stopped&&!retry&&!waiting?'Updating Instagram insights':stage}</strong>
 {!concise&&<span>{percent===null?'Counting media…':percent+'% of stages'} · {time(elapsed)} elapsed</span>}</div>
 <progress max={100} value={percent??undefined} aria-label="Completed import stages"/>
 {!complete&&<>{!concise&&<ol>{stages.map((name,i)=><li key={name} aria-current={current===i?'step':undefined}>
 {i<current?'✓ ':''}{name}{current===i&&i===3?' '+job.offset+'/12':''}</li>)}</ol>}
 {!stopped&&<p>{retry?'Next eligible retry '+new Date(job.available).toLocaleTimeString():waiting?'Import saved. The worker can resume from this step.':eta?'About '+eta[0]+'–'+eta[1]+'s remaining':'Estimating time remaining…'}</p>}</>}
 {!concise&&<div className="ig-line"><span>{job.purpose==='incremental'?'Latest update':'Initial import'} · {totals.media??0} media · {totals.pages??0} media pages · {totals.insights??0} insight values</span>
 <span>{totals.saved??0} records saved · {totals.batches??0} batches · {job.calls} requests</span></div>}
 {job.limited&&<p>Instagram has too little data for some audience breakdowns.</p>}
 {complete&&!concise&&<p>Counts describe this run. A completed run can cover fewer posts than your profile shows. The elapsed time starts when the job was queued.</p>}
 {partial&&complete&&<p>{job.error==='unsupported'?'Some measurement windows are unsupported. Instagram does not provide a single 60-day account total.':job.error==='temporary'?'A temporary error occurred during import. Available measurements are shown.':'Some measures were unavailable.'} Missing values stay blank.</p>}
 {job.error==='permission-denied'&&<p>Check insights permission before reconnecting.</p>}
 {job.error==='rate-limited'&&retry&&<p>Instagram has limited requests. Your progress is saved.</p>}
 </div>
}

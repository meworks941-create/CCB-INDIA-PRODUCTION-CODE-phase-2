'use client'
import {useEffect,useState} from 'react'
import {Building2,BriefcaseBusiness,ShieldCheck} from 'lucide-react'
import {confirmInternal,internalSharing,reviewInternal} from '@/app/social/internal-sharing'
import {metricRegistry,isPortfolioMetric} from '@/lib/portfolio-disclosure'
import {InsightDialog} from './insight-dialog'

type Input=Parameters<typeof reviewInternal>[0]
type Summary=Awaited<ReturnType<typeof internalSharing>>
type Review=NonNullable<Awaited<ReturnType<typeof reviewInternal>>>
const names={brand:'Internal Brands',agent:'Internal Agencies'}
const labels=(keys:string[])=>keys.filter(isPortfolioMetric).map(k=>k==='interactions'?'Total engagement':k==='engagementPerReach'?'Engagement rate':metricRegistry[k].label).join(' · ')
const choices={all:'All eligible measurements',performance:'Performance only',audience:'Audience only',basic:'Reach and views only'}
const shortDate=(date:string)=>new Date(date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})+' IST'

export function invalidateDirectory(workspace:string){
 if(typeof BroadcastChannel!=='undefined'){
  const events=new BroadcastChannel('ccb-directory-change')
  events.postMessage('invalidate')
  events.close()
 }
 window.dispatchEvent(new CustomEvent('ccb:permissions-changed',{detail:workspace}))
}
export function InternalSharing({workspace,dirty}:{workspace:string;dirty:boolean}){
 const [summary,set]=useState<Summary>()
 const [version,refresh]=useState(0)
 const [busy,wait]=useState(false)
 const [input,choose]=useState<Input>()
 const [review,show]=useState<Review>()
 const [notice,message]=useState('')
 function close(){show(undefined);choose(undefined)}
 useEffect(()=>{
  let active=true,seq=0
  const load=()=>{
   const n=++seq
   if(document.hidden){set(undefined);close();return}
   void internalSharing(workspace).then(value=>{if(active&&n===seq)set(value)}).catch(()=>{if(active&&n===seq)set(null)})
  }
  load()
  const timer=setInterval(()=>{if(!document.hidden)load()},25000)
  document.addEventListener('visibilitychange',load)
  window.addEventListener('focus',load)
  return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',load);window.removeEventListener('focus',load)}
 },[workspace,version])
 useEffect(()=>{
  if(!review)return
  const timer=setTimeout(()=>{close();message('Review expired. Review the current choices again.')},Math.max(0,review.expires-Date.now()))
  return ()=>clearTimeout(timer)
 },[review])
 const ready=summary?.enabled&&summary.ready&&summary.keys.length>0&&!dirty
 async function submit(){
  if(!input||busy)return
  wait(true)
  try{
   if(!review){
    const result=await reviewInternal(input)
    if(result){show(result);return}
    message('No eligible selection. Check your saved preferences and review again.')
   }else{
    const result=await confirmInternal(input,{proof:review.proof,expires:review.expires})
    message(result==='saved'?names[input.audience]+(input.decision==='withdraw'?' access withdrawn.':' approval saved.'):
     result==='conflict'?'A previous approval limits this combination. Try a narrower set or wait for the restriction to expire.':
     result==='stale'?'Choices changed. Review the updated selection again.':'Unable to confirm. Check the current status before retrying.')
    if(result==='saved')invalidateDirectory(workspace)
   }
  }catch{message('Could not verify the request. Check the current status.')}
  finally{wait(false)}
  close();set(undefined);refresh(v=>v+1)
 }
 return <section className="internal-consent" aria-label="Internal sharing">
  <h3><ShieldCheck size={18}/>Internal discovery</h3>
  {summary===undefined?<p>Checking access…</p>:!summary?<p>Recipient settings unavailable. <button type="button" className="text-action" onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<>
   <p>{!summary.enabled?'Internal sharing is inactive.':dirty?'Save your measurement choices before reviewing access.':
    !summary.ready?'Check your Instagram connection, test access and saved sharing settings.':
    !summary.keys.length?'Save eligible measurements to review access.':'Review each audience separately. Approval lasts 30 days.'}</p>
   {(['brand','agent'] as const).map(role=>{
    const r=summary[role]
    const open=(decision:Input['decision'])=>{message('');show(undefined);choose({workspace,audience:role,handle:false,selection:'all',decision})}
    return <div className="recipient" key={role}>
     <strong>{role==='brand'?<Building2 size={16}/>:<BriefcaseBusiness size={16}/>}{names[role]}</strong>
     {ready&&<button type="button" className="small-button" disabled={busy} onClick={()=>open('approve')}>Review</button>}
     <small>{r.current&&r.expires?'Approved until '+shortDate(r.expires):'Off'}</small>
     {r.current&&<p>{labels(r.keys)}{r.handle?' · Instagram username':''}</p>}
     {r.record&&<button type="button" className="text-action" disabled={busy} onClick={()=>open('withdraw')}>Withdraw {r.current?'access':'prior approval'}</button>}
    </div>
   })}
  </>}
  <span role="status">{notice}</span>
  {input&&<InsightDialog title={names[input.audience]} close={close}>
   {input.decision==='withdraw'?<p>Withdraw access to your Instagram insights and username for this audience? The other audience is unchanged.</p>:<>
    <p>Approved internal testers can see these measurements on discovery cards and full profiles, including without a CCB connection. Username sharing is optional.</p>
    {!review?<div className="review-options">
     <label>Measurement set<select className="form-control" value={input.selection} onChange={e=>choose({...input,selection:e.target.value as Input['selection']})}>
      {Object.entries(choices).filter(([key])=>key==='all'||summary?.keys.some(id=>key==='basic'?
       id==='views'||id==='reach':id.startsWith('audience')===(key==='audience'))).map(([id,title])=><option key={id} value={id}>{title}</option>)}
     </select></label>
     <label><input type="checkbox" checked={input.handle} onChange={e=>choose({...input,handle:e.target.checked})}/> Include my Instagram username</label>
    </div>:<div className="review-options"><strong>Approve for 30 days</strong><p>{labels(review.keys)}</p>
     <p>Instagram username {review.handle?'included':'excluded'}</p></div>}
    <p>Only available evidence is shown. Instagram totals · paid activity may be included. Profiles can show dated history and comparisons within 60 days.</p>
    <p>Total engagement takes priority over components. Followers take priority over audience breakdowns. Conflicting choices can stay restricted for both audiences until 60 days after scheduled expiry, even after withdrawal.</p>
    <p>Access expires after 720 hours without automatic renewal. You can withdraw at any time.</p>
   </>}
   <div className="sharing-done">
    <button type="button" className="small-button" onClick={close} disabled={busy}>Cancel</button>
    <button type="button" className="small-button primary" onClick={()=>void submit()} disabled={busy||input.decision==='approve'&&!ready}>
     {busy?'Checking…':!review?'Review selection':input.decision==='withdraw'?'Confirm withdrawal':'Approve for '+names[input.audience]}
    </button>
   </div>
  </InsightDialog>}
 </section>
}

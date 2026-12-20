'use client'
import {SubscriptionContext} from './subscription'
import {useContext,useEffect,useMemo,useRef,useState} from 'react'
import type {Application,Campaign} from '@/lib/ccb-data'
import type {ComparisonProfile} from '@/lib/creator-comparison/model'
import type {CreatorShortlist} from '@/lib/creator-shortlists/model'
import type {PortfolioProjection} from '@/lib/portfolio-projection'
import type {BrandCampaignSummary} from '@/lib/brand-dashboard'
import {planningOwner} from '@/lib/planning/prepare'
import {planningDirectory} from '@/lib/foundation/ranked-directory'
import {planInputs,savePlan,generateAllocation} from '@/app/commercial/actions'
import {formatCampaignMoney} from '@/lib/campaigns/money'
import {planningSpec,prepareDirectory,prepareOffers,scopeIds} from '@/lib/planning/prepare'
import {type analyze,workedExample} from '@/lib/planning/analysis'
import {packageCost,type Objective} from '@/lib/planning/model'
import {restorePreferences} from '@/lib/planning/preferences'

import type {PlanReference} from '@/lib/application-review'

type Props={initialCampaign?:string;onReviewPlan?:(reference:PlanReference)=>void;summaries?:BrandCampaignSummary[];brand:string;campaigns:Campaign[];applications:Application[];lists:CreatorShortlist[];directory:ReadonlyMap<string,ComparisonProfile>;
  day:string;published:PortfolioProjection|null;navigate:(page:string)=>void;canonical?:{workspace:string;first:Extract<Awaited<ReturnType<typeof planInputs>>,{ok:true}>['value'];total:number;applications:number;ongoing:number}}
export function CampaignPlanning({initialCampaign,onReviewPlan,summaries,brand,campaigns,applications,lists,directory:initialDirectory,day,published,navigate,canonical}:Props){
  const owned=campaigns.filter(c=>planningOwner(c,brand,canonical?.workspace)&&['Draft','Open','Active'].includes(c.status))
  const [id,select]=useState(owned.find(row=>row.id===initialCampaign)?.id??owned[0]?.id??'example')
  const [scope,setScope]=useState('all'),[explicit,setExplicit]=useState<string[]>([])
  const [locks,setLocks]=useState<string[]>([]),[excluded,setExcluded]=useState<string[]>([])
  const [objective,setObjective]=useState<Objective>('suitability')
  const [notice,setNotice]=useState('')
  const [saved,setSaved]=useState<{key:string;analysis:ReturnType<typeof analyze>}|null>(null)
  const demo=id==='example',c=owned.find(row=>row.id===id)
  const [search,find]=useState(''),[offset,move]=useState(0),[refresh,retry]=useState(0)
  type Inputs=Extract<Awaited<ReturnType<typeof planInputs>>,{ok:true}>['value']
  const [page,update]=useState<Inputs|null|undefined>(canonical?.first),[pending,setPending]=useState(false)
  const first=useRef(!!canonical)
  const [remote,setRemote]=useState<{key:string;value:Extract<Awaited<ReturnType<typeof generateAllocation>>,{ok:true}>['value']}>()
  const generation=useRef(0)
  const workspace=canonical?.workspace
  useEffect(()=>{
    if(!workspace)return
    let live=true
    const reset=()=>{generation.current++;setPending(false);setRemote(undefined);retry(x=>x+1)}
    window.addEventListener('focus',reset)
    if(first.current){
      first.current=false
      return ()=>window.removeEventListener('focus',reset)
    }
    update(undefined)
    const timer=setTimeout(()=>planInputs(workspace,id,search,offset).then(r=>{
      if(live)update(r.ok&&r.value.campaign.revision===c?.revision?r.value:null)
    }).catch(()=>{if(live)update(null)}),180)
    return ()=>{live=false;clearTimeout(timer);window.removeEventListener('focus',reset)}
  },[workspace,id,c?.revision,search,offset,refresh])
  const livePage=useMemo(()=>planningDirectory(page??null,workspace??'',id),[page,workspace,id])
  const directory=workspace?livePage.directory:initialDirectory
  const dependencies=demo?0:canonical?.ongoing??summaries?.find(row=>row.id===id)?.ongoingCollaborationCount
  const access=useContext(SubscriptionContext)
  const allowed=()=>!!canonical||access?.fresh('FUN-027').allowed
  const pool=useMemo(()=>prepareDirectory(directory,published,day),[directory,published,day])
  const example=useMemo(workedExample,[])
  const spec=useMemo(()=>demo?example.spec:c&&campaigns.filter(row=>row.id===id).length===1?planningSpec(c,brand,day,scope,canonical?.workspace):'Choose an available campaign.',[demo,example.spec,c,campaigns,id,brand,day,scope,canonical])
  const data=useMemo(()=>demo?{offers:example.offers,count:example.offers.length,messages:[]}:typeof spec==='string'||!c?{offers:[],count:0,messages:[]}:
    prepareOffers(c,spec,directory,pool,canonical&&scope==='shortlist'?new Set(livePage.listed):scopeIds(brand,id,lists,scope,explicit),day,canonical?.workspace),[demo,example,c,spec,directory,pool,brand,id,lists,scope,explicit,day,canonical])
  const current=typeof spec==='string'?null:{...spec,locked:locks,excluded}
  const key=useMemo(()=>JSON.stringify([spec,locks,excluded,objective,canonical?null:data,day,brand,explicit,c?.updatedAt,dependencies]),[spec,locks,excluded,objective,canonical,data,day,brand,explicit,c?.updatedAt,dependencies])
  const worker=useRef<Worker|null>(null)
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null},[key])
  async function generate(){
    if(!current || !allowed())return
    worker.current?.terminate()
    setNotice('Generating a plan…')
    setSaved(null)
    if(canonical){
      const run=++generation.current
      setRemote(undefined);setPending(true)
      try{
        const reply=await generateAllocation(canonical.workspace,{owner:current.owner,id,revision:current.revision,requirementsRevision:current.requirementsRevision,scope,objective,explicit,locked:locks,excluded,})
        if(run!==generation.current)return
        if(reply.ok){setRemote({key,value:reply.value});setNotice('')}
        else setNotice(reply.message)
      }catch{if(run===generation.current)setNotice('Planning unavailable. Try again.')}
      finally{if(run===generation.current)setPending(false)}
      return
    }
    try{
      const job=new Worker(new URL('../../lib/planning/worker.ts',import.meta.url),{type:'module'})
      worker.current=job
      job.onmessage=({data:analysis}:MessageEvent<ReturnType<typeof analyze>>)=>{
        if(job===worker.current && allowed()){setSaved({key,analysis});setNotice('');worker.current=null}
        job.terminate()
      }
      job.onerror=()=>{
        if(job===worker.current){setNotice('Planning could not finish. Generate again to retry.');worker.current=null}
        job.terminate()
      }
      job.postMessage({spec:current,offers:data.offers,objective})
    }catch{setNotice('The planning worker is unavailable in this browser.')}
  }
  const storageKey='ccb:planning:v1:'+JSON.stringify([brand,id])
  async function preferences(restore:boolean){
    if(!current || !allowed())return
    try{
      if(restore){
        const eligible=new Set(demo?example.offers.map(p=>p.creator):pool.people.map(p=>p.row.id))
        const reply=canonical?await planInputs(canonical.workspace,id):null
        if(reply&&!reply.ok){setNotice(reply.message);return}
        if(reply?.ok&&reply.value.settingsWithheld){
          setNotice('Saved settings reference unavailable creators. Your original selections are preserved.')
          return
        }
        if(reply?.ok&&reply.value.settings){
          const setting=reply.value.settings
          for(const v of [...setting.explicit,...setting.locked,...setting.excluded])eligible.add(v)
        }
        const raw=canonical?JSON.stringify(reply?.ok?reply.value.settings:null):localStorage.getItem(storageKey)
        const p=restorePreferences(raw,current.owner,id,current.revision,current.requirementsRevision,eligible)
        if(!p){setNotice('No current saved settings for this campaign.');return}
        setScope(p.scope);setExplicit(p.explicit);setLocks(p.locked);setExcluded(p.excluded);setObjective(p.objective);setSaved(null)
        setRemote(undefined);setNotice('Settings restored. Generate a plan using current evidence.')
      }else{
        const settings={owner:current.owner,id,revision:current.revision,requirementsRevision:current.requirementsRevision,scope,objective,explicit,locked:locks,excluded}
        if(canonical){
          const result=await savePlan(canonical.workspace,settings,crypto.randomUUID())
          if(!result.ok){setNotice(result.message);return}
        }else localStorage.setItem(storageKey,JSON.stringify(settings))
        setNotice('Planning settings saved for this campaign.')
      }
    }catch{setNotice('Planning settings are unavailable.')}
  }
  const result=remote?.key===key?remote.value:null
  const output=canonical?result?.analysis:saved?.key===key?saved.analysis:null
  const resultNames=new Map(result?.names??[])
  const money=(n:number)=>formatCampaignMoney({currency:current?.currency??'INR',minorUnits:n})
  const toggle=(items:string[],v:string)=>items.includes(v)?items.filter(i=>i!==v):[...items,v]
  const name=(v:string)=>demo?v:resultNames.get(v)??directory.get(v)?.row.name??'Unavailable'
  const plan=output?.result.plan,metrics=output?.metrics
  return <section className="panel panel-spaced" aria-label="Campaign allocation planner"><h2 className="panel-title">Plan a creator allocation</h2>
    <div className="toolkit-form-grid"><label>Campaign<select value={id} onChange={e=>{select(e.target.value);setLocks([]);setExcluded([]);setExplicit([]);setScope('all');setNotice('');setSaved(null)}}>
      {owned.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}{!canonical&&<option value="example">Fictional worked example</option>}</select></label>
    <label>Candidate pool<select disabled={demo} value={scope} onChange={e=>{setScope(e.target.value);setLocks([]);setExcluded([])}}><option value="all">All discoverable creators</option><option value="shortlist">Campaign shortlist</option><option value="explicit">Choose creators</option></select></label>
    <label>Planning objective<select value={objective} onChange={e=>setObjective(e.target.value as Objective)}><option value="suitability">Campaign suitability</option><option value="economy">Lowest cost</option><option value="typical">Typical gross views</option><option value="conservative">Conservative gross views</option></select></label></div>
    {canonical&&<div className="campaign-card-actions">
     <label>Find creators for planning<input className="form-control" type="search" value={search} maxLength={120} onChange={e=>{find(e.target.value);move(0)}}/></label>
     {page===undefined?<p role="status">Loading creator choices…</p>:!page?<p role="alert">Refresh the campaign to check access and the current revision. <button className="small-button" onClick={()=>retry(x=>x+1)}>Retry</button></p>:<p>{page.matched} matching choices · {explicit.length} selected · {locks.length} locked · {excluded.length} excluded</p>}
     {offset>0&&<button className="small-button" onClick={()=>move(offset-20)}>Previous choices</button>}
     {page?.more&&<button className="small-button" onClick={()=>move(offset+20)}>Next choices</button>}
     <button className="small-button" onClick={()=>{generation.current++;setPending(false);setExplicit([]);setLocks([]);setExcluded([]);find('');move(0);setRemote(undefined);setNotice('')}}>Reset choices</button>
    </div>}
    {scope==='explicit'&&!demo&&<fieldset><legend>Include in pool</legend>{pool.people.map(p=><label key={p.row.id}><input type="checkbox" checked={explicit.includes(p.row.id)} onChange={()=>setExplicit(toggle(explicit,p.row.id))}/>{p.row.name}{p.row.fields.skill.length?' · '+p.row.fields.skill.join(', '):''} </label>)}</fieldset>}
    {demo?<p>Fictional creators, prices, availability and view scenarios. The stress case raises all package costs by 10%.</p>:c&&<p>{c.status} · Revision {c.revision??1} · {canonical?.applications??applications.filter(a=>a.brand===brand&&a.campaignId===id).length} existing applications</p>}
    {!demo&&c&&<p>Ongoing linked collaborations · {dependencies??'Unavailable'}. The scenario uses the full campaign ceiling. Remaining uncommitted funds require reconciled commitments.</p>}
    {typeof spec==='string'?<p role="status">{spec}</p>:<><p>{money(spec.budget)} budget · {spec.max} creator slots · {Object.entries(spec.required).map(([f,q])=>q+' '+f).join(', ')} per creator</p>
    {canonical?<p>{result?result.count+' creators in scope. '+result.messages.join(' '):(page?.total??canonical.total)+' eligible profiles. Search only changes the choices shown. Generate to assess the entire selected pool.'}</p>:<p>{data.count} creators in scope. {data.messages.join(' ')}</p>}
    <details><summary>Lock or exclude creators</summary>{data.offers.map(p=><div key={p.id}>{name(p.creator)} <label><input type="checkbox" disabled={excluded.includes(p.creator)} checked={locks.includes(p.creator)} onChange={()=>setLocks(toggle(locks,p.creator))}/> Lock</label> <label><input type="checkbox" disabled={locks.includes(p.creator)} checked={excluded.includes(p.creator)} onChange={()=>setExcluded(toggle(excluded,p.creator))}/> Exclude</label></div>)}</details>
    <div className="toolkit-report-actions"><button className="small-button primary" disabled={pending||!!canonical&&!page||!!("invalid" in data && data.invalid)} onClick={generate}>Generate plan</button>
    <button className="small-button" disabled={page?.settingsWithheld} onClick={()=>preferences(false)}>Save settings</button><button className="small-button" onClick={()=>preferences(true)}>Restore settings</button></div>
    {page?.settingsWithheld&&<p role="status">Saved settings include unavailable creators. You can explore a new plan without overwriting those selections.</p>}
    <p role="status">{notice}</p></>}
    {output&&<section aria-live="polite"><h3>Allocation review</h3><p>{output.result.reason}</p>
    {plan&&metrics&&current&&<><p><strong>{money(plan.cost)} planned</strong> · {money(metrics.remaining)} remaining · {plan.ids.length} slots filled · {Object.entries(metrics.delivery).map(([f,q])=>q+' '+f).join(', ')}</p>
    <progress aria-label="Planned budget utilization" value={plan.cost} max={current.budget}/><p>{((metrics.utilization??0)*100).toFixed(1)}% of budget</p>
    <ul>{(result?.offers??data.offers).filter(p=>plan.ids.includes(p.id)).map(p=><li key={p.id}>{name(p.creator)} · {money(packageCost(current,p)!)} · {p.terms} price · {(100*packageCost(current,p)!/plan.cost).toFixed(1)}% of planned cost</li>)}</ul>
    <p>{objective==='suitability'?'Average supported suitability '+(plan.utility/Math.max(1,plan.ids.length)/100).toFixed(1)+'%':objective==='economy'?'Minimum-cost objective':'Gross view objective '+plan.utility.toLocaleString()}</p>
    <p>Gross views (low / typical / high) · {metrics.gross?.map(n=>n.toLocaleString()).join(' / ')??'Insufficient compatible observations'}</p>
    {metrics.gross&&<p>{demo?'Illustrative outcomes for the fictional packages.':'Historical seven-day organic Reel references, scaled by the planned quantity. Repeat viewers can contribute to multiple Reels.'}</p>}
    {metrics.perThousand!==null&&<p>{money(Math.round(metrics.perThousand*100))} per thousand typical views · {metrics.perView?.toFixed(2)} {current.currency} per view</p>}
    <p>Cost concentration {metrics.concentration?.toFixed(2)} · Effective allocation count {metrics.effective?.toFixed(2)??'Unavailable'} · Cost stress {metrics.stressWithinBudget===null?'unavailable':metrics.stressWithinBudget?'within budget':'exceeds budget'}</p>
    {!demo && onReviewPlan && (output.result.status==='FEASIBLE'||output.result.status==='OPTIMAL') && <button className="small-button" onClick={()=>onReviewPlan({spec:current,objective,plan,status:output.result.status as 'FEASIBLE'|'OPTIMAL',explicit})}>Review plan with applicants</button>}
    <h4>Candidate alternatives</h4>{output.alternatives.map(a=><div key={JSON.stringify(a.ids)}><span>{a.ids.map(name).join(', ')} · {money(a.cost)}
      {objective==='suitability'?' · '+(a.utility/Math.max(1,a.ids.length)/100).toFixed(1)+'% average suitability':objective!=='economy'?' · '+a.utility.toLocaleString()+' gross views':''}</span>
      <progress aria-label={'Budget share for '+a.ids.map(name).join(', ')} max={current.budget} value={a.cost}/></div>)}</>}
    <h4>Planning sensitivity</h4>{output.sensitivity.map(v=><p key={v.label}>{v.label} · {v.result.plan?money(v.result.plan.cost)+' / '+v.result.plan.ids.map(name).join(', ')+' · '+(objective==='economy'?'lowest cost objective':objective==='suitability'?v.result.plan.utility+' suitability points':v.result.plan.utility.toLocaleString()+' gross views')+(v.result.plan.cost===v.spec.budget?' · budget fully used':'')+' · '+v.result.reason:v.result.reason}</p>)}</section>}
    <div className="toolkit-report-actions">{['Discover Creators','Creator Comparison','Creator Evaluation'].map(page=><button className="small-button" key={page} onClick={()=>navigate(page)}>{page}</button>)}</div>
  </section>
}

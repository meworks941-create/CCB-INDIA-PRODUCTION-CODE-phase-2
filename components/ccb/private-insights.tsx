'use client'
import {displayDate} from '@/lib/foundation/display-date'
import {cityEvidence,cityLabel} from '@/lib/foundation/review-display'
import {commercialInstagramDisclosure} from '@/lib/release-scope'
import {useState,useMemo,useEffect} from 'react'
import {evaluateMarkets,explainOpportunity} from '@/lib/market-finder/engine'
import type {Inputs} from '@/lib/market-finder/contracts'
import {opportunityPage} from '@/app/commercial/actions'
import {marketDemand,marketInterests,declaredClassifications} from '@/lib/instagram/market'
import {analyzePublishing,preparePublishing} from '@/lib/publishing-intelligence/engine'
import {contentDiagnostics,growthObservations,audienceObservations,cadenceObservations} from '@/lib/improvements/analytics'
import {ReportHistory} from './report-history'
import {trackKey,savedAnchor} from '@/lib/improvements/tracking'
import {evaluateImprovements,explainFinding,progressFor} from '@/lib/improvements/engine'
import {validLink,version} from '@/lib/instagram/provider'
import type {Connected,Prepared} from '@/lib/instagram/prepare'
import {kolkataToday} from './insight-kit'
import {createPortal,flushSync} from 'react-dom'
import {assessReport,reportSample,type PrivateSummary} from '@/lib/instagram/report'
import {publications,associate,shareViews,currentReport} from '@/app/instagram/actions'
import {interactionSummary} from '@/lib/campaign-reporting/calculations'

export function PrivateInsights({workspace,data,prepared,page,save,navigate}:{navigate:(page:string)=>void;workspace:string;data:Connected;prepared:Prepared;page:string;save:(cmd:string,fields:Record<string,string>,id?:string,revision?:number)=>Promise<boolean>}){
 const [interest,setInterest]=useState<NonNullable<Inputs['interests']>[number]|null>(null)
 const [familyFilter,filterFamily]=useState('')
 const [savedOnly,filterSaved]=useState(false)
 const market=page==='Potential Market Finder'
 const [listings,setListings]=useState<Extract<Awaited<ReturnType<typeof opportunityPage>>,{ok:true}>['value']|null>(null)
 useEffect(()=>{
  if(!market)return
  let live=true
  opportunityPage(workspace,'',false,null).then(r=>{if(live&&r.ok)setListings(r.value)}).catch(()=>{})
  return ()=>{live=false}
 },[workspace,market,data])
 const result=useMemo(()=>{
  const identity={ownerId:workspace,accountId:data.account,mode:'account' as const}
  const ctx={identity,asOf:kolkataToday(),now:new Date().toISOString()}
  const source={profile:prepared.content,provider:data.route??'instagram-login',apiVersion:version}
  const input:Inputs={...ctx,actorId:workspace,role:'creator',connected:true,
   audience:{...identity,value:prepared.audience},content:{...identity,value:source},
   classifications:{...identity,value:declaredClassifications(data.media)},
   interests:marketInterests(data.savedMarkets,interest),demand:listings?marketDemand(identity,ctx.asOf,listings.category,listings.rows.map(row=>row.match.campaign)):undefined}
  if(market)return {markets:evaluateMarkets(input)}
  const diagnostics=contentDiagnostics(ctx,{ownerId:workspace,...source,scope:'organic',age:168})
  const schedule=preparePublishing(prepared.publishing,ctx.asOf)
  const analysis=schedule&&analyzePublishing(schedule,{period:30,basis:168,objective:prepared.publishing.preferences?.objective??'views'})
  const cadence=analysis&&data.preferences&&Number.isInteger(data.preferences.weekly)?cadenceObservations(ctx,{ownerId:workspace,accountId:data.account,analysis,declaredTarget:data.preferences.weekly}):[]
  const improvements=evaluateImprovements({...ctx,actorId:workspace,role:'creator',connected:true,observations:[
   ...cadence,...diagnostics.observations,...growthObservations(ctx,{ownerId:workspace,...(prepared.forecast.records.length?prepared.forecast:prepared.growth)}),
   ...audienceObservations(ctx,input,data.targets.map(t=>({dimension:'country',label:t.label,share:t.value/100})))]})
  return {improvements}
 },[data,workspace,market,prepared,interest,listings])
 const groups=result.markets?.groups.flatMap(group=>{
  if(familyFilter&&familyFilter!==group.family)return []
  const opportunities=group.opportunities.filter(o=>{
   if(savedOnly&&!data.savedMarkets.includes(o.id))return false
   if(o.choice.dimension!=='city')return true
   return cityEvidence(o.audience)
  })
  return opportunities.length?[{...group,opportunities}]:[]
 })??[]
 const anchors=new Map(data.savedFindings.map(key=>[key,savedAnchor(key,data.generation)]))
 const tracked=new Map([...anchors].flatMap(([key,a])=>a?[[a.id,key] as const]:[]))
 const matches=groups.reduce((n,g)=>n+g.opportunities.length,0)
 const bookmark=(key:string)=>{
  const saved=(market?data.savedMarkets:data.savedFindings).includes(key)
  return <button className="small-button" onClick={()=>save(market?'market':'finding',{key,state:saved?'removed':'saved'})}>{saved?'Remove saved item':'Save privately'}</button>
 }
 return <section className="panel panel-spaced">
 {result.markets&&<><h2 className="panel-title">Market evidence</h2>
 <form className="toolkit-form-grid" onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget)
 const dimension=String(fields.get('dimension')),label=String(fields.get('interest')).trim()
 const family=dimension==='topic'||dimension==='language'?dimension:'geography'
 setInterest(label?{family,dimension,label}:null)}}>
 <label>Explore<select name="dimension">{['country','city','topic','language'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Area of interest<input name="interest" maxLength={80}/></label><button className="small-button">Check evidence</button></form>
 <p>These are opportunities to investigate. Audience composition cannot establish market demand.</p>
 <p>{listings?'Campaign demand covers open listings in the current opportunity '+(listings.more?'sample of 20 only.':'directory.'):'Current CCB campaign demand unavailable.'}</p>
 <p>To classify posts, add a category or a tag such as language=Hindi or country=IN in Content Analytics.</p>
 {(!groups.length||(!familyFilter||familyFilter==='geography')&&result.markets.groups.some(g=>g.opportunities.some(o=>o.choice.dimension==='city'))&&!groups.some(g=>g.opportunities.some(o=>o.choice.dimension==='city')))&&<p>Not enough data yet{groups.length?' for cities':''}.</p>}
 {!!result.markets.groups.length&&<div className="module-toolbar">
  <label className="form-field">Market group<select className="form-control" value={familyFilter} onChange={e=>filterFamily(e.target.value)}>
   <option value="">All groups</option>{result.markets.groups.map(g=><option key={g.family} value={g.family}>{g.label}</option>)}
  </select></label>
  <label><input type="checkbox" checked={savedOnly} onChange={e=>filterSaved(e.target.checked)}/> Saved only</label>
  <span role="status">{matches} matching {matches===1?'opportunity':'opportunities'}</span>
  {(savedOnly||familyFilter)&&<button className="small-button" onClick={()=>{filterSaved(false);filterFamily('')}}>Clear filters</button>}
 </div>}
 {groups.map(g=><article key={g.family}><h3>{g.label}</h3>{g.opportunities.map(o=>{
  const info=explainOpportunity(o,{})
  return <section className="vi-finding" key={o.id}><h4>{o.choice.dimension==='city'?cityLabel(o.choice.label):o.choice.label} · <span>{o.grade}</span></h4>
  <p>{info.reason}</p><p>{info.facts.join(' ').replace(/\b\d{4}-\d{2}-\d{2}\b/g, day=>displayDate(day))}</p><small>{info.limitations.join(' ')}</small><p>{info.next}</p>{bookmark(o.id)}{o.demand&&<button className="small-button" onClick={()=>navigate('Opportunities')}>See opportunities</button>}</section>
 })}</article>)}</>}
 {result.improvements&&<><h2 className="panel-title">Private improvement priorities</h2>
 <form className="toolkit-form-grid" onSubmit={event=>{event.preventDefault();const f=new FormData(event.currentTarget);void save('target',{title:String(f.get('country')),share:String(f.get('share'))})}}>
 <label>Target country<input name="country" required maxLength={100}/></label><label>Follower share %<input name="share" type="number" min="0.01" max="100" step="0.01" required/></label><button className="small-button">Save target</button></form>
 {data.targets.map(t=><p key={t.id}>{t.label} · {t.value}% target <button className="small-button" onClick={()=>{if(confirm('Stop tracking this target?'))void save('retire-target',{},t.id,t.revision)}}>Retire target</button></p>)}
 {Array.from(anchors,([key,anchor])=>{
  if(!anchor)return null
  const finding=result.improvements?.all.find(f=>f.id===anchor.id)
  const progress=progressFor(finding,anchor.window)
  return <article key={key}><h3>{finding?explainFinding(finding).title:'Tracked finding'}</h3>
   <p>Baseline {anchor.window.start} to {anchor.window.end} (exclusive) · {progress.state}</p>
   {finding&&<p>Current period {finding.current.window.start} to {finding.current.window.end} (exclusive) · {explainFinding(finding).current}</p>}
   {bookmark(key)}</article>
 })}
 {result.improvements.groups.map(g=><article key={g.family}><h3>{g.family}</h3>{g.findings.map(f=>{
  const detail=explainFinding(f)
  return <section className="vi-finding" key={f.id}><h4>{detail.title} · {detail.current} · <span>{f.grade}</span></h4>
  <p>{detail.comparisonNote} · {detail.reference} · Change {detail.absolute??'Unavailable'}</p>
  <small>{detail.limitation}</small><p>{detail.next}</p>{!tracked.has(f.id)&&bookmark(data.savedFindings.includes(f.id)?f.id:trackKey(f.id,data.generation,f.current.window))}
  <button className="small-button" onClick={()=>navigate('Weekly plan')}>Review weekly plan</button>
  <button className="small-button" onClick={()=>navigate('Experiment lab')}>Plan an experiment</button></section>
 })}</article>)}
 {!result.improvements.groups.length&&<p>No supported priority yet. Longer or more comparable observations may be needed.</p>}</>}
 {(market?data.savedMarkets:data.savedFindings).filter(key=>!anchors.get(key)&&(market?!result.markets?.groups.some(g=>g.opportunities.some(o=>o.id===key)):!result.improvements?.groups.some(g=>g.findings.some(f=>f.id===key)))).map((key,i)=><p key={key}>Saved {market?'market':'finding'} {i+1} · Evidence no longer available {bookmark(key)}</p>)}
 </section>
}

type Publication=Extract<Awaited<ReturnType<typeof publications>>,{ok:true}>['value'][number]
function OwnerPreview({workspace,id,target}:{workspace:string;id:string;target?:number|null}){
 const [preview,setPreview]=useState<PrivateSummary|null>(null)
 const [printing,print]=useState(false),[notice,message]=useState(''),[minimum,setMinimum]=useState(target==null?'':String(target))
 const load=async(exportNow:boolean)=>{
  const result=await currentReport(workspace,id).catch(()=>null)
  if(!result?.ok||!result.value){setPreview(null);message('No current verified observations for this report.');return}
  if(exportNow&&JSON.stringify(preview)!==JSON.stringify(result.value)){
   setPreview(result.value);message('The evidence changed. Review the refreshed preview before printing.');return
  }
  message('');setPreview(result.value)
  if(exportNow){
   flushSync(()=>print(true))
   try{window.print()}finally{print(false)}
  }
 }
 const assessment=preview&&assessReport(preview,minimum===''?null:Number(minimum))
 const documentView=preview&&<article className="c14-document">
  <h3>Instagram publication report</h3><p>Lifetime {preview.metric} · {preview.observations.length} of {preview.references} publication references measured</p>
  {preview.observations.map(o=><p key={o.number}>Post {o.number} · {o.value.toLocaleString('en-IN')} · Observed {o.day} UTC</p>)}
  {preview.total!==null&&<p>Gross total · {preview.total.toLocaleString('en-IN')}</p>}
  <p>Post reach cannot establish unique campaign reach. Results do not establish conversions or revenue.</p>
 </article>
 return <section className="c15-preview"><button className="small-button" onClick={()=>load(false)}>Preview report</button>
 {notice&&<p role="status">{notice}</p>}
 {preview&&<>{documentView}
 {preview.total!==null&&<><label>Compare with a minimum target<input type="number" min="0" value={minimum} onChange={e=>setMinimum(e.target.value)}/></label>
 {minimum!==''&&<p>{assessment?.target.status.replaceAll('-',' ')} · Difference {assessment?.difference?.absolute??'Unavailable'}</p>}</>}
 <div className="c14-print-controls"><button className="small-button primary" onClick={()=>load(true)}>Print / Save as PDF</button>
 <button className="small-button" onClick={()=>setPreview(null)}>Close preview</button></div></>}
 {printing&&createPortal(<div className="c14-print-route c15-print-root">{documentView}</div>,document.body)}</section>
}

export function ReportEvidence({workspace,data,save}:{workspace:string;data:Connected;save:(cmd:string,fields:Record<string,string>,id:string,revision:number)=>Promise<boolean>}){
 const [rows,setRows]=useState<Publication[]>([]),[error,setError]=useState(''),[revision,reload]=useState(0)
 useEffect(()=>{
  let active=true
  publications(workspace).then(r=>{if(active){if(r.ok)setRows(r.value);else setError(r.message)}}).catch(()=>{if(active)setError('Unable to check publications.')})
  return ()=>{active=false}
 },[workspace,revision])
 const groups=new Map<string,Publication[]>()
 for(const row of rows)groups.set(row.collaboration,[...(groups.get(row.collaboration)??[]),row])
 const media=new Map(data.media.map(m=>[m.id,m]))
 return <section className="panel"><h2>Publication evidence</h2>
 <p>Only authorized media with an exact matching reference can be associated. Lifetime exposure is not unique audience reach or proof of payment.</p>
 {error&&<p role="status">{error}</p>}
 {!rows.length&&<p>No eligible publication references.</p>}
 {Array.from(groups,([id,items])=>{
  const settings=data.reports.find(x=>x.collaboration===id)
  const metric=settings?.metrics[0]??'views'
  const sample=(id:string)=>{const post=media.get(id);return post&&reportSample(post,settings)}
  const summary=interactionSummary(items.map(r=>{
   const metrics=r.media?sample(r.media)?.metrics:null
   return {contentId:r.media??r.publication,reach:metrics?.reach??null,interactions:metrics?.total_interactions??null}
  }))
  return <article key={id}><h3>{items[0].title}</h3>
  <form onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);void save('report',{minimum:String(form.get('minimum')??''),metric:String(form.get('metric')),from:String(form.get('from')),through:String(form.get('through'))},id,settings?.revision??0)}}>
   <label>Lifetime metric<select name="metric" defaultValue={metric}>{['views','reach','total_interactions'].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
   <p>Choose both dates to use the latest observation per post within that UTC range. Leave both blank for the latest available totals.</p>
   <label>Observed from<input type="date" name="from" defaultValue={settings?.from??''}/></label>
   <label>Through<input type="date" name="through" defaultValue={settings?.through??''}/></label>
   <label>Minimum target for this metric<input name="minimum" type="number" min="0" max="9007199254740991" defaultValue={settings?.minimum??''}/></label>
   <button className="small-button">Save report setting</button></form>
   <ReportHistory key={settings?.revision} workspace={workspace} id={id} creator/>
  {items.map(r=>{
   const link=validLink(r.link),match=link&&data.media.find(m=>m.permalink===link)
   return <p key={r.publication}>{r.title} · {r.media?'Verified media · '+metric.replaceAll('_',' ')+' '+(sample(r.media)?.metrics?.[metric]??'Unavailable'):match?<button className="small-button" onClick={async()=>{
    const res=await associate(workspace,r.publication,match.id)
    setError(res.ok?'':res.message);reload(n=>n+1)
   }}>Verify linked Instagram media</button>:'No verified match'}
   {r.brand&&r.association&&(r.shared||commercialInstagramDisclosure)&&<button className="small-button" onClick={async()=>{
    if(!r.association||(!r.shared&&!confirm('Share lifetime views for this post with '+r.brand+' for 30 days? This requires your published Views selection and an active connection.')))return
    const res=await shareViews(workspace,r.publication,r.association,!r.shared)
    setError(res.ok?'':res.message);reload(n=>n+1)
   }}>{r.shared?'Revoke views grant':'Share views with '+r.brand}</button>}</p>
  })}
  <p>Coverage {summary.eligibleCount} / {summary.applicableCount} references · Interactions per 100 post-level accounts reached {summary.weightedPercent?.toFixed(2)??'Unavailable'}</p><OwnerPreview target={settings?.minimum} key={metric+revision+':'+settings?.revision} workspace={workspace} id={id}/></article>
 })}
 </section>
}

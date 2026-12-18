'use client'

import { commercialWorkspaceLabel } from '@/lib/campaigns/identity'
import { useMemo, useRef, useState } from 'react'
import { formatINR, type Application, type ApplicationStatus, type Campaign } from '@/lib/ccb-data'
import { APPLICATION_STATUSES, allowedApplicationTransitions } from '@/lib/opportunity-applications'
import { applicantMatches, declaredFee, filterApplicants, joinApplicants, revalidatePlan, reviewBatchLimit,
  reviewIndex, reviewRevision, summarizeApplications, type Decision, type DecisionRequest, type PlanReference,
  type ReviewFilters, type validateDecision } from '@/lib/application-review'
import { prepareDirectory } from '@/lib/planning/prepare'
import { explain } from '@/lib/brand-matching/scoring'
import { formatCampaignMoney, totalBudgetMoney } from '@/lib/campaigns/money'
import type { ComparisonProfile } from '@/lib/creator-comparison/model'
import type { CreatorShortlist } from '@/lib/creator-shortlists/model'
import type { PortfolioProjection } from '@/lib/portfolio-projection'

type Props = {
  brand:string; campaigns:Campaign[]; applications:Application[]; directory:ReadonlyMap<string,ComparisonProfile>
  published:PortfolioProjection|null; preparedPool?:ReturnType<typeof prepareDirectory>; lists:CreatorShortlist[]; day:string; reference:PlanReference|null; initialCampaign:string
  decide:(request:DecisionRequest,confirmed?:boolean)=>ReturnType<typeof validateDecision>
  compare:(ids:string[])=>boolean; navigate:(page:string,context?:string)=>void
}
const actions:Record<Decision,string>={Shortlisted:'Shortlist applicants',Rejected:'Reject applicants',Accepted:'Select applicants'}
const groups={recommended:'Supported match',confirmation:'Needs confirmation',insufficient:'Limited evidence',excluded:'Mandatory mismatch',unknown:'Evidence unavailable'}
const percentage=(value:number|null)=>value===null?'Unavailable':Math.round(value*100)+'%'
const pageSize=12

export function ApplicationReview({brand,campaigns,applications,directory,published,preparedPool,lists,day,reference,initialCampaign,decide,compare,navigate}:Props) {
  const index=useMemo(()=>reviewIndex(brand,campaigns,applications),[brand,campaigns,applications])
  const [selectedCampaign,setCampaign]=useState(initialCampaign || reference?.spec.campaign || '')
  const campaign=index.owned.find(row=>row.id===selectedCampaign)??index.owned.find(row=>index.byCampaign.has(row.id))??index.owned[0]
  const records=campaign?index.byCampaign.get(campaign.id)??[]:[]
  const [filters,setFilters]=useState<ReviewFilters>({sort:'recent'})
  const [page,setPage]=useState(0)
  const [checked,setChecked]=useState<string[]>([])
  const [notice,setNotice]=useState('')
  const [showPlan,setShowPlan]=useState(false)
  const [pending,setPending]=useState<{request:DecisionRequest; names:string[]; confirmationRequired:boolean; basis:string}|null>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const pool=useMemo(()=>preparedPool??prepareDirectory(directory,published,day),[preparedPool,directory,published,day])
  const matchPool=useMemo(()=>campaign?applicantMatches(campaign,records,directory,pool,day):null,[campaign,records,directory,pool,day])
  const rows=useMemo(()=>matchPool?joinApplicants(records,directory,matchPool,day):[],[records,directory,matchPool,day])
  const visible=useMemo(()=>filterApplicants(rows,filters),[rows,filters])
  const summary=useMemo(()=>summarizeApplications(records,campaign?.creators??0),[records,campaign?.creators])
  const options=useMemo(()=>({
    categories:[...new Set(rows.flatMap(row=>row.profile?.row.fields.category??[]))].sort(),
    languages:[...new Set(rows.flatMap(row=>row.profile?.row.fields.language??[]))].sort(),
  }),[rows])
  const plan=useMemo(()=>showPlan && reference && campaign?revalidatePlan(reference,campaign,brand,day,directory,pool,lists):null,
    [showPlan,reference,campaign,brand,day,directory,pool,lists])
  const latestPage=Math.max(0,Math.min(page,Math.ceil(visible.length/pageSize)-1))
  const update=(change:Partial<ReviewFilters>)=>{setFilters(old=>({...old,...change}));setPage(0);setChecked([])}
  const budget=campaign?totalBudgetMoney(campaign):null
  function begin(next:Decision,targets:Application[]){
    if(!campaign)return
    const request={campaignId:campaign.id,revision:reviewRevision(campaign),targets:targets.map(({id,status,rate})=>({id,status,rate})),next}
    const preview=decide(request)
    if(!preview.ok){setNotice(preview.message);return}
    setNotice('')
    setPending({request,names:preview.targets.map(row=>row.creator),confirmationRequired:preview.confirmationRequired,basis:preview.basis})
    dialog.current?.showModal()
  }
  function compareApplicants(applicants:Application[]){
    if(!compare(applicants.map(row=>row.creatorId))){setNotice('Comparison supports up to four currently discoverable creators. Review the existing comparison selection.');return}
    navigate('Creator Comparison')
  }
  function confirm(){
    if(!pending)return
    const fresh=decide(pending.request)
    if(fresh.ok && fresh.basis!==pending.basis){
      setNotice('Campaign capacity or commercial evidence changed. Review the selection again.')
    }else{
      const result=fresh.ok?decide(pending.request,true):fresh
      setNotice(result.ok?'Decision recorded.':result.message)
      if(result.ok)setChecked([])
    }
    dialog.current?.close()
  }
  const chosen=rows.filter(row=>checked.includes(row.application.id)).map(row=>row.application)
  return <div className="b09-review">
    <div className="page-title-row"><div><h1 className="page-title">Applications</h1><p className="page-subtitle">Review applicants and record campaign decisions.</p></div></div>
    {!campaign ? <div className="empty-state">No campaigns in this {commercialWorkspaceLabel(brand)}.</div> : <section className="panel panel-spaced">
      <div className="toolkit-form-grid">
        <label>Campaign<select value={campaign.id} onChange={event=>{setCampaign(event.target.value);setChecked([]);setNotice('');setShowPlan(false);setPage(0)}}>{index.owned.map(row=><option value={row.id} key={row.id}>{row.title}</option>)}</select></label>
      </div>
      <h2 className="panel-title">Application overview</h2>
      <p>{summary.received} received · {summary.counts.get('Under review')??0} under review · {summary.counts.get('Shortlisted')??0} shortlisted · {summary.selected} selected applications · {summary.counts.get('Rejected')??0} rejected · {summary.counts.get('Withdrawn')??0} withdrawn</p>
      <p>{summary.remaining} of {campaign.creators} creator slots remaining · {rows.filter(row=>!row.match||row.match.group==='confirmation').length} applicants need evidence confirmation</p>
      <p>Campaign ceiling {formatCampaignMoney(budget)} · Recorded agreement-stage fees {budget?.currency==='INR' && summary.committed!==null?formatINR(summary.committed/100):'Unavailable'}</p>
      <p>Current requirements revision {campaign.requirementsRevision??1}{campaign.deliverableRequirements?.length?' · '+campaign.deliverableRequirements.map(row=>row.quantityPerCreator+' '+row.format).join(', ')+' per creator':''}{campaign.startDate&&campaign.endDate?' · '+campaign.startDate+' to '+campaign.endDate:''}</p>
      {reference?.spec.campaign===campaign.id && <><button className="small-button" type="button" onClick={()=>setShowPlan(!showPlan)}>{showPlan?'Hide planning recommendation':'Review planning recommendation'}</button>
        {showPlan && <p role="status">{plan?('Verified against current campaign and authorized package terms · '+formatCampaignMoney({currency:reference.spec.currency,minorUnits:reference.plan.cost})+' · '+plan.map(offer=>(directory.get(offer.creator)?.row.name??'Creator')+' ('+offer.terms+')').join(', ')):'The saved planning context is outdated or its evidence is unavailable. Generate a fresh plan.'}</p>}</>}
      <button className="small-button" type="button" onClick={()=>navigate('Campaign Planner',campaign.id)}>Open campaign planner</button>
    </section>}
    {campaign&&<section className="panel panel-spaced">
      <h2 className="panel-title">Review applicants</h2>
      <div className="toolkit-form-grid">
        <label>Search applicants<input type="search" value={filters.query??''} onChange={e=>update({query:e.target.value})} placeholder="Name or username"/></label>
        <label>Status<select value={filters.status??''} onChange={e=>update({status:(e.target.value||undefined) as ApplicationStatus|undefined})}><option value="">All statuses</option>{APPLICATION_STATUSES.filter(status=>status!=='Invited').map(status=><option key={status}>{status}</option>)}</select></label>
        <label>Order<select value={filters.sort} onChange={e=>update({sort:e.target.value as ReviewFilters['sort']})}><option value="recent">Most recent</option><option value="oldest">Oldest pending</option><option value="compatibility">Campaign compatibility</option><option value="followers">Shared followers</option><option value="status">Application status</option></select></label>
      </div>
      <details><summary>More filters</summary><div className="toolkit-form-grid">
        <label>Submitted from<input type="date" value={filters.from??''} onChange={e=>update({from:e.target.value})}/></label>
        <label>Submitted through<input type="date" value={filters.through??''} onChange={e=>update({through:e.target.value})}/></label>
        <label>Category<select value={filters.category??''} onChange={e=>update({category:e.target.value})}><option value="">All categories</option>{options.categories.map(label=><option key={label}>{label}</option>)}</select></label>
        <label>Language<select value={filters.language??''} onChange={e=>update({language:e.target.value})}><option value="">All languages</option>{options.languages.map(label=><option key={label}>{label}</option>)}</select></label>
        <label>Compatibility<select value={filters.match??''} onChange={e=>update({match:(e.target.value||undefined) as ReviewFilters['match']})}><option value="">All matching states</option>{Object.entries(groups).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <label>Follower evidence<select value={filters.evidence??''} onChange={e=>update({evidence:(e.target.value||undefined) as ReviewFilters['evidence']})}><option value="">All evidence states</option><option value="available">Shared measurement</option><option value="unavailable">Unavailable</option></select></label>
        <label>Minimum shared followers<input min={0} step={1} type="number" value={filters.minimumFollowers??''} onChange={e=>update({minimumFollowers:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>
      </div></details>
      <div className="toolkit-report-actions">
        <button className="small-button" disabled={!chosen.length} onClick={()=>compareApplicants(chosen)}>Compare checked</button>
        {Object.entries(actions).map(([key,label])=><button className="small-button" key={key} disabled={!chosen.length} onClick={()=>begin(key as Decision,chosen)}>{label}</button>)}
      </div>
      <p role="status">{notice||visible.length+' matching applications'}</p>
      {visible.length===0 && <div className="empty-state">{rows.length?'No applicants match these filters.':'No applications have been received for this campaign.'}</div>}
      {visible.slice(latestPage*pageSize,(latestPage+1)*pageSize).map(({application,profile,match,submitted,followers})=><article className="panel panel-spaced b09-applicant" key={application.id}>
        <label><input type="checkbox" checked={checked.includes(application.id)} disabled={checked.length>=reviewBatchLimit&&!checked.includes(application.id)} onChange={e=>setChecked(current=>e.target.checked?[...current,application.id]:current.filter(id=>id!==application.id))}/> {application.creator}</label>
        <p>{application.status} · {declaredFee(application)===null?'Proposal unavailable':formatINR(application.rate)+' proposed'} · {groups[match?.group??'unknown']}</p>
        <details><summary>Review {application.creator}</summary>
          <p>{submitted?'Submitted '+submitted.slice(0,10):'Submission date unavailable'} · {application.submittedRequirementsRevision===undefined?'Original requirements revision unavailable':application.submittedRequirementsRevision===(campaign.requirementsRevision??1)?'Applied under the current requirements':'Applied under earlier requirements. Review the current brief.'}</p>
          {profile?<><p>{[profile.row.handle,...profile.row.fields.category,...profile.row.fields.language,...profile.row.fields.skill].join(' · ')}</p>
            <button className="small-button" onClick={()=>navigate('Creator Evaluation',application.creatorId)}>View profile and evaluation</button>
            <button className="small-button" onClick={()=>compareApplicants([application])}>Compare creator</button></>:<p>Current public profile is unavailable. Application history remains accessible.</p>}
          <p>Shared followers · {followers===undefined?'Unavailable':followers.toLocaleString('en-IN')}</p>
          {match&&<><p>Observed fit {percentage(match.score.observed)} · Evidence coverage {percentage(match.score.coverage)} · Supported range {percentage(match.score.lower)}–{percentage(match.score.upper)}</p>
            <ul>{explain(match).map(text=><li key={text}>{text}</li>)}</ul></>}
          {matchPool?.limitations.length ? <p>Confirm additional criteria · {matchPool.limitations.join(', ')}</p>:null}
          <details><summary>Decision history</summary>{application.stageHistory?.length?<ol>{application.stageHistory.map((event,i)=><li key={i}><time dateTime={event.at}>{event.at.slice(0,10)}</time> · {event.status}{event.requirementsRevision?' · Requirements revision '+event.requirementsRevision:''}</li>)}</ol>:<p>No dated stage history recorded.</p>}</details>
        </details>
        <div className="toolkit-report-actions">{allowedApplicationTransitions('brand',application.status).filter((status):status is Decision=>Object.hasOwn(actions,status)).map(status=><button key={status} className="small-button" onClick={()=>begin(status,[application])}>{status==='Accepted'?'Select applicant':status==='Shortlisted'?'Shortlist applicant':'Reject applicant'}</button>)}</div>
      </article>)}
      {visible.length>pageSize && <div className="toolkit-report-actions"><button className="small-button" disabled={latestPage===0} onClick={()=>setPage(latestPage-1)}>Previous</button><span>Page {latestPage+1} of {Math.ceil(visible.length/pageSize)}</span><button className="small-button" disabled={(latestPage+1)*pageSize>=visible.length} onClick={()=>setPage(latestPage+1)}>Next</button></div>}
    </section>}
    <dialog ref={dialog} className="panel b09-confirmation" aria-labelledby="b09-confirm-title" onClose={()=>setPending(null)}>
      <h2 id="b09-confirm-title">{pending?actions[pending.request.next]:'Review decision'}</h2>
      <p>{pending?.names.join(', ')}</p>
      {pending?.request.next==='Accepted'&&<p>{pending.confirmationRequired?'Pricing, eligibility or booking evidence still needs confirmation. ':'Current package terms satisfy the applicable checks. '}Selection records acceptance and may open an existing demo negotiation record.</p>}
      <div className="toolkit-report-actions"><button className="small-button" autoFocus onClick={()=>dialog.current?.close()}>Cancel</button><button className="small-button primary" onClick={confirm}>Confirm decision</button></div>
    </dialog>
  </div>
}

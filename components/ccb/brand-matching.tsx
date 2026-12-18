'use client'

import { commercialWorkspaceLabel } from '@/lib/campaigns/identity'
import { useEffect, useMemo, useState } from 'react'
import type { Campaign } from '@/lib/ccb-data'
import { campaignOwnerMatches } from '@/lib/campaigns/identity'
import { pageOf } from '@/lib/discovery/search'
import type { Candidate } from '@/lib/brand-matching/features'
import { campaignStartingBrief, campaignMatchingLimitations, normalizeBrief, labels, type Key, type DraftRule, type Rule } from '@/lib/brand-matching/brief'
import { assess, rank, explain, type GroupStatus } from '@/lib/brand-matching/scoring'
import { workedExample } from '@/lib/brand-matching/examples'

const hints:Record<Key,string> = {category:'Finance, Education',skill:'Editing, storytelling',location:'Hyderabad',language:'Telugu, English',
  service:'Instagram Reels',country:'India, United States',city:'Hyderabad',age:'18–24',distribution:'India=60, Other=40',
  followers:'10000, 50000',reel:'10000',engagement:'5',growth:'50',price:'10000',percentile:'cohort',availability:'2026-12-15, 2026-12-18'}
const titles:Record<GroupStatus,string>={recommended:'Recommended',confirmation:'Needs confirmation',insufficient:'Limited evidence',excluded:'Outside requirements'}
const statuses=Object.keys(titles) as GroupStatus[]
const fresh=(key:Key='category'):DraftRule=>({key,mode:key==='availability'||key==='followers'?'required':'preferred',input:key==='percentile'?'cohort':''})
type Props={brand:string;day:string;prepared:{rows:Candidate[];cohort:number[]}|null;campaigns:Campaign[];saved:string[];compared:string[]
  brief:Rule[]|null;onBriefChange:(brief:Rule[]|null)=>void;save:(id:string)=>void;compare:(id:string)=>void;open:(id:string)=>void}
export function BrandMatching({brand,day,prepared,campaigns,saved,compared,save,compare,open,brief,onBriefChange}:Props){
  const [draft,setDraft]=useState<DraftRule[]>(()=>brief??[fresh()])
  const [error,setError]=useState('')
  const [group,setGroup]=useState<GroupStatus>('recommended')
  const [page,setPage]=useState(1)
  const [campaign,setCampaign]=useState(()=>brief?.find(rule=>rule.sourceCampaignId)?.sourceCampaignId??'')
  const [example,setExample]=useState<ReturnType<typeof workedExample>|null>(null)
  const results=useMemo(()=>brief&&prepared?rank(assess(prepared.rows,brief,prepared.cohort,day)):[],[brief,prepared,day])
  const matchingCampaigns=useMemo(()=>campaigns.filter(item=>campaignOwnerMatches(item,brand)&&!['Cancelled','Archived'].includes(item.status)),[campaigns,brand])
  const grouped=useMemo(()=>Object.fromEntries(statuses.map(k=>[k,results.filter(m=>m.group===k)])) as Record<GroupStatus,typeof results>,[results])
  const view=pageOf(grouped[group],page)
  function edit(rules:DraftRule[]){setDraft(rules.map(({sourceCampaignId:_,sourceRequirementsRevision:__,...rule})=>rule));setCampaign('');onBriefChange(null);setError('');setPage(1)}
  function patch(i:number,rule:DraftRule){edit(draft.map((r,j)=>j===i?rule:r))}
  function generate(rules:DraftRule[]){
    try{onBriefChange(normalizeBrief(rules));setError('');setGroup('recommended');setPage(1)}
    catch(e){onBriefChange(null);setError(e instanceof Error?e.message:'Check the campaign requirements.')}
  }
  useEffect(()=>{
    const source=brief?.find(rule=>rule.sourceCampaignId)
    if(!source?.sourceCampaignId)return
    const current=matchingCampaigns.find(item=>item.id===source.sourceCampaignId)
    if(!current){onBriefChange(null);setCampaign('');setDraft([fresh()]);setError(`This campaign is no longer available in the current ${commercialWorkspaceLabel(brand)}.`);return}
    if((current.requirementsRevision??1)===source.sourceRequirementsRevision)return
    const adapted=campaignStartingBrief(current)
    try{const normalized=normalizeBrief(adapted);setCampaign(current.id);setDraft(adapted);onBriefChange(normalized);setError('Campaign requirements changed. The matching brief was refreshed.')}
    catch(e){onBriefChange(null);setCampaign(current.id);setDraft(adapted);setError(e instanceof Error?e.message:'Review the updated campaign requirements.')}
  },[brief,matchingCampaigns,onBriefChange])
  return <section className="panel b02-search b03-matching">
    <form onSubmit={e=>{e.preventDefault();generate(draft)}}>
      <div className="b02-controls"><h2 className="panel-title">Campaign brief</h2>
        <label>Campaign <select value={campaign} onChange={e=>{const value=e.target.value;const c=matchingCampaigns.find(c=>c.id===value);setCampaign(value);setDraft(c?campaignStartingBrief(c):[fresh()]);onBriefChange(null);setError('')}}>
          <option value="">Custom brief</option>{matchingCampaigns.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <button className="small-button" type="button" onClick={()=>{const example:DraftRule[]=[{key:'category',mode:'preferred',input:'Finance'},{key:'language',mode:'required',input:'Telugu'}];edit(example);generate(example)}}>Try example brief</button></div>
      <p className="field-hint">Choose the attributes that matter to this campaign. All listed attributes in a required field must match.</p>
      {draft.map((r,i)=><fieldset className="b03-rule" key={i}><legend>Requirement {i+1}</legend>
        <label>Criterion<select value={r.key} onChange={e=>patch(i,fresh(e.target.value as Key))}>{(Object.keys(labels) as Key[]).map(k=><option key={k} value={k} disabled={draft.some((d,j)=>j!==i&&d.key===k)}>{labels[k]}</option>)}</select></label>
        <label>Priority<select value={r.mode} disabled={Boolean(r.requiredInput!==undefined||r.preferredInput!==undefined)||['availability','followers','distribution','percentile'].includes(r.key)} onChange={e=>patch(i,{...r,mode:e.target.value as DraftRule['mode']})}><option value="preferred">Preferred</option><option value="required">Required</option></select></label>
        {r.requiredInput!==undefined||r.preferredInput!==undefined ? <>
          {r.requiredInput!==undefined&&<label>Mandatory {labels[r.key].toLowerCase()}<input maxLength={512} value={r.requiredInput} placeholder={hints[r.key]} onChange={e=>patch(i,{...r,requiredInput:e.target.value})}/></label>}
          {r.preferredInput!==undefined&&<label>Preferred {labels[r.key].toLowerCase()}<input maxLength={512} value={r.preferredInput} placeholder={hints[r.key]} onChange={e=>patch(i,{...r,preferredInput:e.target.value})}/></label>}
        </> : <label>{labels[r.key]}<input maxLength={512} value={r.input} readOnly={r.key==='percentile'} placeholder={hints[r.key]} onChange={e=>patch(i,{...r,input:e.target.value})}/></label>}
        {['country','city','age'].includes(r.key)&&(r.requiredInput!==undefined||r.preferredInput!==undefined ? <>
          {r.requiredInput!==undefined&&<label>Mandatory target share (%)<input type="number" min="0.01" max="100" step="any" value={r.requiredThreshold??''} onChange={e=>patch(i,{...r,requiredThreshold:e.target.value})}/></label>}
          {r.preferredInput!==undefined&&<label>Preferred target share (%)<input type="number" min="0.01" max="100" step="any" value={r.preferredThreshold??''} placeholder="100" onChange={e=>patch(i,{...r,preferredThreshold:e.target.value})}/></label>}
        </> : <label>Target share (%)<input type="number" min="0.01" max="100" step="any" value={r.threshold??''} placeholder={r.mode==='preferred'?'100':'Required'} onChange={e=>patch(i,{...r,threshold:e.target.value})}/></label>)}
        {draft.length>1&&<button type="button" className="small-button" onClick={()=>edit(draft.filter((_,j)=>j!==i))}>Remove</button>}
      </fieldset>)}
      <div className="b02-controls"><button type="button" className="small-button" disabled={draft.length===Object.keys(labels).length} onClick={()=>edit([...draft,fresh((Object.keys(labels) as Key[]).find(k=>!draft.some(r=>r.key===k))!)])}>Add criterion</button>
        <button className="small-button primary">Find matches</button></div>
    </form>
    {campaign&&matchingCampaigns.find(item=>item.id===campaign)&&campaignMatchingLimitations(matchingCampaigns.find(item=>item.id===campaign)!).length>0&&<p className="field-hint">The existing B03 workspace cannot represent: {campaignMatchingLimitations(matchingCampaigns.find(item=>item.id===campaign)!).join('; ')}. Those requirements stay in the campaign and creator opportunity.</p>}
    <details onToggle={e=>{if(e.currentTarget.open && !example) setExample(workedExample())}}>
      <summary>Worked example with fictional measurements</summary>
      {example&&<div><p>A fictional studio has evidence for every preference in this example brief. Its observed compatibility is {Math.round(example.score.observed!*10000)/100}% with 100% coverage.</p>
        <ul>{example.details.map(line=><li key={line}>{line}</li>)}</ul></div>}
    </details>
    {error&&<p role="alert">{error}</p>}
    {!brief?<p className="field-hint">Generate matches to review creators against your brief.</p>:<>
      <div className="b02-controls" aria-label="Match groups">{statuses.map(k=><button className="small-button" key={k} aria-pressed={group===k} onClick={()=>{setGroup(k);setPage(1)}}>{titles[k]} ({grouped[k].length})</button>)}</div>
      <p className="field-hint">{group==='recommended'?'Ordered by supported compatibility across the full brief. Percentages describe the observed preferences.':group==='confirmation'?'A mandatory requirement needs more information.':group==='insufficient'?'Mandatory checks passed. There is insufficient preference evidence to rank these creators.':'At least one mandatory requirement is incompatible.'}</p>
      {!view.rows.length&&<p>No creators in this group.</p>}
      <div className="creator-grid">{view.rows.map(m=><article className="creator-card" key={m.id}><div className="creator-main"><h3>{m.name}</h3><p>{m.source==='sample'?'Fictional marketplace profile':'Published creator portfolio'}</p></div>
        {m.group==='recommended'&&<strong>{Math.round(m.score.observed!*100)}% observed fit · {Math.round(m.score.coverage*100)}% evidence coverage</strong>}
        <ul>{explain(m).map(reason=><li key={reason}>{reason}</li>)}</ul>
        <div className="creator-card-actions-buttons"><button className="small-button primary" onClick={()=>open(m.id)}>View profile</button><button className="small-button" aria-pressed={saved.includes(m.id)} disabled={saved.includes(m.id)} onClick={()=>save(m.id)}>{saved.includes(m.id)?'Saved':'Save'}</button><button className="small-button" aria-pressed={compared.includes(m.id)} onClick={()=>compare(m.id)}>{compared.includes(m.id)?'Compared':'Compare'}</button></div>
      </article>)}</div>
      {view.pages>1&&<nav className="b02-controls" aria-label="Match pages"><button className="small-button" disabled={view.page===1} onClick={()=>setPage(view.page-1)}>Previous</button>Page {view.page} of {view.pages}<button className="small-button" disabled={view.page===view.pages} onClick={()=>setPage(view.page+1)}>Next</button></nav>}
    </>}
  </section>
}

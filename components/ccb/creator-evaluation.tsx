'use client'

import { displayDate } from '@/lib/foundation/display-date'
import { useMemo, useState, type ReactNode } from 'react'
import { prepareEvaluation, evaluateCreator, explainEvaluation, formatNumber as number, type Evaluation } from '@/lib/creator-evaluation/model'
import { workedEvaluation } from '@/lib/creator-evaluation/example'
import type { ComparisonProfile } from '@/lib/creator-comparison/model'
import type { Outcomes } from '@/lib/creator-evaluation/delivery'

const percent=(v:number)=>number(v*100)+'%'
function Dimension({title,children}:{title:string;children:ReactNode}) {
  return <section className="b05-dimension"><h3>{title}</h3>{children}</section>
}
function Evidence({model:m,completed}:{model:Evaluation;completed?:Props['completed']}) {
  const notes=explainEvaluation(m), d=m.delivery
  const group=(name:string)=>m.measurements.filter(r=>r.group===name).map(r=><p key={r.key}><strong>{number(r.value)} {r.signature.unit}</strong> · {r.label}<small>{r.context}{r.count ? ' · '+r.count+' posts' : ''}</small></p>)
  return <>
    <section className="b05-highlights"><h3>Evaluation highlights</h3>{notes.map(note=><p key={note}>{note}</p>)}</section>
    <div className="b05-grid">
      <Dimension title="Typical content performance">{group('Content performance')}
        {m.content.map(c=><p key={c.format+c.metric+c.scope+c.zone}><strong>{number(c.stats.median!)} median {c.metric}</strong> · {c.stats.n} selected {c.format} posts
          <small>Seven days after publication · {c.scope} · {displayDate(c.start)} to {displayDate(c.end)} · {c.zone}</small>
          {c.stats.iqr!==null && <small>Middle half of observations {number(c.stats.q1!)}–{number(c.stats.q3!)}</small>}</p>)}
        {!group('Content performance').length&&!m.content.length&&<p>Comparable fixed-age content measurements are unavailable.</p>}</Dimension>
      <Dimension title="Engagement">{m.composition.map(c=><p key={c.period}><strong>Reported interaction mix</strong><small>{c.parts.map(p=>p.label+' '+percent(p.share)).join(', ')} of these shared components. {c.context}</small></p>)}{group('Analytics').filter(el=>el.key!=='followers'&&el.key!=='completedCollaborations')}
        {m.pairs.map(({format,scope,zone,rates})=><p key={format+scope+zone}><strong>{number(rates.weighted!)}% weighted engagement per reach</strong><small>Across {rates.count} paired {format} posts at seven days · {scope} · {zone}. Mean individual rate {number(rates.mean!)}%, median {number(rates.median!)}%.</small></p>)}
        {!m.measurements.some(r=>r.group==='Analytics'&&r.key!=='followers'&&r.key!=='completedCollaborations')&&!m.pairs.length&&<p>No qualified account or post engagement measurements.</p>}</Dimension>
      <Dimension title="Consistency and concentration">{m.content.length ? m.content.map(c=><div key={c.format+c.metric+c.scope+c.zone}><p><strong>{c.format} · {c.metric}</strong><small>Median absolute deviation {number(c.stats.mad!)}{c.stats.relativeMad===null ? '. Relative dispersion unavailable.' : ' ('+percent(c.stats.relativeMad)+' of the median).'}</small></p>
        {c.stats.contribution?.top1!=null&&<p>Largest post contributed {percent(c.stats.contribution.top1)} of selected {c.metric}. Effective post count {number(c.stats.contribution.effective!)}.</p>}
        <p>{c.stats.unusual===null?'Too little variation or evidence to assess unusual values.':c.stats.unusual+' unusual observations retained in the sample.'}</p></div>) : <p>At least three comparable shared posts are needed to describe variation.</p>}</Dimension>
      <Dimension title="Historical growth">{group('Growth')}{m.measurements.filter(r=>r.key==='followers').map(r=><p key={r.key}>{number(r.value)} followers · {r.context}</p>)}
        {m.growth ? <p><strong>{number(m.growth.change)} followers</strong> across {m.growth.n} dated readings{m.growth.relative!==null?' ('+percent(m.growth.relative)+')':''}.
          <small>{displayDate(m.growth.start)} to {displayDate(m.growth.end)}. Average {number(m.growth.perDay)} per day{m.growth.slope!==null?', robust trend '+number(m.growth.slope)+' followers per day':''}.</small></p> : <p>A dated follower series is unavailable for trend estimation.</p>}</Dimension>
      <Dimension title="Audience composition">{m.audience.length ? m.audience.map(a=><div key={a.key}><strong>{a.label}</strong><small>{a.context}</small>
        <ul className="b05-bars">{a.partition.segments.map(s=><li key={s.label}><span>{s.label}</span><strong>{percent(s.share)}</strong><meter min={0} max={1} value={s.share} aria-label={s.label+' share'}/></li>)}</ul>
        <p>{a.partition.complete?'Effective category count '+number(a.partition.effective!)+'.':'Unreported share '+percent(a.partition.unreported)+'.'}</p></div>) : <p>No shared aggregate audience distribution.</p>}
        <small>Audience figures describe groups. Individual follower authenticity cannot be assessed.</small></Dimension>
      <Dimension title="Historical delivery">
       {completed&&<p><strong>{completed.done} of {completed.total} fulfilled</strong> across {completed.agreements} matched completed agreements in recent workspace history.</p>}{m.measurements.filter(r=>r.key==='completedCollaborations').map(r=><p key={r.key}>{r.value} selected completed {r.value===1?'collaboration':'collaborations'} shared by this creator.</p>)}{d && d.due>0 ? <><p><strong>{d.completed} of {d.due} due deliverables completed</strong> · {percent(d.completion!)}</p>
        <p>{d.timed ? d.onTime+' of '+d.timed+' dated completions on time ('+percent(d.punctuality!)+').' : 'Completion timing unavailable.'}</p>
        {d.reviewed>0&&<p>{d.revised} of {d.reviewed} reviewed deliverables required revisions.</p>}
        {d.interval&&<p>Nominal 95% Wilson interval {percent(d.interval[0])}–{percent(d.interval[1])} for these independent fictional outcomes.</p>}
        <small>The due-date measure includes mandatory deliverables after their deadline. Responsibility for delays is unknown.</small></> : <p>No mandatory deliverables have passed their due date in this workspace. Early completions are counted separately.</p>}</Dimension>
      <Dimension title="Comparable creators">{m.measurements.some(r=>r.benchmark) ? m.measurements.filter(r=>r.benchmark).map(r=><p key={r.key}><strong>{number(r.benchmark!.percentile)} percentile rank (0–100)</strong> · {r.label}
        <small>{r.benchmark!.n} comparable CCB creators, including this profile. {r.context}.</small></p>) : <p>Benchmark unavailable. At least ten distinct CCB creators must share the same measurement and period.</p>}</Dimension>
      <Dimension title="Evidence and booking"><p>Evaluated for {displayDate(m.asOf)}. {m.measurements.length} qualified account or format measurements and {m.audience.length} audience partitions.</p>
        <small>Prices and future booking capacity require separate confirmation.</small></Dimension>
    </div>
  </>
}
type Props={completed?:{done:number;total:number;agreements:number};authenticated?:boolean;brand:string;day:string;directory:ReadonlyMap<string,ComparisonProfile>;outcomes:ReadonlyMap<string,Outcomes>;
  id:string;select:(id:string)=>void;saved:string[];compared:string[];save:(id:string)=>void;compare:(id:string)=>void;open:(id:string)=>void}
export function CreatorEvaluation({completed,authenticated,brand,day,directory,outcomes,id,select,saved,compared,save,compare,open}:Props) {
  const [example,setExample]=useState(false)
  const index=useMemo(()=>prepareEvaluation(brand,directory,day),[brand,directory,day])
  const model=useMemo(()=>example ? workedEvaluation() : evaluateCreator(index,id,brand,day,outcomes.get(id)),[index,brand,day,id,outcomes,example])
  const row=directory.get(id)?.row
  return <section className="panel b05-evaluation">
    <div className="b02-controls"><label>Creator <select aria-label="Creator to evaluate" value={example?'worked-example':id} onChange={e=>{setExample(false);select(e.target.value)}}><option value="">Choose a creator</option>{example&&<option value="worked-example">Marigold Studio (fictional example)</option>}
      {[...directory.values()].map(p=><option key={p.row.id} value={p.row.id}>{p.row.name}</option>)}</select></label>
      {!authenticated&&<button className="small-button" aria-pressed={example} onClick={()=>setExample(!example)}>{example?'Close fictional example':'Open fictional worked example'}</button>}</div>
    {model ? <><header className="b05-heading"><div><h2>{example?'Marigold Studio':row?.name}</h2>
      <p>{example?'Fictional worked example · synthetic analytics and independent delivery outcomes':row?.source==='sample'?'Fictional marketplace profile':row?.source==='professional'?'Professional profile':row?.handle+' · Published portfolio'}</p></div>
      {!example&&row&&<p>{[...row.fields.category,...row.fields.skill,...row.fields.language].join(' · ')}</p>}
      {!example&&row&&<div className="b02-controls"><button className="small-button" onClick={()=>open(id)}>View profile</button>
        <button className="small-button" aria-pressed={saved.includes(id)} disabled={saved.includes(id)} onClick={()=>save(id)}>{saved.includes(id)?'Saved':'Save creator'}</button>
        <button className="small-button" aria-pressed={compared.includes(id)} onClick={()=>compare(id)}>{compared.includes(id)?'Compared':'Compare'}</button></div>}</header>
      <Evidence model={model} completed={example?undefined:completed}/></> : <p className="empty-state">Choose a discoverable creator to view their current evidence.</p>}
  </section>
}


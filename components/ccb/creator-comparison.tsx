'use client'

import { useMemo, useState, type ReactNode } from 'react'
import type { Match } from '@/lib/brand-matching/scoring'
import { availability, buildComparison, roundedValue, type ComparisonProfile } from '@/lib/creator-comparison/model'
import { comparisonExample, exampleDate } from '@/lib/creator-comparison/example'
import { comparisonLimit } from '@/lib/creator-comparison/selection'

const number = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2})
const percent = (ratio:number) => number.format(ratio*100)+'%'
const signed = (value:number) => (value>0?'+':'')+number.format(value)

function Table({title,profiles,children}:{title:string;profiles:ComparisonProfile[];children:ReactNode}) {
  return <div className="b04-table" role="region" aria-label={title} tabIndex={0}>
    <table className="data-table" role="table"><caption>{title}</caption>
      <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Measure</th>{profiles.map(({row})=><th role="columnheader" scope="col" key={row.id}>{row.name}</th>)}</tr></thead>
      <tbody role="rowgroup">{children}</tbody>
    </table>
  </div>
}

const sections = ['Analytics','Audience','Content performance','Growth','Commercial'] as const
const matchStatus = {recommended:'Recommended',insufficient:'Limited evidence',confirmation:'Needs confirmation',excluded:'Outside requirements'}

function ComparisonTables({model, reference, start='', end='', matches}:{model:ReturnType<typeof buildComparison>;reference:string;start?:string;end?:string;matches?:ReadonlyMap<string,Match>}) {
  const { profiles, rows } = model
  const labelById=new Map(profiles.map(p=>[p.row.id,p.row.name]))
  const referenceName = profiles.find(p=>p.row.id===reference)?.row.name
  return <>
    <Table title="Professional profiles" profiles={profiles}>
      {(['category','skill','language','location','service'] as const).map((key,i)=><tr role="row" key={key}><th role="rowheader" scope="row">{['Category','Skills','Languages','Location','Formats and services'][i]}</th>{profiles.map(({row})=><td role="cell" key={row.id}><span className="compare-name" aria-hidden="true">{row.name}</span>{row.fields[key].join(', ')||'Unavailable'}</td>)}</tr>)}
      <tr role="row"><th role="rowheader" scope="row">Shared collaboration history</th>{profiles.map(({row,portfolio})=><td role="cell" key={row.id}><span className="compare-name" aria-hidden="true">{row.name}</span>{portfolio?.collaborations.length ? portfolio.collaborations.map(c=>c.title+' · '+c.source).join(', ') : 'Unavailable'}</td>)}</tr>
    </Table>
    {sections.map(section=>{
      const group = rows.filter(row=>row.group===section)
      return <Table key={section} title={section} profiles={profiles}>
        {section==='Commercial'&&<tr role="row"><th role="rowheader" scope="row">Availability</th>{profiles.map(p=><td role="cell" key={p.row.id}><span className="compare-name" aria-hidden="true">{p.row.name}</span>{availability(p,start,end)}</td>)}</tr>}
        {group.map(row=><tr role="row" key={row.key}><th role="rowheader" scope="row">{row.label}<small>{row.comparable}/{profiles.length} aligned · {percent(row.coverage)} coverage</small></th>
          {row.cells.map(cell=>{
            const value=cell.reading
            if (!value) return <td role="cell" key={cell.id}><span className="compare-name" aria-hidden="true">{labelById.get(cell.id)}</span>Unavailable</td>
            return <td role="cell" key={cell.id}><span className="compare-name" aria-hidden="true">{labelById.get(cell.id)}</span><strong>{value.distribution ? 'Follower composition' : number.format(roundedValue(value))+(value.signature.unit==='%'?'%':' '+value.signature.unit.replaceAll('-',' '))}</strong>
              <small>{value.context}{value.count!==undefined?' · '+value.count+' posts':''}</small>
              {cell.status!=='Qualified'&&<small>{cell.status}</small>}
              {value.distribution&&<dl>{[...value.distribution.shares].sort(([a],[b])=>a.localeCompare(b)).map(([key,share])=><div key={key}><dt>{value.distribution?.labels.get(key)}</dt><dd>{percent(share)}{cell.segmentPoints.has(key)&&<small>{signed(cell.segmentPoints.get(key)!)} pp vs {referenceName}</small>}</dd></div>)}
                {!value.distribution.complete&&<div><dt>Unreported</dt><dd>{percent(value.distribution.unreported)}</dd></div>}</dl>}
              {cell.delta&&<small>{signed(cell.delta.percentagePoints??cell.delta.absolute)}{cell.delta.percentagePoints!==null?' pp':''} vs {referenceName}{cell.delta.relative!==null?' ('+signed(cell.delta.relative)+'%)':''}</small>}
              {cell.tvd!==null&&<small>{percent(1-cell.tvd)} composition similarity vs {referenceName}</small>}
              {row.highlighted.includes(cell.id)&&<small className="b04-highlight">{row.highlighted.length>1?'Tied · ':''}{row.direction==='lower'?'Lowest comparable price':'Highest comparable value'}</small>}
            </td>
          })}
        </tr>)}
        {!group.length&&<tr role="row"><th role="rowheader" scope="row">{section==='Commercial'?'Quoted price':section}</th>{profiles.map(({row})=><td role="cell" key={row.id}><span className="compare-name" aria-hidden="true">{row.name}</span>Unavailable</td>)}</tr>}
      </Table>
    })}
    {matches&&<Table title="Campaign compatibility · current brief" profiles={profiles}>
      <tr role="row"><th role="rowheader" scope="row">Campaign fit</th>{profiles.map(({row})=>{
        const match=matches.get(row.id)
        return <td role="cell" key={row.id}><span className="compare-name" aria-hidden="true">{row.name}</span>{!match?'Unavailable':<><strong>{matchStatus[match.group]}</strong>
          {match.group!=='excluded'&&<small>{percent(match.score.coverage)} evidence coverage{match.group==='recommended'?' · '+percent(match.score.observed!)+' observed fit':''}</small>}
          {match.score.observed!==null&&<small>Possible fit {percent(match.score.lower)}–{percent(match.score.upper)}</small>}
          {match.checks.map(check=><small key={check.key}>{check.status} · {check.detail}</small>)}
          <small>Policy {match.policy} · {match.asOf}</small></>}</td>
      })}</tr>
    </Table>}
  </>
}

type Props = {
  authenticated?:boolean
  directory: ReadonlyMap<string,ComparisonProfile>; selected: string[]; saved: string[]; day: string
  toggle: (id:string, replace?:string)=>void; save:(id:string)=>void; open:(id:string)=>void
  matches?:ReadonlyMap<string,Match>; matching:()=>void
}
export function CreatorComparison({authenticated,directory,selected,saved,day,toggle,save,open,matches,matching}:Props) {
  const [replacement,setReplacement] = useState('')
  const [picker,setPicker] = useState('')
  const [reference,setReference] = useState('')
  const [start,setStart] = useState('')
  const [end,setEnd] = useState('')
  const [showExample,setShowExample] = useState(false)
  const activeReference = selected.includes(reference) ? reference : selected[0] ?? ''
  const model = useMemo(()=>buildComparison(directory,selected,day,activeReference),[directory,selected,day,activeReference])
  const choices = useMemo(()=>[...directory.values()].sort((a,b)=>a.row.name.localeCompare(b.row.name)||a.row.id.localeCompare(b.row.id)),[directory])
  const pendingReplacement = selected.includes(replacement) ? replacement : ''
  const atLimit = selected.length >= comparisonLimit
  const example = useMemo(()=>{
    if (!showExample) return null
    const rows = comparisonExample()
    return buildComparison(rows,[...rows.keys()],exampleDate,'example-1')
  },[showExample])
  return <section className="panel b02-search b04-comparison">
    <div className="b02-controls">
      <strong aria-live="polite">{selected.length} of {comparisonLimit} selected</strong>
      <form className="b02-controls" onSubmit={e=>{e.preventDefault();toggle(picker,pendingReplacement||undefined);setPicker('');setReplacement('')}}>
        <label>{pendingReplacement?'Replacement creator':'Add creator'} <select value={directory.has(picker)&&!selected.includes(picker)?picker:''} onChange={e=>setPicker(e.target.value)} disabled={atLimit&&!pendingReplacement}>
          <option value="">Choose creator</option>{choices.filter(p=>!selected.includes(p.row.id)).map(({row})=><option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <button className="small-button primary" disabled={!directory.has(picker)||selected.includes(picker)||(atLimit&&!pendingReplacement)}>{pendingReplacement?'Replace selection':'Add to comparison'}</button>
        {pendingReplacement&&<button type="button" className="small-button" onClick={()=>setReplacement('')}>Cancel replacement</button>}
      </form>
    </div>
    {atLimit&&!pendingReplacement&&<p className="field-hint">Remove or replace a creator to change this group.</p>}
    <ul className="b04-selection">{model.profiles.map(({row})=><li key={row.id}><div><strong>{row.name}</strong><small>{row.handle} · {row.source==='sample'?'Fictional profile':row.source==='professional'?'Professional profile':'Published portfolio'}</small></div>
      <div className="b02-controls"><button className="small-button" aria-label={'View profile for '+row.name} onClick={()=>open(row.id)}>View profile</button>
        <button className="small-button" aria-pressed={saved.includes(row.id)} aria-label={'Shortlist '+row.name} disabled={saved.includes(row.id)} onClick={()=>save(row.id)}>{saved.includes(row.id)?'Saved':'Save'}</button>
        <button className="small-button" aria-label={'Replace '+row.name} aria-pressed={pendingReplacement===row.id} onClick={()=>{setReplacement(row.id);setPicker('')}}>Replace</button>
        <button className="small-button" aria-label={'Remove '+row.name} onClick={()=>toggle(row.id)}>Remove</button></div></li>)}</ul>
    {selected.length<2?<p>Select at least two creators to compare them.</p>:<>
      <div className="b02-controls">
        <label>Reference creator <select value={activeReference} onChange={e=>setReference(e.target.value)}>{model.profiles.map(({row})=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label>Booking start <input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>Booking end <input type="date" min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)}/></label>
      </div>
      <p className="field-hint">Differences use the selected reference and aligned measurements. Audience composition describes distributions. Shared individuals cannot be determined. Each section compares the same selected creators.</p>
      <ComparisonTables model={model} reference={activeReference} start={start} end={end} matches={matches}/>
      {!matches&&<p className="field-hint">For campaign compatibility, <button className="small-button" onClick={matching}>open Recommended Creators</button> and run a brief.</p>}
    </>}
    {!authenticated&&<details onToggle={e=>setShowExample(e.currentTarget.open)}>
      <summary>Worked comparison with fictional measurements</summary>
      {example&&<><p>Fictional reference: Lotus Media. The example uses synthetic analytics and prices.</p><ComparisonTables model={example} reference="example-1"/></>}
    </details>}
  </section>
}

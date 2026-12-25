'use client'

import {memo, useId, useMemo, useState, type KeyboardEvent} from 'react'
import {ArrowDown, ArrowUp, ArrowUpRight, ChartColumn, Clapperboard, Globe2, ImageIcon, Images, Users} from 'lucide-react'
import type {Connected, Prepared} from '@/lib/instagram/prepare'
import {distribution, formats, rankedMedia} from '@/lib/instagram/overview'
import {displayDate} from '@/lib/foundation/display-date'
import type {Share} from '@/lib/audience/distribution'
import {AudienceColumns} from './audience-columns'
import {Explainer} from './insight-kit'
import {DemographicDonut} from './charts'
import {postMetrics} from './live-overview'
import world from './overview-world.json'

type Go = (page:string) => void
const dimensions = {country:'Countries', city:'Cities', age:'Age groups', gender:'Gender'}
type Dimension = keyof typeof dimensions
const keys = Object.keys(dimensions) as Dimension[]
const headings = {country:'Top countries', city:'Top cities', age:'Age distribution', gender:'Gender distribution'}
const count = new Intl.NumberFormat('en-IN')
const percent = new Intl.NumberFormat('en-IN',{style:'percent', minimumFractionDigits:2, maximumFractionDigits:2})
const average = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2})
const countryCode = (id:string) => /^country:([A-Z]{2})$/.exec(id)?.[1]

// Natural Earth 1:50m land sampled on a six-unit grid. Each path encodes horizontal
// runs of dots. The anchor is a point on the country's largest mapped land mass.
const atlas = world as Record<string,(number|string)[]>
const land = Object.values(atlas).map(row=>row[2]).join('')

export function CountryFlag({id}:{id:string}) {
  const code = countryCode(id)
  return code ? <i className="co-flag" aria-hidden>{Array.from(code,c=>String.fromCodePoint(127397+c.charCodeAt(0))).join('')}</i>
    : <Globe2 size={18} aria-hidden/>
}

const Geography = memo(function Geography({rows}:{rows:Share[]}) {
  const [hover, highlight] = useState<string>()
  const [selection, select] = useState<string>()
  const mapped = useMemo(()=>rows.flatMap(row=>{
    const code = countryCode(row.id)
    if(!code || !atlas[code] || !row.value)return []
    const [x,y,path] = atlas[code]
    return [{row,x:Number(x),y:Number(y),path:String(path)}]
  }),[rows])
  const focused = hover ?? selection
  const active = mapped.find(m=>m.row.id===focused) ?? (!focused ? mapped[0] : undefined)
  const selected = rows.find(r=>r.id===focused)
  return <div className="co-geo" onMouseLeave={()=>highlight(undefined)}
    onKeyDown={e=>{if(e.key==='Escape'){select(undefined);highlight(undefined)}}}>
    {mapped.length>0&&<div className="co-map" aria-hidden="true">
      <svg viewBox="0 0 720 294" fill="none" strokeLinecap="round">
        <g strokeDasharray=".1 5.9" strokeDashoffset="5" strokeWidth="3.35">
          <path d={land} stroke="var(--co-land)"/>
          {mapped.map(({row,path})=><path key={row.id} d={path} stroke="var(--co-dot)"
            strokeOpacity={active?.row===row?1:.38+.62*Math.sqrt(row.reportedShare)}
            onPointerEnter={()=>highlight(row.id)} onPointerLeave={()=>highlight(undefined)} onClick={()=>select(row.id)}/>)}
        </g>
        {mapped.map(({row,x,y})=><g key={row.id} transform={'translate('+x+' '+y+')'}
          onPointerEnter={()=>highlight(row.id)} onPointerLeave={()=>highlight(undefined)}
          onClick={()=>select(selection===row.id?undefined:row.id)}>
          {active?.row===row?<><circle r="14" fill="var(--co-dot)" opacity=".2"/>
            <circle r="8" stroke="var(--co-dot)" strokeWidth="2" fill="var(--card)"/>
            <circle r="4" fill="var(--co-dot)"/></>:<circle r="2.6" fill="var(--cp-line)"/>}
          <circle r="10" fill="transparent"/>
        </g>)}
      </svg>
      {selected&&active&&<div className="co-map-tip" style={{left:Math.min(78,Math.max(22,active.x/7.2))+'%',top:active.y/2.94+'%'}}>
        {selected.label} · {count.format(selected.value)} · {percent.format(selected.reportedShare)}
      </div>}
    </div>}
    <ol className="co-list" aria-label="Reported countries">
      {rows.map(row=><li key={row.id}>
        <button type="button" className="co-place" aria-pressed={selection===row.id}
          onPointerEnter={()=>highlight(row.id)} onPointerLeave={()=>highlight(undefined)}
          onFocus={()=>highlight(row.id)} onBlur={()=>highlight(undefined)}
          onClick={()=>select(selection===row.id?undefined:row.id)}>
          <CountryFlag id={row.id}/><span>{row.label}</span>
          <span className="co-count">{count.format(row.value)}</span>
          <strong>{percent.format(row.reportedShare)}</strong>
        </button>
      </li>)}
    </ol>
  </div>
})

function AudiencePanel({live,go}:{live:Prepared;go:Go}) {
  const [population,choose] = useState('followers')
  const [selection,select] = useState<Dimension>()
  const distributions=useMemo(()=>keys.map(dimension=>({dimension,summary:distribution(live,population,dimension)})),[live,population])
  const groups=useMemo(()=>distributions.flatMap(({dimension,summary})=>summary?.shares.length?[{
    dimension,period:(summary.timeframe==='this_month'?'This month':'Last 30 days')+(summary.basis==='partial'?' · Reported groups':''),
    rows:(dimension==='age'?[...summary.shares].sort((a,b)=>a.label.localeCompare(b.label,'en',{numeric:true})):summary.shares).map(row=>({label:row.label,count:row.value,share:row.reportedShare}))
  }]:[]),[distributions])
  const dimension=selection??'country'
  const summary=distributions.find(row=>row.dimension===dimension)?.summary
  const rows=summary?.shares
  return <>
    <div className="co-head">
      <h2>{selection?headings[dimension]:"Audience"}</h2>
      <select aria-label="Audience population" value={population} onChange={e=>choose(e.target.value)}>
        <option value="followers">Followers</option><option value="reached">Reached</option><option value="engaged">Engaged</option>
      </select>
      <div className="co-segment" role="group" aria-label="Audience breakdown">
        <button type="button" className="co-option" aria-pressed={!selection} onClick={()=>select(undefined)}>All</button>
        {keys.map(d=><button type="button" className="co-option" key={d} data-dimension={d}
          aria-pressed={selection===d} onClick={()=>select(d)}>{dimensions[d]}</button>)}
      </div>
    </div>
    {!selection?<div style={{paddingBlock:'16px'}}>
      <AudienceColumns key={population} owner groups={groups}/>
      <div className="co-foot"><span>Share of reported groups</span>
       <Explainer title="About these shares"><p>Each share uses the total reported for its breakdown. Instagram can withhold small groups. Choose a category to explore it in detail.</p></Explainer>
       <button className="cp-link" onClick={()=>go('Audience Intelligence')}>Audience intelligence <ArrowUpRight size={16}/></button>
      </div>
    </div>:summary&&rows?.length?<>
      {dimension==='country'?<Geography key={population} rows={rows}/>:
        <div className="co-distribution" data-kind={dimension}>
          {dimension==='gender'&&<DemographicDonut data={rows} centerValue={count.format(summary.reportedTotal)} centerLabel="Reported"/>}
          <AudienceBars key={population+dimension} dimension={dimension} rows={rows}/>
        </div>}
      <div className="co-foot">
        <span className="co-period">{summary.timeframe==='this_month'?'This month':'Last 30 days'}</span>
        <span>Share of reported {dimension==='gender'?'categories':dimensions[dimension].toLowerCase()}</span>
        <Explainer title="About these shares">
          <p>Each percentage uses all {count.format(summary.reportedTotal)} accounts in the returned categories for this breakdown. Rounding can affect the displayed total.</p>
          {summary.basis==='partial'&&<p>Instagram can withhold small groups or return only top categories. These shares may cover only part of your audience.</p>}
          {dimension==='country'&&<p>Brighter dots show higher shares. Unmapped groups remain in the list and the denominator.</p>}
        </Explainer>
        <button className="cp-link" onClick={()=>go('Audience Intelligence')}>Audience intelligence <ArrowUpRight size={16}/></button>
      </div>
    </>:<div className="co-empty" role="status">Instagram hasn’t supplied this breakdown. Small groups may be withheld. Try another audience or dimension.
      <button className="cp-link" onClick={()=>go('Audience Intelligence')}>Audience intelligence <ArrowUpRight size={16}/></button>
    </div>}
  </>
}

function AudienceBars({dimension,rows}:{dimension:Dimension;rows:Share[]}){
  const [all,setAll]=useState(false)
  const limit=dimension==='age'?8:5
  return <div>
    <ol className="co-list" aria-label={headings[dimension]}>
      {rows.slice(0,all?rows.length:limit).map(row=><li key={row.id} className="co-bar">
        <span>{row.label}</span>
        <div aria-hidden><i style={{width:row.reportedShare*100+'%'}}/></div>
        <span className="co-count">{count.format(row.value)}</span><strong>{percent.format(row.reportedShare)}</strong>
      </li>)}
    </ol>
    {rows.length>limit&&<button className="cp-link co-more" aria-expanded={all} onClick={()=>setAll(!all)}>
      {all?'Show fewer':'Show all '+rows.length+' '+dimensions[dimension].toLowerCase()}
    </button>}
  </div>
}

const columns = {published:'Published', ...postMetrics}
const ContentRankings = memo(function ContentRankings({data,go}:{data:Connected;go:Go}) {
  const [metric,rank] = useState('views')
  const [format,filter] = useState('all')
  const [sort,order] = useState('views')
  const [ascending,flip] = useState(false)
  const total = data.balances.find(b=>b.key==='media_count')?.value
  const {groups,positions,ranked} = useMemo(()=>{
    const ranked=rankedMedia(data.media,format,metric)
    const measured=ranked.filter(post=>post.metrics?.[metric]!=null)
    const groups = new Map<string,number[]>()
    const positions = new Map<string,number>()
    measured.forEach((post,index)=>{
      positions.set(post.id,index+1)
      if(!groups.has(post.format))groups.set(post.format,[])
      groups.get(post.format)!.push(post.metrics![metric]!)
    })
    return {groups,positions,ranked}
  },[data.media,format,metric])
  const rows = useMemo(()=>sort===metric&&!ascending?ranked:rankedMedia(data.media,format,sort,ascending),
    [ranked,data.media,format,metric,sort,ascending])
  return <>
    <div className="co-head">
      <h2>Top content</h2>
      <select aria-label="Rank posts by" value={metric} onChange={e=>{rank(e.target.value);order(e.target.value);flip(false)}}>
        {Object.entries(postMetrics).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
      <select aria-label="Post format" value={format} onChange={e=>filter(e.target.value)}>
        <option value="all">All formats</option>
        {Array.from(new Set(data.media.map(m=>m.format))).map(key=><option key={key} value={key}>{formats[key]}</option>)}
      </select>
    </div>
    {groups.size>0?<div className="co-averages">
      <span>Average {postMetrics[metric].toLowerCase()} per measured post</span>
      {Array.from(groups,([key,values])=><span key={key}>{formats[key]} ({values.length}) <strong>{average.format(values.reduce((a,b)=>a+b,0)/values.length)}</strong></span>)}
    </div>:<p className="co-empty" role="status">{rows.length?'No measured posts for this metric. Try another selection.':'No posts in the imported window.'}</p>}
    {!!rows.length&&<div className="co-mobile-sort">
      <label>Sort by <select aria-label="Sort posts by" value={sort} onChange={e=>order(e.target.value)}>
        {Object.entries(columns).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <button className="co-direction" aria-label={ascending?'Sort descending':'Sort ascending'} onClick={()=>flip(!ascending)}>
        {ascending?<ArrowUp size={18}/>:<ArrowDown size={18}/>}
      </button>
    </div>}
    {!!rows.length&&<div className="co-table" role="region" tabIndex={0} aria-label="Post rankings">
      <table aria-label={'Posts ranked by lifetime '+postMetrics[metric].toLowerCase()}>
        <thead><tr><th scope="col">Rank</th>{Object.entries(columns).map(([key,label])=>
          <th key={key} scope="col" aria-sort={sort===key?ascending?'ascending':'descending':'none'}>
            <button className="co-sort" onClick={()=>{flip(sort===key&&!ascending);order(key)}}>
              {label}{sort===key&&(ascending?<ArrowUp size={14}/>:<ArrowDown size={14}/>)}
            </button>
          </th>)}</tr></thead>
        <tbody>{rows.map(post=>{
          const Icon=post.format==='carousel'?Images:post.format==='reel'||post.format==='video'?Clapperboard:ImageIcon
          const label=<><Icon aria-hidden size={17}/>{formats[post.format]}</>
          return <tr key={post.id}>
            <td>{positions.has(post.id)?'#'+positions.get(post.id):'—'}</td>
            <th scope="row">{post.permalink&&/^https:\/\/www\.instagram\.com\/(p|reel|tv)\/[\w-]+\/$/.test(post.permalink)?
              <a href={post.permalink} rel="noopener noreferrer" target="_blank">{label}<ArrowUpRight size={14}/></a>:<span>{label}</span>}
              <small>{displayDate(post.published,'Asia/Kolkata')}</small></th>
            {Object.entries(postMetrics).map(([key,name])=><td key={key} data-ranked={metric===key}>
              <span className="co-mobile-name">{name}</span>{post.metrics?.[key]==null?'—':count.format(post.metrics[key]!)}
            </td>)}
          </tr>
        })}</tbody>
      </table>
    </div>}
    <div className="co-foot"><span>Lifetime metrics · Up to 60 days of posts</span>
      <Explainer title="Ranking coverage"><p>Ranks use your own imported posts. Older posts and collaborations owned by others are excluded. Posts may be different ages. A dash means the measurement is missing.</p>
        <p>{data.media.length} imported posts{total!=null?' · '+total+' on your Instagram profile':''}.</p>
      </Explainer>
      <button className="cp-link" onClick={()=>go('Content Analytics')}>Content analytics <ArrowUpRight size={16}/></button>
    </div>
  </>
})

export function OverviewAudience({live,data,go}:{live:Prepared;data:Connected;go:Go}) {
  const id=useId()
  const [tab,setTab]=useState<'audience'|'ranking'>('audience')
  const [visited,visit]=useState(false)
  function activate(next:typeof tab){
    if(next==='ranking')visit(true)
    setTab(next)
  }
  function move(e:KeyboardEvent<HTMLDivElement>){
    if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
    e.preventDefault()
    const next=e.key==='Home'?'audience':e.key==='End'||tab==='audience'?'ranking':'audience'
    activate(next)
    document.getElementById(id+next)?.focus()
  }
  return <section className="cp-box co-panel">
    <div role="tablist" aria-label="Creator analytics" onKeyDown={move} className="co-tabs">
      {(['audience','ranking'] as const).map(key=><button key={key} type="button" role="tab" id={id+key}
        aria-selected={tab===key} tabIndex={tab===key?0:-1} aria-controls={id+'panel-'+key} onClick={()=>activate(key)}>
        {key==='audience'?<><Users size={22}/>Audience breakdowns</>:<><ChartColumn size={22}/>Content rankings</>}
      </button>)}
    </div>
    <div role="tabpanel" id={id+'panel-audience'} aria-labelledby={id+'audience'} hidden={tab!=='audience'}>
      <AudiencePanel live={live} go={go}/>
    </div>
    <div role="tabpanel" id={id+'panel-ranking'} aria-labelledby={id+'ranking'} hidden={tab!=='ranking'}>
      {visited&&<ContentRankings data={data} go={go}/>}
    </div>
  </section>
}

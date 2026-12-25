'use client'
import {AudienceColumns,type AudienceGroup} from './audience-columns'
import {Avatar,Cover} from './profile-media'
import {profileWeeks} from '@/lib/instagram/profile-weeks'
import {displayDate} from '@/lib/foundation/display-date'

import {useId,useState} from 'react'
import {ChartNoAxesCombined,UsersRound} from 'lucide-react'
import type {Insights} from '@/lib/foundation/internal-insights'
import {FullCreatorProfile,ProfileContent,audienceHighlights} from './creator-profile'

const counts=new Intl.NumberFormat('en-IN')
const percents=new Intl.NumberFormat('en-IN',{style:'percent',maximumFractionDigits:2})
const date=(s:string)=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(s))
const titles={reach:'Accounts reached',views:'Account views',likes:'Likes',comments:'Comments',shares:'Shares',saves:'Saves',interactions:'Total engagement',engagementPerReach:'Engagement rate'}
type WindowData=Insights['performance'][number]
type Measure=WindowData['metrics'][number]

const metricValue=(m:Measure,n:number)=>m.key==='engagementPerReach'?percents.format(n/100):counts.format(n)
function DailyChart({metric}:{metric:Measure}){
 const id=useId()
 const [hover,inspect]=useState<number>()
 const [focus,move]=useState(0)
 const points=metric.points
 const peak=Math.max(1,...points.map(p=>p.value??0))
 const step=10**Math.floor(Math.log10(peak))
 const max=Math.ceil(peak/step)*step
 const x=(i:number)=>100*i/(points.length-1)
 const y=(value:number)=>100-value/max*100
 // Each missing day ends a run. Do not interpolate across gaps.
 const runs:{x:number;y:number}[][]=[]
 points.forEach((p,i)=>{
  if(p.value==null)return
  if(!i||points[i-1].value==null)runs.push([])
  runs[runs.length-1].push({x:x(i),y:y(p.value)})
 })
 const current=hover===undefined?null:points[hover]
 return <div className="preview-daily" onPointerLeave={()=>inspect(undefined)}>
  <div className="preview-axis">{[max,max/2,0].map(v=><span key={v}>{metricValue(metric,v)}</span>)}</div>
  <div className="preview-plot">
   <svg preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden>
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
     <stop offset="0" stopColor="currentColor" stopOpacity=".25"/>
     <stop offset="1" stopColor="currentColor" stopOpacity=".02"/>
    </linearGradient></defs>
    {runs.map((run,index)=>{
     const line=run.map(p=>p.x+','+p.y).join(' ')
     return <g key={index}>
      <polygon points={run[0].x+',100 '+line+' '+run[run.length-1].x+',100'} fill={'url(#'+id+')'}/>
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
     </g>
    })}
   </svg>
   {points.map((p,i)=><button key={p.date} type="button" aria-label={date(p.date)+' · '+(p.value==null?'Unavailable':metricValue(metric,p.value))}
    className="preview-point" style={{left:x(i)+'%',width:(i===0||i===points.length-1?50:100)/(points.length-1)+'%',
     transform:i===0?'none':i===points.length-1?'translateX(-100%)':undefined}}
    onPointerEnter={()=>inspect(i)} onFocus={()=>{move(i);inspect(i)}} onClick={()=>inspect(i)} onBlur={()=>inspect(undefined)}
    tabIndex={i===focus?0:-1} onKeyDown={e=>{
     const next=e.key==='ArrowLeft'?i-1:e.key==='ArrowRight'?i+1:null
     if(next!=null){e.preventDefault();e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()}
    }}>
    {p.value!=null&&(hover===i||points[i-1]?.value==null&&points[i+1]?.value==null)&&<i style={{top:y(p.value)+'%',left:i===0?'0%':i===points.length-1?'100%':undefined}}/>}
   </button>)}
   <div className="preview-dates">{[0,Math.floor(points.length/2),points.length-1].map(i=><span key={i}>{date(points[i].date)}</span>)}</div>
   {current&&<output style={{left:Math.min(78,Math.max(22,x(hover!)))+'%'}}>{date(current.date)} · {current.value==null?'Unavailable':metricValue(metric,current.value)}</output>}
  </div>
 </div>
}
function Performance({range,metric}:{range:WindowData;metric:Measure}){
 const [compare,toggle]=useState(false)
 const series=metric.points.some(p=>p.value!=null)
 const daily=series&&(!compare||metric.prior==null)
 const max=Math.max(1,metric.prior??0,metric.value??0)
 return <section className="panel preview-panel">
  <div className="preview-panel-heading">
   <h3><ChartNoAxesCombined size={19}/>{titles[metric.key]}{daily?' by day':metric.prior!=null?' comparison':''}</h3>
   {series&&metric.prior!=null&&<button type="button" className="text-action" onClick={()=>toggle(!compare)}>{daily?'Compare periods':'Daily trend'}</button>}
  </div>
  <p>{range.current} IST{metric.prior!=null?' · vs '+range.prior:''}</p>
  {daily?<DailyChart key={metric.key+range.end+range.period} metric={metric}/>:
   <div className="preview-bars">{[[range.current,metric.value],[range.prior,metric.prior]].map(([label,value])=>
    typeof value==='number'&&<div key={label}><span>{label}</span><strong>{metricValue(metric,value)}</strong>
     <i><b style={{width:value*100/max+'%'}}/></i></div>)}</div>}

  {metric.key==='engagementPerReach'&&<small>Interactions per 100 accounts reached{metric.delta!=null?' · Change in percentage points':''}</small>}
  {daily&&metric.points.some(p=>p.value==null)&&<small>Gaps indicate missing daily measurements.</small>}
  {metric.prior==null&&<small>Previous period unavailable</small>}
 </section>
}

const categories=[
 ['','All'],['country','Countries'],['city','Cities'],['age','Age groups'],['gender','Gender']
] as const
const legacyDimensions={audienceAges:'age',audienceCities:'city',audienceCountries:'country'} as const
type ProfileRow=React.ComponentProps<typeof FullCreatorProfile>['row']

// Only the profile projection is eligible here. Never request the owner's
// private breakdowns or infer percentages from the two leader labels.
function profileGroups(data:Insights|undefined,row?:ProfileRow){
 const groups:AudienceGroup[]=(data?.audience??[]).map(group=>({
  dimension:group.dimension,rows:group.rows,
  period:(group.timeframe==='last_30_days'?'Last 30 days':'This month')+(group.reported?' · Reported groups':group.date?' · '+date(group.date):'')
 }))
 for(const m of row?.metrics??[]){
  if(!m.distribution?.length||!Object.hasOwn(legacyDimensions,m.id))continue
  const dimension=legacyDimensions[m.id as keyof typeof legacyDimensions]
  if(!groups.some(g=>g.dimension===dimension))groups.push({
   dimension,rows:[...m.distribution],period:m.context+' · '+m.observedOn
  })
 }
 return groups
}

function Audience({groups,reported}:{groups:AudienceGroup[];reported?:ProfileRow['reported']}){
 const [selected,select]=useState('')
 const labels=audienceHighlights(reported)
 const available=(key:string)=>!key||groups.some(g=>g.dimension===key)||
  (key==='age'&&!!labels.age)||(key==='country'&&!!labels.country)
 const active=available(selected)?selected:''
 const hasLabels=(labels.age&&!groups.some(g=>g.dimension==='age'))||
  (labels.country&&!groups.some(g=>g.dimension==='country'))
 return <section className={'cp-demographics'+(hasLabels?' reported-groups':'')} aria-label="Audience breakdowns">
  <div className="cp-aud-title"><UsersRound size={19} aria-hidden/>Audience breakdowns</div>
  <div className="cp-aud-head">
   <h3>Audience</h3>
   <span>Followers</span>
   <div role="group" aria-label="Audience breakdown">
    {categories.map(([key,label])=><button key={key} type="button" data-dimension={key}
     aria-pressed={active===key} disabled={!available(key)} onClick={()=>select(key)}>{label}</button>)}
   </div>
  </div>
  <AudienceColumns groups={groups} highlights={labels} focus={active}/>
  <footer>
   {hasLabels&&<span>Last 30 days · Instagram may omit groups.</span>}
   {!!groups.length&&<details><summary>About these shares</summary>
    <p>Percentages use the reported follower groups for each breakdown. Instagram may omit groups. Gold marks the largest share.</p>
   </details>}
  </footer>
 </section>
}

function WeeklyViews({metric}:{metric:Measure}){
 const [focus,inspect]=useState<number>()
 const weeks=profileWeeks(metric.points)
 const max=Math.max(1,...weeks.map(w=>w.value??0))
 if(!weeks.some(w=>w.value!=null))return null
 const point=focus===undefined?undefined:weeks[focus]
 const caption=(w:typeof weeks[number])=>date(w.start)+' – '+date(w.end)+' · '+(w.value===null?'Not reported':counts.format(w.value)+' views')
 return <section className="cp-weekly">
  <h4>Views by week</h4>
  <output>{point?caption(point):'Seven-day totals · IST'}</output>
  <div onPointerLeave={()=>inspect(undefined)}>{weeks.map((week,i)=>
   <button type="button" key={week.start} aria-label={caption(week)} onPointerEnter={()=>inspect(i)} onClick={()=>inspect(i)}
    onFocus={()=>inspect(i)} onBlur={()=>inspect(undefined)}>
    {week.value===null?<span>–</span>:<i style={{height:(week.value/max)*100+'%'}}/>}
   </button>)}</div>
  <small>{date(weeks[0].start)}<span>{date(weeks[weeks.length-1].end)}</span></small>
 </section>
}

export function DirectoryHighlights({data,privateOnly=false}:{data:Insights;privateOnly?:boolean}){
 const range=data.performance.find(r=>r.period===30&&r.metrics.some(m=>m.value!=null))
 const visible=range?.metrics.filter(m=>m.value!=null&&['reach','views','interactions','engagementPerReach'].includes(m.key))??[]
 const reel=data.content?.formats.find(f=>f.label==='Reels')
 const dates=[...new Set(visible.map(m=>m.measured).filter(Boolean))]
 const scopes=new Set(visible.map(m=>m.scope))
 const sharedReelNote=reel?.context&&visible.some(m=>m.scope+' · '+m.measured===reel.context)
 return <>
  {!!(visible.length||data.followers||reel)&&<dl className="creator-numbers">
   {data.followers&&<div><dt>Followers</dt><dd>{counts.format(data.followers.value)}</dd><small>{date(data.followers.date)}</small></div>}
   {visible.map(m=><div key={m.key}><dt>{titles[m.key]}</dt><dd>{metricValue(m,m.value!)}</dd>
    {dates.length>1&&<small>{m.measured&&displayDate(m.measured)}</small>}{scopes.size>1&&<small>{m.scope}</small>}</div>)}
   {reel&&<div><dt>Median Reel views</dt><dd>{counts.format(reel.value)}</dd><small>At seven days</small></div>}
  </dl>}
  {range&&visible.length>0&&<p className="measure-note">30 days · {range.current} IST{dates.length===1?' · Measured '+displayDate(dates[0]??''):''}
   {scopes.size===1&&visible[0].scope&&<><br/>{visible[0].scope}</>}</p>}
  {reel?.context&&!sharedReelNote&&<p className="measure-note">{reel.context}</p>}
  {privateOnly&&!!data.audience.length&&<p className="measure-note">Audience · Share of reported categories</p>}
  {!!data.audience.length&&<div className="creator-facts">{data.audience.map(g=><span key={g.dimension}>
   {g.rows[0].label} · {percents.format(g.rows[0].share)} · {g.timeframe==='last_30_days'?'30d':'This month'}{g.date?' · '+date(g.date):''}
  </span>)}</div>}
 </>
}
type DirectoryAnalyticsProps = {privateOnly?:boolean} & (
 {profile:React.ComponentProps<typeof FullCreatorProfile>;data?:never} |
 {profile?:never;data:Insights}
)
export function DirectoryAnalytics({profile,data:standalone,privateOnly=false}:DirectoryAnalyticsProps){
 const row=profile?.row
 // An absent projection is meaningful, including on withdrawal or expiry.
 // Keep the metrics bound to the same profile as its identity and labels.
 const data=profile?profile.row.insights:standalone
 const groups=profileGroups(data,row)
 const audiencePanel=groups.length||row?.reported?<Audience groups={groups} reported={row?.reported}/>:null
 const follower=data?.followers
 const primary=data?.performance.find(r=>r.period===30)??data?.performance[0]
 const rate=primary?.metrics.find(m=>m.key==='engagementPerReach')
 const media=row&&<div className="cp-hero"><Cover id={row.participant_id}/><Avatar id={row.participant_id} name={row.name} src={row.photo}/></div>
 const highlights=(follower||rate?.value!=null)?<dl className="cp-highlights">
  {follower&&<div><dd>{counts.format(follower.value)}</dd><dt>Followers · {date(follower.date)}</dt></div>}
  {rate?.value!=null&&<div><dd>{metricValue(rate,rate.value)}</dd><dt>Engagement rate · {primary?.period}d</dt></div>}
 </dl>:null
 return <div className="owner-preview directory-measurements cp-showcase">
  {profile?<FullCreatorProfile key={profile.row.participant_id} {...profile} audiencePanel={audiencePanel} media={media} highlights={highlights}>
   {data?<Measurements preview={data} full selected internal={!privateOnly} render={summary=>summary}/>:null}
  </FullCreatorProfile>:data&&<><Measurements preview={data} full selected internal={!privateOnly} render={summary=>summary}/>{audiencePanel}</>}
 </div>
}

function Measurements({preview,selected,full,internal=false,render}:{
 preview:Insights|null;selected:boolean;full:boolean;internal?:boolean;render:(summary:React.ReactNode)=>React.ReactNode
}){
 const [period,choose]=useState(30)
 const [key,select]=useState('reach')
 const range=preview?.performance.find(w=>w.period===period)??preview?.performance[0]
 const views=range?.metrics.find(m=>m.key==='views')
 const metric=range?.metrics.find(m=>m.key===key)??range?.metrics[0]
 const audience=preview?.audience??[]
 const reel=preview?.content?.formats.find(f=>/^reels?$/i.test(f.label))
 const extra=!!(preview?.followers||preview?.growth||preview?.content)
 const summary=<>
  {full&&(preview?.growth||reel)&&<dl className="creator-numbers extra-measures">
   {preview?.growth&&<div><dt>Net follower change · 30d</dt><dd>{counts.format(preview.growth.net)}</dd>
    <small>Through {date(preview.growth.end)}{preview.growth.percent!=null?' · '+percents.format(preview.growth.percent/100):''}</small></div>}
   {reel&&<div><dt>Median Reel views</dt><dd>{counts.format(reel.value)}</dd><small>At seven days · {reel.count} posts{internal&&reel.context?' · '+reel.context:''}</small></div>}
  </dl>}
  {range&&preview&&<>
  <div className="preview-panel-heading">
   <h3>{full?'Performance':'Selected performance'} <small>{range.current} IST</small></h3>
   {preview.performance.length>1&&<select className="form-control" aria-label="Performance period" value={range.period} onChange={e=>choose(+e.target.value)}>
    {preview.performance.map(w=><option value={w.period} key={w.period}>{w.period} days</option>)}
   </select>}
  </div>
  <div className="cp-summary">
   {views&&<WeeklyViews key={range.end+range.period} metric={views}/>}
  <div className="preview-metrics" role="group" aria-label="Choose performance chart">
   {range.metrics.map(m=><button type="button" key={m.key} aria-pressed={m===metric} onClick={()=>select(m.key)}>
    <span>{titles[m.key]}</span>
    <strong>{m.value==null?'Daily only':metricValue(m,m.value)}</strong>
    {m.delta!=null&&<small data-up={m.delta>=0}>{m.delta>0?'+':''}{m.key==='engagementPerReach'?counts.format(m.delta)+' pp':percents.format(m.delta/100)}</small>}
   </button>)}
  </div>
  </div>
  {internal&&<div className="measure-note">{[...new Set(range.metrics.map(m=>m.scope+' · Measured '+displayDate(m.measured??'')))].map(note=><p key={note}>
   {range.metrics.some(m=>m.scope+' · Measured '+m.measured!==note)&&range.metrics.filter(m=>m.scope+' · Measured '+m.measured===note).map(m=>titles[m.key]).join(', ')+' · '}
   {note}
  </p>)}</div>}
  </>}
 </>
 return <>
  {render(summary)}
  {range?<div className="preview-charts">
   {range&&metric&&<Performance key={metric.key+range.end+range.period} range={range} metric={metric}/>}
  </div>:selected&&!extra&&!audience.length&&<p className="creator-private">No eligible measurements for the saved selection.</p>}
  {full&&preview?.content&&(!internal?<ProfileContent {...preview.content} period="Posts published in the last 30 days"/>:
   Array.from(new Set(preview.content.formats.map(f=>f.scope)),scope=>{
    const formats=preview.content!.formats.filter(f=>f.scope===scope)
    return formats.length===1&&formats[0]===reel?null:
     <ProfileContent key={scope} formats={formats} posts={[]} period="Posts published in the last 30 days"/>
   }))}
 </>
}

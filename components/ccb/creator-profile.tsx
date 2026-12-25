'use client'
import {useState,type ReactNode} from 'react'
import {ArrowRight,BadgeCheck,Globe2,UsersRound,Languages,MapPin,UserCheck} from 'lucide-react'
import type {CreatorProfile} from '@/lib/foundation/creator-directory'
import type {SafeMetric} from '@/lib/portfolio-disclosure'
import type {PortfolioProjection} from '@/lib/portfolio-projection'
import {SafePortfolio} from './safe-portfolio'

const number=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2})
const percent=new Intl.NumberFormat('en-IN',{style:'percent',maximumFractionDigits:1})
type IdentityRow=Pick<CreatorProfile,'name'|'category'|'location'|'description'|'photo'|'verified'|'state'|'username'|'languages'|'metrics'|'reported'>
function Identity({row}:{row:IdentityRow}){
 const [broken,setBroken]=useState('')
 const words=row.name.trim().split(/\s+/)
 const suffix=words.at(-1)??''
 const initials=/^\d{1,2}$/.test(suffix)?suffix:[words[0],words.length>1?suffix:''].map(w=>w[0]).join('').toUpperCase()
 const tone=Array.from(row.name).reduce((n,c)=>n+c.charCodeAt(0),0)%3
 return <div className="creator-identity">
  {row.photo&&row.photo!==broken?<img className="creator-portrait" alt="" src={row.photo} loading="lazy" referrerPolicy="no-referrer" onError={()=>setBroken(row.photo!)}/>:
   <span className="creator-portrait" data-tone={tone} aria-hidden>{initials}</span>}
  <div className="creator-heading"><h2>{row.name} {row.verified&&<BadgeCheck aria-label="Verified creator" size={20}/>}</h2>
   {row.username&&/^[\w.]{1,30}$/.test(row.username)&&<a className="text-action" href={'https://www.instagram.com/'+row.username+'/'} target="_blank" rel="noopener noreferrer">@{row.username}</a>}
   {row.category&&<p className="creator-category">{row.category}</p>}
   <div className="creator-facts">
    {row.state==='accepted'&&<span className="creator-connected"><UserCheck size={14}/>Connected</span>}
    {row.location&&<span><MapPin size={15}/>{row.location}</span>}
    {!!row.languages.length&&<span><Languages size={15}/>{row.languages.join(' · ')}</span>}
   </div>
  </div>
 </div>
}
function label(metric:SafeMetric){
 const title=metric.id==='formatViews'?(/^reels?$/i.test(metric.format??'')?'Median Reel views':'Median '+metric.format+' views'):
  metric.id==='engagementPerReach'?'Engagement rate':metric.id==='interactions'?'Total engagement':metric.label
 return title+(metric.window?' · '+metric.window.days+'d':'')
}
function Metrics({row,full=false}:{row:IdentityRow;full?:boolean}){
 const values=row.metrics.filter(m=>!m.distribution&&m.id!=='contentViews'&&(!full||m.id!=='formatViews'))
 const top=['followers','formatViews','engagementPerReach','reach']
 const display=full?values:top.flatMap(id=>values.filter(m=>m.id===id&&(id!=='reach'||m.window?.days===30)&&(id!=='formatViews'||/^reels?$/i.test(m.format??''))).slice(0,1))
 return display.length?<dl className="creator-numbers">{display.map(m=><div key={[m.id,m.format,m.referenceId].join(':')}>
  <dt>{label(m)}</dt><dd>{number.format(m.value)}{m.unit==='%'?'%':''}</dd>
  {full&&<small>{m.context} · {m.observedOn}</small>}
 </div>)}</dl>:null
}
type Result={label:string;value:number;count?:number;context?:string}
export function ProfileContent({formats,posts,period}:{formats:Result[];posts:Result[];period?:string}){
 const [showPosts,choose]=useState(false)
 const selected=posts.length>0&&(showPosts||!formats.length)
 const rows=selected?posts:formats
 if(!rows.length)return null
 const max=Math.max(1,...rows.map(r=>r.value))
 return <section className="panel profile-content">
  <div className="preview-panel-heading">
   <h3>{selected?'Top selected posts':'Median views by format'}</h3>
   {posts.length>0&&formats.length>0&&<select className="form-control" aria-label="Content breakdown" value={selected?'posts':'formats'} onChange={e=>choose(e.target.value==='posts')}>
    <option value="formats">Content formats</option><option value="posts">Top posts</option>
   </select>}
  </div>
  <p>Views at seven days{period?' · '+period:''}</p>
  <div className="preview-bars">{rows.map(({label,value,count,context},i)=><div key={i}>
   <span>{label}{count!=null?' · '+number.format(count)+' posts':''}</span><strong>{number.format(value)}</strong>
   <i><b style={{width:value/max*100+'%'}}/></i>
   {context&&<small>{context}</small>}
  </div>)}</div>
 </section>
}
function PublishedContent({metrics,publication}:{metrics:SafeMetric[];publication:PortfolioProjection|null}){
 const posts=metrics.flatMap(m=>{
  if(m.id!=='contentViews'||!m.referenceId)return []
  const post=publication?.content?.find(c=>c.id===m.referenceId)
  return post?[{label:post.title,value:m.value,context:m.context,scope:m.window?.scope}]:[]
 }).sort((a,b)=>b.value-a.value)
 const formats=metrics.flatMap(m=>m.id==='formatViews'&&m.format?
  [{label:m.format,value:m.value,count:m.evidenceCount,context:m.context,basis:JSON.stringify(m.window)}]:[])
 // Compare like reporting windows and scopes only.
 return <>
  {Array.from(new Set(formats.map(f=>f.basis)),basis=><ProfileContent key={basis} posts={[]} formats={formats.filter(f=>f.basis===basis)}/>)}
  {Array.from(new Set(posts.map(p=>p.scope)),scope=><ProfileContent key={scope} formats={[]} posts={posts.filter(p=>p.scope===scope).slice(0,5)}/>)}
 </>
}
function Audience({metrics}:{metrics:SafeMetric[]}){
 const [selected,choose]=useState('')
 const metric=metrics.find(m=>m.id===selected)??metrics[0]
 if(!metric)return null
 return <section className="panel creator-audience">
  <div className="panel-head"><h2 className="panel-title">Audience</h2>
   <select aria-label="Audience breakdown" className="form-control" value={metric.id} onChange={e=>choose(e.target.value)}>
    {metrics.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
   </select></div>
  <p>{metric.context} · {metric.observedOn}</p>
  <div className="creator-distribution">{metric.distribution?.map(d=><div key={d.label}>
   <span>{d.label}</span><strong>{percent.format(d.share)}</strong>
   <meter aria-label={d.label} value={d.share} min={0} max={1}/>
  </div>)}</div>
 </section>
}
export function audienceHighlights(value:CreatorProfile['reported']){
 if(!value)return {}
 const age=value.age?.replace('-','–')
 const country=value.country&&new Intl.DisplayNames('en',{type:'region',fallback:'none'}).of(value.country)
 return {age,country}
}
export function ReportedGroups({value}:{value:CreatorProfile['reported']}){
 const {age,country}=audienceHighlights(value)
 if(!age&&!country)return null
 return <section className="reported-groups" aria-label="Largest reported groups">
  <h3>Largest reported groups · last 30 days</h3>
  <dl>
   {age&&<div><dt><UsersRound size={15} aria-hidden/>Age group</dt><dd>{age}</dd></div>}
   {country&&<div><dt><Globe2 size={15} aria-hidden/>Country</dt><dd>{country}</dd></div>}
  </dl>
  <p className="measure-note">Instagram may omit groups.</p>
 </section>
}
export function CreatorCard({row,open,href,tools,children}:{row:IdentityRow;open?:()=>void;href?:string;tools?:ReactNode;children?:ReactNode}){
 const highlights=row.metrics.flatMap(m=>m.distribution?.[0]??[])
 const action=<>View Full Profile <ArrowRight size={17}/></>
 return <article className="creator-card creator-tile">
  <div className="creator-header"><Identity row={row}/>{tools}</div>
  {row.description&&<p className="creator-excerpt">{row.description}</p>}
  <Metrics row={row}/>
  {children}
  <ReportedGroups value={row.reported}/>
  {!!highlights.length&&<div className="creator-facts">{highlights.map((d,i)=><span key={i}><Globe2 size={15}/>{d.label} · {percent.format(d.share)}</span>)}</div>}
  {href?<a className="small-button primary" href={href} aria-label={'View Full Profile for '+row.name}>{action}</a>:
   open?<button type="button" className="small-button primary" onClick={open} aria-label={'View Full Profile for '+row.name}>{action}</button>:null}
 </article>
}
export function FullCreatorProfile({row,actions,publication,children,ownerPreview,omitEmptyAnalytics,media,highlights,audiencePanel}:{audiencePanel?:ReactNode;media?:ReactNode;highlights?:ReactNode;omitEmptyAnalytics?:boolean;row:CreatorProfile;actions?:ReactNode;publication:PortfolioProjection|null;ownerPreview?:boolean;children?:ReactNode}){
 const reviews=row.reviews?.filter(r=>r.published===true&&r.rating>=1&&r.rating<=5&&r.feedback.trim())
 return <section className="creator-profile" aria-label="Full creator profile">
  <article className="creator-card creator-detail">
   {media}
   <div className="creator-header"><div className="cp-person">
    <Identity row={publication?.languages.length?{...row,languages:publication.languages}:row}/>
    {row.description&&<p className="creator-bio">{row.description}</p>}
   </div>{highlights}{actions}</div>
   <Metrics row={row} full/>
   {children!=null?<section className="creator-detail-analytics" aria-labelledby="directory-analytics-title">
    <h3 id="directory-analytics-title">Instagram analytics</h3>{children}
   </section>:!row.reported&&!ownerPreview&&!omitEmptyAnalytics&&<section className="creator-detail-analytics" aria-labelledby="directory-analytics-title">
    <h3 id="directory-analytics-title">Instagram analytics</h3>
    <p>No eligible shared measurements for this profile.</p>
   </section>}
   {audiencePanel??<ReportedGroups value={row.reported}/>}
  </article>
  {!audiencePanel&&<Audience metrics={row.metrics.filter(m=>m.distribution)}/>}
  {!!reviews?.length&&<section className="cp-reviews">
   <h3>Reviews from your Brand</h3>
   {reviews.map((review,i)=><blockquote key={i}>
    <span aria-label={review.rating+' out of 5 stars'}>{'★'.repeat(review.rating)}</span>
    <p>{review.feedback}</p>
    <small>Verified collaboration · Completed {new Date(review.completed).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium'})}</small>
   </blockquote>)}
  </section>}
  <PublishedContent metrics={row.metrics} publication={publication}/>
  {publication&&<section className="panel creator-publication">
   <div className="panel-head"><h2 className="panel-title">Portfolio</h2>
    {actions&&<div className="title-actions"><a className="text-action" href={'/portfolio/'+row.participant_id}>Open portfolio</a>
     <a className="text-action" href={'/media-kit/'+row.participant_id}>Open media kit</a></div>}
   </div>
   <SafePortfolio value={publication}/>
  </section>}
 </section>
}

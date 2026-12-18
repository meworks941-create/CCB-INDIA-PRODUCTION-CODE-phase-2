'use client'
import {useEffect,useState} from 'react'
import {ownPortfolio,viewPortfolio,updatePortfolioDraft} from '@/app/social/portfolio-actions'
import {SafePortfolio} from './safe-portfolio'
import {Button} from '@/components/ui/button'
import {portfolioTemplates} from '@/lib/portfolio-data'
import {metricIds,metricRegistry} from '@/lib/portfolio-disclosure'
import {initialPortfolioSettings,sectionLabels,portfolioSections,isMediaKit,type PortfolioProjection} from '@/lib/portfolio-projection'
import {manualReferences} from '@/lib/portfolio-references'
import type {PortfolioRecord} from '@/lib/foundation/portfolio-model'

export function PublishedPortfolioPreview({workspace,owner,version=0,kit=false}:{workspace:string;owner:string;version?:number;kit?:boolean}){
 const [value,setValue]=useState<PortfolioProjection|null>(null)
 useEffect(()=>{
  let visible=true
  setValue(null)
  void viewPortfolio(workspace,owner,{kit}).then(result=>{if(visible)setValue(result)}).catch(()=>{})
  return()=>{visible=false}
 },[workspace,owner,version,kit])
 return value?<><div className="title-actions"><a className="text-action" href={'/portfolio/'+owner}>Open portfolio</a><a className="text-action" href={'/media-kit/'+owner}>Open media kit</a></div><SafePortfolio value={value} kit={isMediaKit(value)?value:undefined}/></>:<p>Published portfolio unavailable.</p>
}

const sections=portfolioSections.filter(x=>x!=='collaborations')
export function AuthenticatedPortfolio({workspace,page}:{workspace:string;page:string}){
 const [draft,setDraft]=useState<PortfolioRecord|null>()
 const [view,setView]=useState<'draft'|'publication'|'connected'|'not-connected'|'kit'>(page==='View as Brand'?'not-connected':page==='Media Kit'?'kit':'draft')
 const [projection,setProjection]=useState<PortfolioProjection|null>(null)
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const [revision,refresh]=useState(0)
 const defaults=initialPortfolioSettings(workspace)
 useEffect(()=>{
  let active=true
  void ownPortfolio(workspace).then(row=>{if(active)setDraft(row)}).catch(()=>{if(active)setDraft(null)})
  return()=>{active=false}
 },[workspace,revision])
 useEffect(()=>{
  let active=true
  setProjection(null)
  if(view!=='draft')void viewPortfolio(workspace,workspace,
   {kit:view==='kit',preview:view==='connected'||view==='not-connected'?view:undefined}).then(value=>{if(active)setProjection(value)}).catch(()=>{})
  return()=>{active=false}
 },[workspace,view,revision])
 async function save(data:FormData){
  setBusy(true)
  try{
   const result=await updatePortfolioDraft(data)
   if(result.ok){setDraft(await ownPortfolio(workspace));refresh(v=>v+1)}
   setStatus(result.message)
  }catch{setStatus('The request could not be completed.')}
  finally{setBusy(false)}
 }
 if(draft===undefined)return <p role="status">Loading portfolio...</p>
 if(!draft)return <p role="status">Your portfolio is unavailable.</p>
 const hidden=<><input type="hidden" name="workspace" value={workspace}/><input type="hidden" name="revision" value={draft.revision}/></>
 const list=(key:string)=>Array.isArray(draft.details[key])?(draft.details[key] as string[]).join('\n'):''
 const enabled=(key:string,value:string,fallback:readonly string[])=>Array.isArray(draft.details[key])?(draft.details[key] as string[]).includes(value):fallback.includes(value)
 return <div className={page==='Sharing'?'authenticated-panels studio-sharing':'authenticated-panels'}>
  <div className="toolkit-tabs" aria-label="Portfolio and media kit views">{([['draft','Portfolio editor'],['publication','Published portfolio'],['not-connected','Preview not connected'],['connected','Preview connected'],['kit','Media kit']] as const).map(([key,label])=><button key={key} onClick={()=>setView(key)} className={key===view?'selected':''} aria-pressed={key===view}>{label}</button>)}</div>
  {draft.published&&(view==='publication'||view==='kit')&&<a className="text-action" href={(view==='kit'?'/media-kit/':'/portfolio/')+workspace}>Open authenticated {view==='kit'?'media kit':'portfolio'}</a>}
  {status&&<p role="status">{status}</p>}
  {view==='draft'?<>
   <section className="panel c14-workspace"><div className="panel-head"><h2 className="panel-title">Private portfolio draft</h2><span className="status-pill">{draft.published?'Published version active':'Unpublished'}</span></div>
   <form className="demo-login-form" action={save} key={draft.revision}>
    {hidden}<input type="hidden" name="command" value="save"/>
    <div className="form-grid">
     <label className="form-field">Display name<input className="form-control" name="name" required maxLength={100} defaultValue={draft.name}/></label>
     <label className="form-field">Headline<input className="form-control" name="headline" maxLength={100} defaultValue={draft.headline??''}/></label>
     <label className="form-field">Location<input className="form-control" name="location" maxLength={160} defaultValue={draft.location??''}/></label>
     <label className="form-field">Template<select className="form-control" name="template" defaultValue={portfolioTemplates.some(t=>t.id===draft.template)?draft.template:'editorial'}>{portfolioTemplates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    </div>
    <label className="form-field">Biography<textarea className="form-control" name="bio" maxLength={3000} defaultValue={draft.bio??''}/></label>
    <div className="form-grid">{[['categories','Categories'],['skills','Skills'],['languages','Languages'],['services','Formats and services'],['projects','Featured projects'],['achievements','Achievements'],['links','Professional links']].map(([key,label])=><label className="form-field" key={key}>{label}<textarea className="form-control" name={key} placeholder="One per line" defaultValue={list(key)}/></label>)}
     <label className="form-field">Selected Instagram references<textarea className="form-control" name="references" placeholder="Title | https://www.instagram.com/reel/..." defaultValue={manualReferences(draft.details.references).map(r=>r.title+' | '+r.url).join('\n')}/></label>
    </div>
    <fieldset className="form-field"><legend>Published sections</legend>{sections.map(section=><label key={section}><input type="checkbox" name="sections" value={section} defaultChecked={enabled('sections',section,defaults.selectedSections)}/> {sectionLabels[section]}</label>)}</fieldset>
    <fieldset className="form-field"><legend>Media kit settings</legend>
     <label className="form-field">Title<input className="form-control" name="kitTitle" maxLength={120} defaultValue={typeof draft.details.kitTitle==='string'?draft.details.kitTitle:''}/></label>
     <label className="form-field">Layout<select className="form-control" name="kitLayout" defaultValue={draft.details.kitLayout==='compact'?'compact':'editorial'}><option value="editorial">Editorial</option><option value="compact">Compact</option></select></label>
     {sections.map(section=><label key={section}><input type="checkbox" name="kitSections" value={section} defaultChecked={enabled('kitSections',section,defaults.kitSections)}/> {sectionLabels[section]}</label>)}
     {metricIds.map(id=><label key={id}><input type="checkbox" name="kitMetrics" value={id} defaultChecked={enabled('kitMetrics',id,[])}/> {metricRegistry[id].label}</label>)}
    </fieldset>
    <Button type="submit" disabled={busy}>Save draft</Button>
   </form>
   <div className="title-actions">
    <form action={save}>{hidden}<input type="hidden" name="command" value="publish"/><Button type="submit" disabled={busy}>Publish saved draft</Button></form>
    {draft.published&&<form action={save} onSubmit={e=>{if(!confirm('Remove the published portfolio and media kit from view? Your draft will remain.'))e.preventDefault()}}>{hidden}<input type="hidden" name="command" value="unpublish"/><Button type="submit" variant="outline" disabled={busy}>Unpublish</Button></form>}
   </div></section>
   <section className="panel consent-card"><div className="panel-head"><div><h2 className="panel-title">Analytics sharing</h2><p className="panel-description">These preferences apply only to eligible Brands. Commercial Instagram disclosure is paused pending provider review. Saving a preference cannot override that restriction.</p></div></div>
    <p className="studio-hint">Clear any metric and save to withdraw that preference. Publishing a profile and connecting Instagram are separate actions.</p>
    <form className="demo-login-form" action={save} key={draft.revision}>{hidden}<input type="hidden" name="command" value="consent"/>
     <div className="form-grid">{metricIds.map(id=><label key={id}><input type="checkbox" name="metrics" value={id} defaultChecked={draft.metrics.includes(id)}/> {metricRegistry[id].label}</label>)}</div>
     <Button disabled={busy}>Save disclosure preferences</Button>
    </form></section>
  </>:projection?<SafePortfolio value={projection} kit={isMediaKit(projection)?projection:undefined}/>:<section className="panel"><p>Publish a valid portfolio draft to open this view.</p></section>}
 </div>
}

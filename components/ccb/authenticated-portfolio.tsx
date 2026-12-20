'use client'
import {useSocialRefresh} from './use-social-refresh'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import {PrivateVisuals} from './private-visuals'
import {InternalSharing,invalidateDirectory} from './internal-sharing'
import {SharingPreferences} from './sharing-preferences'
import {BrandPermissions} from './brand-permissions'
import {useEffect,useRef,useState} from 'react'
import {ownPortfolio,viewPortfolio,updatePortfolioDraft} from '@/app/social/portfolio-actions'
import {SafePortfolio} from './safe-portfolio'
import {Button} from '@/components/ui/button'
import {portfolioTemplates} from '@/lib/portfolio-data'
import {metricIds,metricRegistry} from '@/lib/portfolio-disclosure'
import {initialPortfolioSettings,sectionLabels,portfolioSections,isMediaKit,type PortfolioProjection} from '@/lib/portfolio-projection'
import {manualReferences} from '@/lib/portfolio-references'
import type {PortfolioRecord} from '@/lib/foundation/portfolio-model'

export function PublishedPortfolioPreview({workspace,owner,version=0,kit=false}:{workspace:string;owner:string;version?:number;kit?:boolean}){
 const [value,setValue]=useState<PortfolioProjection|null>()
 useEffect(()=>{
  let visible=true
  setValue(undefined)
  void viewPortfolio(workspace,owner,{kit}).then(result=>{if(visible)setValue(result)}).catch(()=>{if(visible)setValue(null)})
  return()=>{visible=false}
 },[workspace,owner,version,kit])
 if(value===undefined)return <p role="status">Checking portfolio access...</p>
 return value?<><div className="title-actions"><a className="text-action" href={'/portfolio/'+owner}>Open portfolio</a><a className="text-action" href={'/media-kit/'+owner}>Open media kit</a></div><SafePortfolio value={value} kit={isMediaKit(value)?value:undefined}/></>:<p>Published portfolio unavailable.</p>
}

const sections=portfolioSections.filter(x=>x!=='collaborations')
export function AuthenticatedPortfolio({workspace,page}:{workspace:string;page:string}){
 const [draft,setDraft]=useState<PortfolioRecord|null>()
 const [view,setView]=useState<'draft'|'publication'|'connected'|'not-connected'|'kit'>(page==='Media Kit'?'kit':'draft')
 const [projection,setProjection]=useState<PortfolioProjection|null>()
 const {version}=useSocialRefresh(workspace)
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const [revision,refresh]=useState(0)
 // A successful save has already read the committed revision. Only skip
 // that exact refresh, never a new workspace, retry or permission event.
 const confirmed=useRef<{workspace:string;version:number;revision:number}|null>(null)
 const defaults=initialPortfolioSettings(workspace)
 useEffect(()=>{
  if(busy)return
  const last=confirmed.current
  confirmed.current=null
  if(last?.workspace===workspace&&last.version===version&&last.revision===revision)return
  let active=true
  void ownPortfolio(workspace).then(row=>{if(active)setDraft(old=>old&&row&&old.owner===row.owner&&old.revision===row.revision?old:row)}).catch(()=>{if(active)setDraft(null)})
  return()=>{active=false}
 },[workspace,revision,busy,version])
 useEffect(()=>{
  let active=true
  setProjection(undefined)
  if(view!=='draft')void viewPortfolio(workspace,workspace,
   {kit:view==='kit',preview:view==='connected'||view==='not-connected'?view:undefined}).then(value=>{if(active)setProjection(value)}).catch(()=>{if(active)setProjection(null)})
  return()=>{active=false}
 },[workspace,view,revision,draft?.revision])
 async function save(data:FormData,committed?:()=>void){
  if(busy)return
  setStatus('')
  setBusy(true)
  try{
   const result=await updatePortfolioDraft(data)
   if(result.ok){
    if(['consent','publish','unpublish'].includes(String(data.get('command'))))invalidateDirectory(workspace)
    const updated=await ownPortfolio(workspace)
    setDraft(updated)
    if(updated?.owner===workspace){
     confirmed.current={workspace,version,revision}
     committed?.()
    }
   }
   setStatus(result.message)
  }catch{setStatus('The request could not be completed.')}
  finally{setBusy(false)}
 }
 if(draft===undefined)return <p role="status">Loading portfolio...</p>
 if(!draft||draft.owner!==workspace)return <>
  <div role="status">Your portfolio is unavailable. <button className="small-button" onClick={()=>refresh(v=>v+1)}>Try again</button></div>
  {page==='Sharing'&&<InternalSharing key={workspace} workspace={workspace} dirty/>}
 </>
 const hidden=<><input type="hidden" name="workspace" value={workspace}/><input type="hidden" name="revision" value={draft.revision}/></>
 const list=(key:string)=>Array.isArray(draft.details[key])?(draft.details[key] as string[]).join('\n'):''
 const enabled=(key:string,value:string,fallback:readonly string[])=>Array.isArray(draft.details[key])?(draft.details[key] as string[]).includes(value):fallback.includes(value)
 const portfolioViews=<>
  <div className="toolkit-tabs" aria-label="Portfolio and media kit views">{([['draft','Portfolio editor'],['publication','Published portfolio'],['not-connected','Preview not connected'],['connected','Preview connected'],['kit','Media kit']] as const).map(([key,label])=><button key={key} onClick={()=>setView(key)} className={key===view?'selected':''} aria-pressed={key===view}>{label}</button>)}</div>
  {draft.published&&(view==='publication'||view==='kit')&&<a className="text-action" href={(view==='kit'?'/media-kit/':'/portfolio/')+workspace}>Open authenticated {view==='kit'?'media kit':'portfolio'}</a>}
 </>
 const consent=<SharingPreferences recipients={page==='Sharing'?dirty=><InternalSharing key={workspace+':'+draft.revision} dirty={dirty} workspace={workspace}/>:undefined} key={'preferences:'+workspace} workspace={workspace} revision={draft.revision} initial={draft.metrics} busy={busy} save={save} status={page==='Sharing'?status:''}/>
 const editor=<>
  {portfolioViews}
  {status&&page!=='Sharing'&&view!=='draft'&&<p role="status">{status}</p>}
  {view==='draft'?<>
   <section className="panel c14-workspace"><div className="panel-head"><h2 className="panel-title">Private portfolio draft</h2><span className="status-pill">{draft.published?'Published version active':'Unpublished'}</span></div>
   <form className="demo-login-form" action={save} key={JSON.stringify([draft.owner,draft.name,draft.headline,draft.bio,draft.location,draft.template,draft.details])}>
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
   {status&&page!=='Sharing'&&<p role="status">{status}</p>}
   <div className="title-actions">
    <form action={save}>{hidden}<input type="hidden" name="command" value="publish"/><Button type="submit" disabled={busy}>Publish saved draft</Button></form>
    {draft.published&&<form action={save} onSubmit={e=>{if(!confirm('Remove the published portfolio and media kit from view? Your draft will remain.'))e.preventDefault()}}>{hidden}<input type="hidden" name="command" value="unpublish"/><Button type="submit" variant="outline" disabled={busy}>Unpublish</Button></form>}
   </div></section>
   {page!=='Sharing'&&consent}
  </>:projection===undefined?<p role="status">Loading preview...</p>:projection?<SafePortfolio value={projection} kit={isMediaKit(projection)?projection:undefined}/>:<section className="panel"><p>Publish a valid portfolio draft to open this view.</p></section>}
 </>
 return <div className={page==='Sharing'?'authenticated-panels studio-sharing':'authenticated-panels'}>
  {page==='Sharing'&&<><div className="vi-sharing"><PrivateVisuals key={workspace} workspace={workspace}/>
   <aside>{consent}<a className="vi-preview" href={workspaceHref(workspace,'View as Brand')}>View as Brand &rarr;</a></aside></div>
   <BrandPermissions key={'requests:'+workspace} workspace={workspace} side="creator" enabled={draft.metrics.includes('followers')}/></>}
  {page==='Sharing'?<details className="panel portfolio-options"><summary>Portfolio and media kit</summary>{editor}</details>:editor}
 </div>
}

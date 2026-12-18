'use client'
import {useState} from 'react'
import {WorkspaceEditor} from './workspace-editor'
import type {Draft} from '@/lib/instagram/prepare'
import {draftAttempt,validDraft} from '@/lib/trends/draft'

export type Seed={title:string;format:string;day:string;link:string}
type Props={edit:Draft|null;copy:Draft|null;seed:Seed|null;busy:boolean;cancel:()=>void;dirty:()=>void;done:()=>void;
 save:(cmd:string,fields:Record<string,string>,id?:string,revision?:number,operation?:string)=>Promise<boolean>}
export function StudioDraftEditor({edit,copy,seed,busy,cancel,dirty,done,save}:Props){
 const initial=copy??edit
 const [attempt]=useState(draftAttempt)
 const [error,tell]=useState(''),[caption,count]=useState(initial?.caption?.length??0)
 const [status,change]=useState(seed?seed.day?'planned':'idea':copy?'draft':edit?.status??'idea')
 const [day,pick]=useState(seed?.day??edit?.day??'')
 const link=seed?.link??edit?.link??''
 return <WorkspaceEditor title={seed?seed.day?'Plan a date':'Use in Studio':copy?'Duplicate draft':edit?'Edit draft':'New draft'} message={error} busy={busy} cancel={cancel}>
 <form className="toolkit-form-grid" onChange={dirty} onSubmit={async e=>{
  e.preventDefault()
  const fields=Object.fromEntries(Array.from(new FormData(e.currentTarget),([k,v])=>[k,String(v)]))
  fields.title=fields.title.trim()
  if(!validDraft(fields)){tell('Review the title, date and format or shorten your draft.');return}
  if(link&&fields.link!==link&&!confirm('Replace the saved reference link?'))return
  const request=attempt(fields,edit?.id,edit?.revision)
  if(await save('draft',fields,request.id,request.revision,request.operation))done()
  else tell('Unable to save. Retry unchanged or reopen the latest draft if it was edited elsewhere.')
 }}>
 {seed&&<small className="record-detail">Google Trends · Google Search. Review your private idea before saving.</small>}
 <label className="form-field">Title<input className="form-control" name="title" required maxLength={140} defaultValue={seed?.title??(copy?('Copy of '+copy.title).slice(0,140):edit?.title)}/></label>
 <label className="form-field">Format<select className="form-control" name="format" required defaultValue={seed?.format??initial?.format??'reel'}>
 {seed&&<option value="" disabled>Choose format</option>}{['reel','image','carousel','video','story'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="form-field record-detail">Caption<textarea name="caption" maxLength={2200} defaultValue={initial?.caption} onChange={e=>count(e.target.value.length)}/>{caption} / 2200</label>
 <label className="form-field">Planning date<input type="date" name="day" required={status==='planned'} value={day} onChange={e=>{pick(e.target.value);change(e.target.value?'planned':'draft')}}/><small>Private reminder only. No automatic publishing.</small></label>
 <label className="form-field">Reference URL<input type="url" name="link" maxLength={2048} defaultValue={link}/></label>
 <label className="form-field">Status<select name="status" value={status} onChange={e=>{change(e.target.value);if(e.target.value!=='planned')pick('')}}><option>idea</option><option>draft</option><option>planned</option></select></label>
 <div className="campaign-card-actions record-save"><button className="small-button primary" disabled={busy}>Save draft</button>
 <button type="button" className="small-button" onClick={cancel}>Cancel</button></div></form></WorkspaceEditor>
}

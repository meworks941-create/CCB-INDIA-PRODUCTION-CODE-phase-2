'use client'
import {ExternalFeedback} from './professional-tools'
import {useEffect,useState,type FormEvent} from 'react'
import {creatorCalendar,saveAvailability,scheduleWork} from '@/app/commercial/actions'
import type {AvailabilitySettings} from '@/lib/professional-data'
import {addDateDays,assessCapacity,detectSchedulingConflicts,localDateAt,localDateTimeToInstant,resolveAvailability,updateAvailabilitySettings} from '@/lib/collaborations/scheduling'
import {AvailabilitySettingsForm} from './collaboration-workspace'

type Calendar=Extract<Awaited<ReturnType<typeof creatorCalendar>>,{ok:true}>['value']
type Item=Calendar['items'][number]
type Action=Parameters<typeof scheduleWork>[3]
const initial:AvailabilitySettings={status:'Limited',availableDays:[],unavailableDates:[],preferredFormats:[],maxConcurrent:1,preferredDuration:'1–2 weeks',timezone:'Asia/Kolkata'}

export function AuthenticatedCalendar({workspace}:{workspace:string}){
 const [calendar,setCalendar]=useState<Calendar|null>(null),[draft,setDraft]=useState(initial),[dirty,setDirty]=useState(false)
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[version,setVersion]=useState(0),[start,setStart]=useState('')
 useEffect(()=>{
  let live=true
  creatorCalendar(workspace).then(reply=>{
   if(!live)return
   if(reply.ok){
    setCalendar(reply.value);setDraft({...initial,...reply.value.settings});setDirty(false)
   }else setStatus(reply.message)
  }).catch(()=>{if(live)setStatus('Unable to load the private calendar.')})
  return ()=>{live=false}
 },[workspace,version])
 const refresh=()=>setVersion(v=>v+1)
 if(!calendar)return <p role="status">{status||'Loading calendar…'}</p>
 const {items,revision,settings}=calendar
 const zone=settings?.timezone??'Asia/Kolkata'
 const from=start||localDateAt(new Date().toISOString(),zone)!
 const end=addDateDays(from,6)??from
 const active=items.filter(item=>['confirmed','in-progress'].includes(item.lifecycle))
 const commitments=active.flatMap(item=>item.commitments)
 const available=settings&&resolveAvailability(settings,from,end,commitments,workspace)
 const capacity=assessCapacity({collaborations:active.map(item=>({id:item.id,workflow:{...item,ownerCreatorId:workspace}})),
   availability:settings??{},startDate:from,endDateInclusive:end,ownerCreatorId:workspace})
 const conflicts=detectSchedulingConflicts({commitments,deliverables:active.flatMap(item=>item.deliverables),availabilityByCreator:{[workspace]:settings??{}}})
 const save=async()=>{
  setBusy(true)
  try{
   const result=await saveAvailability(workspace,revision,draft,crypto.randomUUID())
   if(result.ok){setStatus('Availability saved.');refresh()}else setStatus(result.message)
  }catch{setStatus('Unable to save availability.')}finally{setBusy(false)}
 }
 async function change(item:Item|null,action:Action,value:Parameters<typeof scheduleWork>[4]={}){
  if(dirty){setStatus('Save your availability changes first.');return}
  setBusy(true)
  try{
   const reply=await scheduleWork(workspace,item?.id??crypto.randomUUID(),item?.revision??0,action,value,crypto.randomUUID())
   setStatus(reply.ok?'Calendar updated.':reply.message)
   refresh()
  }catch{setStatus('Unable to update the calendar.')}finally{setBusy(false)}
 }
 function book(event:FormEvent<HTMLFormElement>,item:Item){
  event.preventDefault()
  const fields=new FormData(event.currentTarget)
  const date=String(fields.get('date'))
  const startAt=localDateTimeToInstant(date,String(fields.get('start')),zone)
  const endAt=localDateTimeToInstant(date,String(fields.get('end')),zone)
  if(!startAt||!endAt||Date.parse(endAt)<=Date.parse(startAt)){setStatus('Choose a valid working interval.');return}
  void change(item,(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='plan'?'plan':'schedule',{unit:String(fields.get('unit')),startAt,endAt,certainty:String(fields.get('certainty')),minutes:fields.get('minutes')?Number(fields.get('minutes')):null})
 }
 return <>
 <p role="status">{status}</p>
 <fieldset disabled={busy}>
 <AvailabilitySettingsForm key={revision} availability={draft} onToast={()=>setStatus('Availability changes ready to save.')} onSave={next=>{
   const result=updateAvailabilitySettings({current:draft,next,ownerCreatorId:workspace,actor:{role:'creator',id:workspace}})
   if(!result.ok){setStatus(result.reason);return false}
   setDraft(result.value);setDirty(true);return true
 }}/>
 <button className="small-button primary" disabled={!dirty||!draft.maxConcurrent} onClick={save}>Save availability</button>
 {!settings&&<p>Choose your preferences and save to activate the calendar. Working hours are unspecified.</p>}
 <section className="panel panel-spaced"><h2 className="panel-title">Capacity and deadlines</h2>
 <label>Week starting <input type="date" value={from} onChange={e=>setStart(e.target.value)}/></label>
 {items.length>200?<p>The calendar exceeds the current view limit. Capacity totals are unavailable.</p>:<>
 <p>{active.length} active collaborations · {zone}</p>
 {capacity.weeklyByWeek.map(w=><p key={w.weekStartDate}>{w.weekStartDate} · {w.assessment.knownWorkMinutes} known minutes · {w.assessment.state}</p>)}
 {available?.days.map(day=><p key={day.date}>{day.date} · {day.state} · {day.availableMinutes===null?'Hours unknown':day.availableMinutes+' min available'}</p>)}
 {conflicts.map(c=><p key={c.id}>{c.severity} · {c.explanation}</p>)}</>}
 {items.map(item=><article key={item.id}><h3>{item.title}</h3><p>{item.source==='external'?'Self-reported · '+item.organization:'Platform collaboration'} · {item.lifecycle}</p>
 {item.source==='external'&&<ExternalFeedback workspace={workspace} id={item.id}/>}
 {item.deliverables.map(unit=><p key={unit.id}>{unit.title} · {unit.dueDate??'No deadline'} · {unit.state}</p>)}
 {active.includes(item)&&<>
 {item.source==='external'&&item.lifecycle==='confirmed'&&<details><summary>Edit self-reported scope</summary>
 <form className="toolkit-form-grid" onSubmit={event=>{
   event.preventDefault()
   const form=new FormData(event.currentTarget)
   void change(item,'add-unit',{deliverable:String(form.get('deliverable')),deadline:String(form.get('deadline')),after:String(form.get('after'))})
 }}>
 <label>Deliverable<input name="deliverable" required maxLength={140}/></label>
 <label>Deadline<input name="deadline" type="date"/></label>
 <label>Depends on<select name="after"><option value="">No prerequisite</option>{item.deliverables.filter(d=>d.state==='pending').map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
 <button className="small-button">Add deliverable</button></form>
 {item.deliverables.filter(d=>d.state==='pending').length>1&&item.deliverables.filter(d=>d.state==='pending').map(d=><button key={d.id} className="small-button" onClick={()=>{
   if(confirm('Remove this deliverable from your private scope? Remove dependent work, plans and bookings first.'))void change(item,'remove-unit',{unit:d.id,confirmation:'remove'})
 }}>Remove {d.title}</button>)}</details>}
 {item.plans.map(plan=><p key={plan.id}>Private plan · {plan.title} · {new Date(plan.startAt).toLocaleString('en-IN',{timeZone:zone})} – {new Date(plan.endAt).toLocaleTimeString('en-IN',{timeZone:zone})}
 <button className="small-button" onClick={()=>change(item,'schedule',{unit:plan.unit,startAt:new Date(plan.startAt).toISOString(),endAt:new Date(plan.endAt).toISOString(),certainty:plan.certainty,minutes:plan.minutes})}>Book interval</button>
 <button className="small-button" onClick={()=>change(item,'discard-plan',{plan:plan.id})}>Discard plan</button></p>)} 
 {item.commitments.map(c=><p key={c.id}>{c.certainty} · {new Date(c.startAt).toLocaleString('en-IN',{timeZone:zone})} – {new Date(c.endAt).toLocaleTimeString('en-IN',{timeZone:zone})}
 <button className="small-button" onClick={()=>change(item,'unschedule',{commitment:c.id})}>Remove booking</button></p>)}
 <form className="toolkit-form-grid" onSubmit={e=>book(e,item)}>
 <label>Deliverable<select required name="unit">{item.deliverables.filter(d=>!['completed','published','cancelled'].includes(d.state)).map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
 <label>Date<input name="date" type="date" required/></label><label>Start<input name="start" type="time" required/></label><label>End<input name="end" type="time" required/></label>
 <label>Allocated minutes<input name="minutes" type="number" min="0"/></label><label>Commitment<select name="certainty"><option>tentative</option><option>confirmed</option></select></label>
 <button className="small-button">Schedule work</button>
 <button className="small-button" value="plan">Save private plan</button></form>
 <p className="panel-description">Private plans leave capacity unchanged until booked.</p>
 {item.source==='external'&&<div className="dialog-actions"><button className="small-button" onClick={()=>change(item,item.lifecycle==='confirmed'?'start':'finish')}>{item.lifecycle==='confirmed'?'Start work':'Confirm delivery and complete'}</button>
 <button className="small-button" onClick={()=>{if(confirm('Cancel this external collaboration?'))void change(item,'cancel')}}>Cancel collaboration</button></div>}</>}
 </article>)}</section>
 <section className="panel panel-spaced"><h2 className="panel-title">Record external work</h2><p>Self-reported history is private to your Creator workspace.</p>
 <form className="toolkit-form-grid" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget)
 void change(null,'external',{title:String(form.get('title')),organization:String(form.get('organization')),deliverable:String(form.get('deliverable')),deadline:String(form.get('deadline'))})}}>
 <label>Title<input required name="title" maxLength={140}/></label><label>Organization<input required name="organization" maxLength={140}/></label>
 <label>Deliverable<input required name="deliverable" maxLength={140}/></label><label>Deadline<input type="date" name="deadline"/></label>
 <button className="small-button primary">Add collaboration</button></form></section>
 </fieldset></>
}

'use client'
import {useEffect,useState} from 'react'
import {campaignPage} from '@/app/commercial/actions'
import type {Campaign} from '@/lib/ccb-data'
type Cursor={at:string;id:string}
export function CampaignPicker({workspace,value,onSelect,planning=false,auto=false,shortlist=false}:{workspace:string;value:string;onSelect:(s:string)=>void;planning?:boolean;auto?:boolean;shortlist?:boolean}){
 const [query,search]=useState(''),[stack,move]=useState<Cursor[]>([])
 const [last,tail]=useState<Campaign>()
 const [rows,set]=useState<Campaign[]>([]),[more,next]=useState(false),[status,say]=useState('')
 useEffect(()=>{
  let active=true
  set([]);next(false);say('Loading campaigns…')
  const timer=setTimeout(async()=>{
   const data=await campaignPage(workspace,query,stack.at(-1)??null).catch(()=>null)
   if(!active)return
   if(!data?.ok){say('Campaign list unavailable. Change your search to retry.');return}
   const choices=data.value.rows
   tail(choices.at(-1))
   const eligible=choices.filter(x=>shortlist?['Open','Active'].includes(x.status):!planning||['Draft','Open','Active'].includes(x.status))
   set(eligible);next(data.value.more);say(eligible.length?'':'No matching campaigns.')
  },180)
  return ()=>{active=false;clearTimeout(timer)}
 },[workspace,query,stack,planning,shortlist])
 useEffect(()=>{
  if(auto&&!value&&rows.length&&!status)onSelect(rows[0].id)
 },[auto,value,rows,status,onSelect])
 return <div className="toolkit-form-grid">
 <label className="form-field">Find campaign<input className="form-control" type="search" maxLength={120} value={query} onChange={e=>{set([]);search(e.target.value);move([]);onSelect('')}}/></label>
 <label className="form-field">{shortlist?'Campaign for new list':planning?'Planning campaign':'Campaign'}<select className="form-control" value={value} onChange={e=>onSelect(e.target.value)}>
 <option value="">{shortlist?'General shortlist':'Select a campaign on this page'}</option>{value&&!rows.some(x=>x.id===value)&&<option value={value}>Linked campaign</option>}{rows.map(x=><option key={x.id} value={x.id}>{x.title} · {x.status}</option>)}
 </select></label>
 {status&&<p role="status">{status}</p>}
 {stack.length>0&&<button className="small-button" onClick={()=>{set([]);move(stack.slice(0,-1));onSelect('')}}>Previous campaigns</button>}
 {more&&last?.updatedAt&&<button className="small-button" onClick={()=>{set([]);move([...stack,{at:last.updatedAt!,id:last.id}]);onSelect('')}}>Next campaigns</button>}
 </div>
}


'use client'
import {useSearchParams} from 'next/navigation'
import {useEffect,useState,useMemo} from 'react'
import {planInputs} from '@/app/commercial/actions'
import {planningDirectory} from '@/lib/foundation/ranked-directory'
import {CampaignPicker} from './campaign-picker'
import {CampaignPlanning} from './campaign-planning'

type Input=Extract<Awaited<ReturnType<typeof planInputs>>,{ok:true}>['value']
export function AuthenticatedPlanning({workspace,navigate}:{workspace:string;navigate:(page:string)=>void}){
  const requested=useSearchParams().get('campaign')??''
  const [selected,select]=useState(requested)
  const [version,reload]=useState(0)
  const [input,setInput]=useState<Input|null>(null),[message,setMessage]=useState('')
  useEffect(()=>{
    setInput(null);setMessage("")
    if(!selected)return
    let live=true
    planInputs(workspace,selected).then(r=>{
      if(!live)return
      if(r.ok&&['Draft','Open','Active'].includes(r.value.campaign.status)){
        setInput(r.value);setMessage('')
      }else setMessage('Planning inputs unavailable for this campaign.')
    }).catch(()=>{if(live)setMessage('Unable to load planning inputs.')})
    return ()=>{live=false}
  },[workspace,selected,version])
  const {directory,listed}=useMemo(()=>planningDirectory(input,workspace,selected),[input,workspace,selected])
  const campaign=input?.campaign
  return <><CampaignPicker workspace={workspace} value={selected} onSelect={select} planning auto/>
    {message?<p role="status">{message} <button className="small-button" onClick={()=>reload(v=>v+1)}>Retry</button></p>:selected&&!input&&<p role="status">Loading campaign…</p>}
    {input&&campaign&&selected===campaign.id&&<CampaignPlanning key={campaign.id} brand={campaign.brand} campaigns={[campaign]} applications={[]}
      canonical={{workspace,first:input,total:input.total,applications:input.applications,ongoing:input.ongoing}} lists={[{brandId:campaign.brand,id:campaign.id,campaignId:selected,name:'Campaign shortlist',creatorIds:listed}]}
      directory={directory} day={new Date().toISOString().slice(0,10)} published={null} navigate={navigate}/>}</>
}

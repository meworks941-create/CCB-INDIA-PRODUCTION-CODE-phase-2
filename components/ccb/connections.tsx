'use client'
import {agenciesVisible} from '@/lib/release-scope'
import {usePlan} from './subscription'
import {profileAccess} from '@/lib/entitlements/disclosure'
import {engine} from '@/lib/entitlements/local'
import {createContext,useContext,useEffect,useMemo,useRef,useState} from 'react'
import { marketplaceCreators,verifiedCreatorProfile } from '../../lib/ccb-data'
import { organizations } from '../../lib/trust-access/fixtures'
import { readPortfolioState, PORTFOLIO_STORAGE_KEY } from '../../lib/portfolio-storage'
import { relationshipPortfolio } from '../../lib/connections/projection'
import { subscribe } from '../../lib/trust-access/browser'
import { currentActor,localAuthority,mutateRelationship,readRelationships,relationshipKey } from '../../lib/connections/local'
import {other} from '@/lib/connections/participants'
import {networkPair,partyFor} from '@/lib/connections/local'
import {profiles,professionalProfile} from '@/lib/connections/professional'
import {listPage,professionalCard,permissions,type Action,type Listing,type Pair,type Side} from '../../lib/connections/model'
import { ReportButton } from './reporting'
import { ReputationSection } from './reputation'
import { OpenMessages } from './message-entry'
import type {PortfolioProjection} from '../../lib/portfolio-projection'

export function useRelationshipNetwork(side:Side,org:string){
  const [version,refresh]=useState(0)
  useEffect(()=>{
    const update=()=>refresh(n=>n+1)
    const storage=(e:StorageEvent)=>{if(e.key===null||e.key===relationshipKey)update()}
    window.addEventListener('storage',storage)
    const unsub=subscribe(update)
    update()
    return ()=>{unsub();window.removeEventListener('storage',storage)}
  },[])
  return useMemo(()=>{
    if(!version)return null
    try {
      const index=readRelationships()
      if(!index)return null
      const actor=currentActor(side,org),auth=localAuthority()
      if(!auth.actor(actor.user,side,actor.participant))return null
      const pair=(id:string):Pair=>networkPair(actor,id)
      const inspect=(id:string)=>permissions(auth,actor,index.get(pair(id)))
      return {index,actor,auth,pair,inspect,samples:side!=='creator'?marketplaceCreators.filter(c=>inspect(c.id).visible):marketplaceCreators}
    }catch{return null}
  },[side,org,version])
}
export const NetworkContext=createContext<ReturnType<typeof useRelationshipNetwork>>(null)
const emptyCreators:typeof marketplaceCreators=[]
export const useVisibleCreators=()=>useContext(NetworkContext)?.samples??emptyCreators
const labels:Record<Action,string>={request:'Connect',accept:'Accept request',decline:'Decline request',withdraw:'Withdraw request',remove:'Remove connection',block:'Block account',unblock:'Unblock account'}
export function ConnectionActions({id,hideMessaging=false}:{id:string;hideMessaging?:boolean}){
  const openMessages=useContext(OpenMessages)
  const network=useContext(NetworkContext)
  const [message,setMessage]=useState('')
  const busy=useRef(false)
  if(!network)return null
  const {actor,pair,inspect,index}=network, p=pair(id),r=index.get(p), permission=inspect(id)
  async function act(action:Action,trigger:HTMLButtonElement){
    if(busy.current)return
    if(['remove','block','unblock','withdraw','decline'].includes(action) && !window.confirm(action==='block'?'Block this account? New social communication will stop. Existing commercial obligations remain available.':labels[action]+'?'))return
    const list=trigger.closest('.e02-workspace')
    busy.current=true
    try{
      await mutateRelationship(actor,p,{action,revision:r.revision,attempt:r.attempt,operation:crypto.randomUUID()})
      setMessage('Updated.')
      requestAnimationFrame(()=>{
        if(!trigger.isConnected && list?.isConnected && document.activeElement===document.body)
          list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
      })
    }
    catch(error){setMessage(error instanceof Error?error.message:'Could not update this relationship.')}
    finally{busy.current=false}
  }
  return <div className="e02-actions"><span>{permission.status}</span>{openMessages && permission.message && !hideMessaging && <button className="small-button" onClick={()=>openMessages(p)}>Message</button>}{(Object.keys(labels) as Action[]).filter(a=>permission[a]).map(a=><button key={a} className="small-button" onClick={e=>void act(a,e.currentTarget)}>{labels[a]}</button>)}<small role="status">{message}</small></div>
}
export function Connections({portfolio}:{portfolio:PortfolioProjection|null}){
  const net=useContext(NetworkContext)
  const [discoverSide, setDiscoverSide] = useState<'all' | 'brand' | 'creator'>('all')
  const [tab,setTab]=useState('Discover'),[query,setQuery]=useState(''),[page,setPage]=useState(1),[open,setOpen]=useState('')
  if(!net)return <p role="status">Connections are unavailable for this account.</p>
  const {actor,inspect,index}=net
  const records=index.forParticipant(actor.side,actor.participant)
  const candidates=new Map<string,Listing>()
  for(const target of profiles){
    if(actor.side==='brand' && target.id===verifiedCreatorProfile.id && !portfolio)continue
    const card=professionalProfile(actor,target,net.auth,index)
    if(card)candidates.set(card.id,{id:card.id,name:actor.side==='brand'&&portfolio&&card.id===verifiedCreatorProfile.id?portfolio.name:card.name,description:[card.side,card.description,card.location].filter(Boolean).join(' · ')})
  }
  if(tab!=='Discover')for(const record of records){
    const id=other(actor,record).id
    if(!candidates.has(id))candidates.set(id,{id,name:profiles.find(p=>p.id===id)?.name??'Professional account',description:'Professional relationship'})
  }
  const filtered=[...candidates.values()].filter(row=>{
    if(!agenciesVisible&&partyFor(row.id).side==='agent')return false
    const rights=inspect(row.id)
    return tab==='Discover'?rights.visible && (actor.side !== 'agent' || discoverSide === 'all' || partyFor(row.id).side === discoverSide):tab==='Blocked accounts'?rights.unblock:rights.visible&&rights.status===tab
  })
  const result=listPage(filtered,query,page)
  return <section className="panel e02-workspace"><h2>Professional connections</h2><div className="audience-tabs" aria-label="Connection lists">{['Discover','Received','Sent','Connected','Blocked accounts'].map(t=><button key={t} aria-pressed={t===tab} className={t===tab?'selected':''} onClick={()=>{setTab(t);setPage(1);setOpen('')}}>{t}</button>)}</div>
  {actor.side === 'agent' && tab === 'Discover' && <div className="audience-tabs" role="group" aria-label="Discover by participant type">
    {([['all', 'All professionals'], ['brand', 'Brands'], ['creator', 'Creators']] as const).map(([side, label]) =>
      <button key={side} type="button" aria-pressed={discoverSide === side} className={discoverSide === side ? 'selected' : ''}
        onClick={() => { setDiscoverSide(side); setPage(1); setOpen('') }}>{label}</button>
    )}
  </div>}
  <label className="form-field">Search professionals<input className="form-control" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label>
  {result.rows.map(row=><article key={row.id} className="e02-row"><h3>{row.name}</h3>{inspect(row.id).visible&&<><p>{row.description}</p><button className="small-button" aria-expanded={open===row.id} onClick={()=>setOpen(open===row.id?'':row.id)}>Professional profile</button>
  {open===row.id&&<section aria-label="Professional profile"><strong>{row.name}</strong><p>{row.description}</p>{inspect(row.id).message&&<p>Connected since {professionalCard(net.auth,actor,index.get(net.pair(row.id)),row)?.connectedSince?.slice(0,10)} · {partyFor(row.id).side}</p>}<ReputationSection party={{ side: partyFor(row.id).side, id: row.id }}/><ReportButton target={{ kind:'profile', party:{ side: partyFor(row.id).side, id:row.id } }} label="Report profile"/></section>}</>}<ConnectionActions id={row.id}/></article>)}
  {!result.rows.length&&<p role="status">No accounts in this view.</p>}
  <nav aria-label="Connection pages"><button className="small-button" disabled={result.page===1} onClick={()=>setPage(result.page-1)}>Previous</button> {result.page} / {result.pages} <button className="small-button" disabled={result.page===result.pages} onClick={()=>setPage(result.page+1)}>Next</button></nav></section>
}


export function OrganizationConnections({org,render}:{org:string;render:(portfolio:PortfolioProjection|null)=>React.ReactNode}){
  const network=useRelationshipNetwork('brand',org),access=usePlan()
  const [revision,refresh]=useState(0)
  useEffect(()=>{
    const changed=(e:StorageEvent)=>{if(!e.key||e.key===PORTFOLIO_STORAGE_KEY)refresh(n=>n+1)}
    window.addEventListener('storage',changed)
    return ()=>window.removeEventListener('storage',changed)
  },[])
  const portfolio=useMemo(()=>{
    try{return network?relationshipPortfolio({...network,profileAccess:profileAccess(engine,access.scope)},readPortfolioState(localStorage)):null}catch{return null}
  },[network,revision,access])
  return <NetworkContext.Provider value={network}>{render(portfolio)}</NetworkContext.Provider>
}

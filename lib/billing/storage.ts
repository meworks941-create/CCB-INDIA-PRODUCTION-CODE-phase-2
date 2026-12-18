import {validState,type Owner,type Subscription} from '../entitlements/engine.ts'
import {initialSimulation,type Simulation} from './simulator.ts'
export const billingPrefix='ccb:e08:sim:'
export const billingKey=(owner:Owner)=>billingPrefix+JSON.stringify([owner.workspace,owner.id])
export type Head={revision:number;state:Subscription;offset:number;slot:number}
type StoragePort=Pick<Storage,'getItem'|'setItem'>
export function readHead(store:StoragePort,owner:Owner):Head|null {
  const raw=store.getItem(billingKey(owner))
  if(raw===null)return null
  const h:Head=JSON.parse(raw)
  if(!validState(h.state,owner)||!Number.isSafeInteger(h.offset)||h.offset<0||!Number.isSafeInteger(h.revision)||h.revision<1||h.slot!==h.revision%2)throw Error('Fixture billing state unavailable.')
  return h
}
export function loadSimulation(store:StoragePort,owner:Owner){
  const h=readHead(store,owner)
  if(!h)return initialSimulation(owner)
  const raw=store.getItem(billingKey(owner)+'/'+h.slot)
  if(!raw)throw Error('Fixture billing records unavailable.')
  const s:Simulation=JSON.parse(raw)
  if(s.book.revision!==h.revision||s.offset!==h.offset||!validState(s.book.access,owner)||s.book.access.revision!==h.state.revision||
    s.book.owner.workspace!==owner.workspace||s.book.owner.id!==owner.id)throw Error('Fixture billing revision conflict.')
  return s
}
export function commitSimulation(store:StoragePort,s:Simulation,expected:number){
  const b=s.book,base=billingKey(b.owner),slot=b.revision%2
  if(!b.access||b.revision!==expected+1||(readHead(store,b.owner)?.revision??0)!==expected)throw Error('Stale billing revision.')
  const payload=JSON.stringify(s)
  if(payload.length>512000)throw Error('Local fixture storage limit reached.')
  store.setItem(base+'/'+slot,payload)
  store.setItem(base,JSON.stringify({revision:b.revision,state:b.access,offset:s.offset,slot} satisfies Head))
}

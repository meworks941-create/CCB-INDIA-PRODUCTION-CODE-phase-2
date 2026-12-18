export type Side='creator'|'brand'|'agent'
export type Party={side:Side;id:string}
export type Actor={side:Side;participant:string;user:string}
// The two legacy field names are persisted slot names. Explicit types are stored on new pair shapes.
export type Pair={creator:string;org:string;kinds?:readonly [Side,Side]}
export const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-z0-9][\w:-]{0,127}$/i.test(v)
const priority={creator:0,brand:1,agent:2}
export const kinds=(p:Pair)=>p.kinds??(['creator','brand'] as const)
export function canonicalPair(a:Party,b:Party):Pair{
  const ordered=priority[a.side]<priority[b.side]||a.side===b.side&&a.id<=b.id?[a,b]:[b,a]
  const [left,right]=ordered
  return {creator:left.id,org:right.id,...(left.side==='creator'&&right.side==='brand'&&left.id!==right.id?{}:{kinds:[left.side,right.side] as const})}
}
export const partyOf=(a:Actor):Party=>({side:a.side,id:a.participant})
export function position(a:Party,p:Pair){
  const [l,r]=kinds(p)
  return a.side===l&&a.id===p.creator?'creator':a.side===r&&a.id===p.org?'brand':null
}
export function other(a:Actor,p:Pair):Party{
  const slot=position(partyOf(a),p)
  if(!slot)throw Error('Participant unavailable.')
  return slot==='creator'?{side:kinds(p)[1],id:p.org}:{side:kinds(p)[0],id:p.creator}
}
export const pairKey=(p:Pair)=>p.kinds?JSON.stringify([2,...p.kinds,p.creator,p.org]):JSON.stringify([p.creator,p.org])
export const provisionalPeerMessaging=false
export function pairPolicy(p:Pair){
  const [a,b]=kinds(p)
  const canonical=validId(p.creator)&&validId(p.org)&&Object.hasOwn(priority,a)&&Object.hasOwn(priority,b)&&
    pairKey(canonicalPair({side:a,id:p.creator},{side:b,id:p.org}))===pairKey(p)
  const connect=canonical&&(a!==b||a==='creator'&&p.creator!==p.org)
  return {connect,message:connect&&(a!==b||provisionalPeerMessaging),commercial:connect&&a==='creator'&&b!=='creator'}
}
export function decodePair(id:string):Pair|null{
  try{
    if(typeof id!=='string'||id.length>320)return null
    const v=JSON.parse(id)
    if(!Array.isArray(v))return null
    const p:Pair=v.length===2?{creator:v[0],org:v[1]}:{creator:v[3],org:v[4],kinds:[v[1],v[2]]}
    return pairPolicy(p).connect&&pairKey(p)===id?p:null
  }catch{return null}
}

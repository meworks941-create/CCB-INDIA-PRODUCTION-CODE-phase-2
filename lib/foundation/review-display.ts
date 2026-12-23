export function offerStatus(offer:{id:string;version:number;proposer:{role:string}},
 negotiation:{state:string;agreement?:{offerVersion:number}|null;acceptances:readonly {offerId:string;actor:{role:string}}[]},
 role:string,state?:string){
 const accepted=new Set(negotiation.acceptances.filter(row=>row.offerId===offer.id).map(row=>row.actor.role))
 if(negotiation.agreement)return negotiation.agreement.offerVersion===offer.version?'Both participants accepted this version':'Superseded offer'
 if(state==='superseded')return 'Superseded offer'
 if(accepted.has('creator')&&accepted.has('brand'))return 'Both participants accepted this version'
 if(state&&['expired','declined','cancelled'].includes(state))return 'Offer '+state
 if(accepted.has(role))return 'You accepted this version · waiting for the other participant'
 return offer.proposer.role===role?'You proposed these terms · awaiting their response':'Your response is needed'
}

export function cityEvidence(a:{partial:boolean;share:number|null;count:number|null}|null|undefined){
 return !!a&&!a.partial&&a.share!=null&&a.share>=0.02&&(a.count===null||a.count>=20)
}
export const cityLabel=(name:string)=>name.replace(/^city:\s*/i,'').trim()

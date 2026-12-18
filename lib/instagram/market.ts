import {dayNumber,isoDay} from '../growth/contracts.ts'
import type {MatchCampaign} from '../opportunity-factors.ts'
import type {Classification,Identity,Inputs} from '../market-finder/contracts.ts'
import type {Connected} from './prepare.ts'

export function marketDemand(identity:Identity,asOf:string,category:string|null,campaigns:MatchCampaign[]):Inputs['demand']{
 if(identity.mode!=='account'||!Number.isFinite(dayNumber(asOf)))return
 const scope='visible-current-opportunities',current={start:isoDay(dayNumber(asOf)-1),end:asOf}
 return {...identity,value:{scope,current,creator:{id:identity.ownerId,category:category??'',city:'',state:'',language:''},
  records:campaigns.map(campaign=>({campaign,scope,access:'creator-visible',provenance:'verified-platform',period:current,observedOn:asOf}))}}
}

type Interest=NonNullable<Inputs['interests']>[number]
export function marketInterests(saved:string[],interest:Interest|null){
 const interests:Interest[]=interest?[interest]:[]
 for(const key of saved){
  if(interests.length>=30)break
  try{
   const [family,dimension,label]=JSON.parse(key)
   if(typeof label==='string'&&label.length<=80&&
    (family==='geography'&&['country','city'].includes(dimension)||['language','topic'].includes(family)&&family===dimension))
    interests.push({family,dimension,label})
  }catch{continue}
 }
 return interests
}

// Only an explicit author annotation is a classification. Captions and
// audience attributes do not establish the language or target of a post.
export function declaredClassifications(media:Connected['media']){
 const rows:Classification[]=[]
 for(const post of media)for(const tag of post.tags??[]){
  const match=/^(city|country|age|gender|language)=(.{1,32})$/i.exec(tag.trim())
  if(match)rows.push({mediaId:post.external,dimension:match[1].toLowerCase() as Classification['dimension'],
   label:match[2].trim(),definition:'creator-v1'})
 }
 return rows
}


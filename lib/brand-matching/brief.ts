import { normalize, facetLabel } from '../discovery/search.ts'
import { isDateOnly } from '../collaborations/scheduling.ts'
import type { Campaign } from '../ccb-data'
import { normalizeCampaignCriteria } from '../campaigns/requirements.ts'

export const labels = {
  category:'Category', skill:'Skills', language:'Language', service:'Content formats', location:'Creator location',
  country:'Follower countries', city:'Follower cities', age:'Follower ages', distribution:'Follower country distribution',
  engagement:'Interactions per 100 reached accounts', percentile:'Engagement percentile', reel:'Median seven-day Reel views',
  growth:'30-day net follower change', price:'Price per Reel (INR)', availability:'Booking dates', followers:'Follower range',
} as const
export type Key = keyof typeof labels
export const groups = ['profile','geography','demographic','engagement','content','growth','budget'] as const
export type Group = typeof groups[number]
export const groupFor: Partial<Record<Key,Group>> = {category:'profile',skill:'profile',language:'profile',service:'profile',location:'profile',
  country:'geography',city:'geography',distribution:'geography',age:'demographic',engagement:'engagement',percentile:'engagement',reel:'content',growth:'growth',price:'budget'}

export type DraftRule = {
  key:Key; mode:'required'|'preferred'; input:string; threshold?:string
  requiredInput?:string; preferredInput?:string; requiredThreshold?:string; preferredThreshold?:string
  sourceCampaignId?:string; sourceRequirementsRevision?:number
}
export type Rule = DraftRule & {
  terms:string[]; target:number; end:number; shares:Map<string,number>
  requiredTerms?:string[]; preferredTerms?:string[]; requiredTarget?:number; preferredTarget?:number
}

function sourceRule(campaign:Campaign,rule:DraftRule):DraftRule {
  return { ...rule, sourceCampaignId:campaign.id, sourceRequirementsRevision:campaign.requirementsRevision??1 }
}

function addGrouped(out:Map<Key,{required:string[];preferred:string[];requiredThreshold?:number;preferredThreshold?:number}>,
  key:Key,mode:'required'|'preferred',values:readonly string[],threshold?:number) {
  if(!values.length)return
  const row=out.get(key)??{required:[],preferred:[]}
  row[mode].push(...values)
  if(threshold!==undefined)row[`${mode}Threshold`]=threshold
  out.set(key,row)
}

/** Typed adapter from the canonical campaign requirement object into B03's existing brief grammar. */
export function campaignStartingBrief(c:Campaign):DraftRule[] {
  const grouped=new Map<Key,{required:string[];preferred:string[];requiredThreshold?:number;preferredThreshold?:number}>()
  const criteria=normalizeCampaignCriteria(c.opportunityCriteria)
  if(criteria){
    for(const [field,key] of [['categories','category'],['skills','skill'],['formats','service'],['languages','language']] as const){
      const value=criteria[field]
      if(value){addGrouped(grouped,key,'required',value.required??[]);addGrouped(grouped,key,'preferred',value.preferred??[])}
    }
    if(criteria.location){
      for(const mode of ['required','preferred'] as const){
        const value=criteria.location[mode]
        if(value)addGrouped(grouped,'location',mode,[...(value.cities??[]),...(value.states??[]),...(value.countries??[])])
      }
    }
    if(criteria.audience){
      for(const [dimension,key] of [['country','country'],['city','city'],['age','age']] as const){
        const value=criteria.audience[dimension]
        if(value)addGrouped(grouped,key,value.mode,value.targets,(value.minimumShare ?? (value.mode==='preferred' ? 1 : 0))*100)
      }
    }
    const follower=criteria.performance?.followers
    if(follower)addGrouped(grouped,'followers','required',[String(follower.minimum),...(follower.maximum===undefined?[]:[String(follower.maximum)])])
    const engagement=criteria.performance?.engagementPerReach
    if(engagement?.windowDays===30&&(engagement.scope===undefined||engagement.scope==='organic'))addGrouped(grouped,'engagement',engagement.mode,[String(engagement.minimum)])
  }
  if(!grouped.has('category')&&c.category)addGrouped(grouped,'category','preferred',[c.category])
  if(!grouped.has('service')&&c.requiredFormats?.length)addGrouped(grouped,'service','required',c.requiredFormats)
  if(!grouped.has('language')&&c.requiredLanguages?.length&&c.requiredLanguages[0]!=='Any language')addGrouped(grouped,'language','required',c.requiredLanguages)
  if(!grouped.has('country')&&c.targetCountry)addGrouped(grouped,'country','preferred',[c.targetCountry],100)
  if(!grouped.has('age')&&c.targetAgeGroups?.length)addGrouped(grouped,'age','preferred',c.targetAgeGroups,100)

  const draft:DraftRule[]=[]
  for(const [key,value] of grouped){
    const required=[...new Set(value.required)].sort(),preferred=[...new Set(value.preferred)].sort()
    const mixed=required.length>0&&preferred.length>0
    const threshold=mixed?undefined:required.length?value.requiredThreshold:value.preferredThreshold
    draft.push(sourceRule(c,{
      key,mode:required.length?'required':'preferred',input:mixed?[`Required: ${required.join(', ')}`,`Preferred: ${preferred.join(', ')}`].join(' · '):(required.join(', ')||preferred.join(', ')),
      ...(mixed?{requiredInput:required.join(', '),preferredInput:preferred.join(', ')}:{}),
      ...(mixed&&value.requiredThreshold!==undefined?{requiredThreshold:String(value.requiredThreshold)}:{}),
      ...(mixed&&value.preferredThreshold!==undefined?{preferredThreshold:String(value.preferredThreshold)}:{}),
      ...(!mixed&&threshold!==undefined?{threshold:String(threshold)}:{}),
    }))
  }
  if(c.startDate&&c.endDate&&c.timezone==='Asia/Kolkata')draft.push(sourceRule(c,{key:'availability',mode:'required',input:c.startDate+', '+c.endDate}))
  return draft.sort((a,b)=>a.key.localeCompare(b.key))
}

export function campaignMatchingLimitations(c:Campaign):string[]{
  const criteria=normalizeCampaignCriteria(c.opportunityCriteria)
  if(!criteria)return ['Campaign requirements could not be normalized.']
  const limitations:string[]=[]
  if(criteria.location?.required?.workMode||criteria.location?.preferred?.workMode)limitations.push('Remote or on-site work mode')
  if(criteria.performance?.reach)limitations.push('Windowed reach minimums')
  const engagement=criteria.performance?.engagementPerReach
  if(engagement&&(engagement.windowDays!==30||(engagement.scope!==undefined&&engagement.scope!=='organic')))limitations.push('Engagement measurement with a different window or paid scope')
  if(criteria.performance?.followers?.mode==='preferred')limitations.push('Preferred follower ranges (B03 only supports mandatory follower bounds)')
  if(criteria.compensation)limitations.push('Compensation criteria (creator quote evidence is unavailable in this B03 workspace)')
  return limitations
}

export const textKeys = ['category','skill','language','service','location'] as const
export function canonical(key:Key,s:string) {
  const formats:Record<string,string>={'instagram reels':'reel',reels:'reel','instagram reel':'reel',carousels:'carousel','educational carousels':'carousel',stories:'story'}
  if(key==='service') return Object.hasOwn(formats,normalize(s))?formats[normalize(s)]:normalize(s)
  return normalize(key==='category' || key==='language' ? facetLabel(key,s) : s)
}
const parse = (s:string) => s.trim() && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s.trim()) ? Number(s) : NaN

export function normalizeBrief(draft:readonly DraftRule[]):Rule[] {
  if (!Array.isArray(draft) || !draft.length || draft.length>16) throw Error('Add at least one campaign requirement.')
  const seen=new Set<string>()
  return draft.map((r:DraftRule) => {
    if (!r || !Object.hasOwn(labels,r.key) || !['required','preferred'].includes(r.mode) || typeof r.input!=='string' || r.input.length>512
      || (r.sourceCampaignId!==undefined&&(!r.sourceCampaignId.trim()||r.sourceCampaignId.length>160))
      || (r.sourceRequirementsRevision!==undefined&&(!Number.isSafeInteger(r.sourceRequirementsRevision)||r.sourceRequirementsRevision<1))) throw Error('Complete each campaign requirement.')
    const key=r.key
    if (seen.has(key)) throw Error('Use each requirement once.')
    seen.add(key)
    const mixed=r.requiredInput!==undefined||r.preferredInput!==undefined
    const rawRequired=mixed?(r.requiredInput??''):r.mode==='required'?r.input:''
    const rawPreferred=mixed?(r.preferredInput??''):r.mode==='preferred'?r.input:''
    if ((!rawRequired.trim()&&!rawPreferred.trim()) || rawRequired.length>512 || rawPreferred.length>512) throw Error('Complete each campaign requirement.')
    if ((key==='availability'||key==='followers') && (!rawRequired.trim()||rawPreferred.trim())) throw Error('Dates and follower ranges are mandatory constraints.')
    if ((key==='percentile'||key==='distribution') && (r.mode!=='preferred'||mixed)) throw Error('Use a preference for cohort or distribution alignment.')
    if(r.threshold!==undefined&&typeof r.threshold!=='string')throw Error('Invalid audience target.')

    const parseTerms=(value:string)=>value.trim()?value.split(',').map(v=>canonical(key,v)):[]
    const requiredParts=parseTerms(rawRequired),preferredParts=parseTerms(rawPreferred)
    if([...requiredParts,...preferredParts].some(v=>!v))throw Error('Remove empty selections.')
    const requiredTerms=[...new Set(requiredParts)].sort(),preferredTerms=[...new Set(preferredParts)].sort()
    const parts=[...new Set([...requiredTerms,...preferredTerms])].sort()
    let terms=[...parts],target=0,end=0
    const shares=new Map<string,number>()
    let requiredTarget:number|undefined,preferredTarget:number|undefined

    if(key==='availability'){
      if(requiredParts.length!==2||!requiredParts.every(isDateOnly)||requiredParts[0]>requiredParts[1])throw Error('Enter valid start and end dates in order.')
      terms=requiredParts
    }else if(key==='followers'){
      const values=requiredParts.map(parse)
      target=values[0];end=values.length===1?Number.POSITIVE_INFINITY:values[1]
      if((values.length!==1&&values.length!==2)||!Number.isSafeInteger(target)||target<0||(Number.isFinite(end)&&(!Number.isSafeInteger(end)||end<target)))throw Error('Enter a non-negative minimum and optional maximum follower count.')
      terms=[String(target),String(end)]
    }else if(key==='distribution'){
      for(const part of terms){
        const pair=part.split('='),share=parse(pair[1]??'')/100,label=pair[0].trim()
        if(pair.length!==2||!label||shares.has(label)||!(share>=0&&share<=1))throw Error('Enter distinct countries and valid percentages.')
        shares.set(label,share)
      }
      if(Math.abs([...shares.values()].reduce((a,b)=>a+b,0)-1)>1e-9)throw Error('Target distribution must total 100%.')
    }else if(['age','country','city'].includes(key)){
      if(terms.some(x=>['other','unknown','unreported'].includes(x)))throw Error('Select named audience segments.')
      const percentTarget=(value:string|undefined,mode:'required'|'preferred')=>parse(value??(mode==='preferred'?'100':''))/100
      if(requiredTerms.length)requiredTarget=percentTarget(r.requiredThreshold??(mixed?undefined:r.threshold),'required')
      if(preferredTerms.length)preferredTarget=percentTarget(r.preferredThreshold??(mixed?undefined:r.threshold),'preferred')
      if((requiredTarget!==undefined&&!(requiredTarget>0&&requiredTarget<=1))||(preferredTarget!==undefined&&!(preferredTarget>0&&preferredTarget<=1)))throw Error('Audience target must be greater than zero and at most 100%.')
      target=requiredTarget??preferredTarget??0
    }else if(['growth','price','engagement','reel'].includes(key)){
      if(mixed)throw Error('This measurement cannot be both mandatory and preferred.')
      target=parse(r.input)
      if(!Number.isFinite(target)||(key==='price'?target<0:key==='growth'?!Number.isSafeInteger(target):target<=0))throw Error('Enter a valid target in the displayed units.')
      terms=[String(target)]
    }else if(key==='percentile'&&r.input.trim()!=='cohort')throw Error('Select the compatible engagement cohort.')

    if((seen.has('percentile')&&seen.has('engagement'))||(seen.has('distribution')&&(seen.has('country')||seen.has('city')))||(seen.has('country')&&seen.has('city')))throw Error('Use one measurement per audience geography or engagement objective.')
    const inputText=mixed?[requiredTerms.length?`Required: ${requiredTerms.join(', ')}`:'',preferredTerms.length?`Preferred: ${preferredTerms.join(', ')}`:''].filter(Boolean).join(' · '):terms.join(', ')
    return {key,mode:r.mode,input:inputText,terms,target,end,shares,
      ...(requiredTerms.length?{requiredTerms}:{}),...(preferredTerms.length?{preferredTerms}:{}),
      ...(requiredTarget!==undefined?{requiredTarget}:{}),...(preferredTarget!==undefined?{preferredTarget}:{}),
      ...(requiredTarget!==undefined?{requiredThreshold:String(requiredTarget*100)}:{}),...(preferredTarget!==undefined?{preferredThreshold:String(preferredTarget*100)}:{}),
      ...(!mixed&&['country','city','age'].includes(key)?{threshold:String(target*100)}:{}),
      ...(r.sourceCampaignId?{sourceCampaignId:r.sourceCampaignId}:{}),...(r.sourceRequirementsRevision?{sourceRequirementsRevision:r.sourceRequirementsRevision}:{})}
  }).sort((a,b)=>a.key.localeCompare(b.key))
}

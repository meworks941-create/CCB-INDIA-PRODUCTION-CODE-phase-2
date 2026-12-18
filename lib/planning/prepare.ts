import type {Campaign} from '../ccb-data'
import type {ComparisonProfile} from '../creator-comparison/model'
import type {CreatorShortlist} from '../creator-shortlists/model'
import type {PortfolioProjection} from '../portfolio-projection'
import {demoBrandId,validCampaignOwner} from '../campaigns/identity.ts'
import {normalizeCampaignDeliverables} from '../campaigns/requirements.ts'
import {totalBudgetMoney,parseMoneyMinorUnits} from '../campaigns/money.ts'
import {validateCampaignFields} from '../campaigns/validation.ts'
import {isUuid} from '../foundation/access.ts'
import {isCampaignDateOnly,validateCampaignDates} from '../campaigns/time.ts'
import {campaignStartingBrief,normalizeBrief,canonical} from '../brand-matching/brief.ts'
import {buildIndex} from '../discovery/search.ts'
import {candidates,engagementCohort} from '../brand-matching/features.ts'
import {dayNumber} from '../growth/contracts.ts'
import {assess,classify,policy,summarize,type Check} from '../brand-matching/scoring.ts'
import {qualifyProfile} from '../creator-evaluation/model.ts'
import {contentFeatures} from '../creator-evaluation/content.ts'
import type {Spec,Offer} from './model'

export function planningOwner(c:Campaign,brand:string,workspace?:string) {
  if(c.brand!==brand)return null
  if(workspace!==undefined)return isUuid(workspace)&&c.ownerBrandId===workspace?workspace:null
  return validCampaignOwner(c.brand,c.ownerBrandId)?demoBrandId(brand):null
}
export function planningSpec(c:Campaign,brand:string,day:string,scope:string,workspace?:string):Spec|string {
  const owner=planningOwner(c,brand,workspace)
  if(!owner)return 'Choose a campaign in this workspace.'
  if(!['Draft','Open','Active'].includes(c.status))return 'Planning is closed for this campaign.'
  const invalid=validateCampaignFields(c,{mode:'draft',today:day})
  if(invalid.length)return invalid[0].message
  const units=normalizeCampaignDeliverables(c.deliverableRequirements)
  if(!units?.length)return 'Add quantities and formats to this campaign before planning.'
  const dates=validateCampaignDates({...c,requireComplete:true,dueDates:units.flatMap(u=>u.dueDate?[u.dueDate]:[])})
  if(dates.length)return dates[0].message
  if(!isCampaignDateOnly(day)||!c.endDate||c.endDate<day)return 'The campaign delivery window must include a current or future date.'
  const budget=totalBudgetMoney(c)
  if(!budget?.minorUnits||!c.creators)return 'Specify a positive budget and creator slots.'
  return {owner,campaign:c.id,revision:c.revision??1,requirementsRevision:c.requirementsRevision??1,currency:budget.currency,
    budget:budget.minorUnits,min:c.creators,max:c.creators,cap:c.maximumPerCreator?.minorUnits,unitCap:c.perDeliverableRate?.minorUnits,
    required:Object.fromEntries(units.map(u=>[u.format,u.quantityPerCreator])),scope,locked:[],excluded:[]}
}
export function scopeIds(brand:string,campaign:string,lists:readonly CreatorShortlist[],scope:string,explicit:string[]) {
  if(scope==='all')return null
  return new Set(scope==='shortlist'?lists.filter(l=>l.brandId===brand&&l.campaignId===campaign).flatMap(l=>l.creatorIds):explicit)
}
export function prepareDirectory(directory:ReadonlyMap<string,ComparisonProfile>,published:PortfolioProjection|null,day:string){
  const current=[...directory].filter(([id,p])=>id===p.row.id&&(p.row.source!=='published'||(p.portfolio&&published?.handle===p.row.handle)))
  const people=candidates(buildIndex(current.map(([,p])=>p.row)),published,day).map(p=>({...p,...directory.get(p.row.id)?.commercial}))
  return {people,byId:new Map(people.map(person=>[person.row.id,person])),cohort:engagementCohort(people)}
}
export function assessCampaign(c:Campaign,dir:ReadonlyMap<string,ComparisonProfile>,pool:ReturnType<typeof prepareDirectory>,ids:Set<string>|null,day:string){
  const people=ids?[...ids].flatMap(id=>{const person=pool.byId.get(id);return person?[person]:[]}):pool.people
  const criteria=c.opportunityCriteria
  const attributes=[['category',criteria?.categories],['skill',criteria?.skills],['service',criteria?.formats],['language',criteria?.languages]] as const
  const alternatives=attributes.filter(([,criterion])=>criterion?.required?.length && criterion.requiredMode!=='all')
  const unsupportedPerformance=criteria?.performance?.engagementPerReach
  const incompatibleEngagement=unsupportedPerformance && (unsupportedPerformance.windowDays!==30 || (unsupportedPerformance.scope && unsupportedPerformance.scope!=='organic'))
  const mandatoryUnknown=!!(criteria?.location?.required?.workMode || criteria?.performance?.reach?.mode==='required' ||
    (incompatibleEngagement && unsupportedPerformance.mode==='required'))
  const unsupportedPreference=!!(criteria?.location?.preferred?.workMode || criteria?.performance?.reach?.mode==='preferred' ||
    criteria?.performance?.followers?.mode==='preferred' || criteria?.compensation?.mode==='preferred' || (incompatibleEngagement && unsupportedPerformance.mode==='preferred'))
  {
    const draft=campaignStartingBrief(c).filter(rule=>rule.key!=='followers'||criteria?.performance?.followers?.mode!=='preferred')
    // B03's mandatory attribute rule means all terms. B07 also allows any one of the named terms.
    const rules=normalizeBrief(draft).flatMap(rule=>{
      if(!alternatives.some(([key])=>key===rule.key))return [rule]
      if(!rule.preferredTerms?.length)return []
      return [{...rule,requiredTerms:undefined,mode:'preferred' as const,terms:rule.preferredTerms}]
    })
    // A brief can consist entirely of any-of requirements. They are checked below,
    // and supply no preferred evidence for a score.
    const matches=!rules.length&&alternatives.length?people.map(({row})=>({
      id:row.id,name:row.name,source:row.source,checks:[],items:[],score:summarize([]),
      group:'insufficient' as const,policy:policy.version,asOf:day
    })):assess(people,rules,pool.cohort,day)
    return {people,matches:matches.map((match,i)=>{
      const checks=campaignChecks(match.checks,people[i],dir.get(match.id)!,alternatives,c,day)
      const group=classify(checks,match.score.coverage,policy.threshold)
      return {...match,checks,group:mandatoryUnknown&&group!=='excluded'?'confirmation' as const:group}
    }),mandatoryUnknown,unsupportedPreference}
  }
}

function campaignChecks(checks:Check[],person:ReturnType<typeof prepareDirectory>['people'][number],profile:ComparisonProfile,
  alternatives:readonly (readonly ['category'|'skill'|'service'|'language',NonNullable<Campaign['opportunityCriteria']>['categories']])[],campaign:Campaign,day:string) {
  const anyChecks=alternatives.map(([key,criterion]):Check=>{
    const observed=person.attributes[key]
    const matched=observed?.size?criterion?.required?.some(term=>observed.has(canonical(key,term))):undefined
    return {key,status:matched===undefined?'UNKNOWN':matched?'PASS':'FAIL',value:matched===undefined?null:Number(matched),detail:'Any of the campaign’s required attributes'}
  })
  const performance=campaign.opportunityCriteria?.performance
  const freshness=[['followers','followers',performance?.followers],['engagement','engagementPerReach',performance?.engagementPerReach]] as const
  const stale=new Set<Check['key']>()
  for(const [key,metric,rule] of freshness){
    const maximumAge=rule?.maxAgeDays
    if(rule?.mode==='required'&&maximumAge!==undefined&&!profile.portfolio?.metrics.some(m=>{
      const age=dayNumber(day)-dayNumber(m.observedOn)
      return m.id===metric && age>=0 && age<=maximumAge
    }))stale.add(key)
  }
  return [...checks.map(check=>stale.has(check.key)?{...check,status:'UNKNOWN' as const,value:null,detail:'A current measurement is required'}:check),...anyChecks]
}
export function prepareOffers(c:Campaign,s:Spec,dir:ReadonlyMap<string,ComparisonProfile>,pool:ReturnType<typeof prepareDirectory>,ids:Set<string>|null,day:string,workspace?:string){
  if(s.campaign!==c.id||s.owner!==planningOwner(c,c.brand,workspace)||
    s.revision!==(c.revision??1)||s.requirementsRevision!==(c.requirementsRevision??1)){
    return {invalid:true,offers:[],messages:['Campaign ownership or requirements changed. Refresh the plan.'],count:0}
  }
  let qualified:ReturnType<typeof assessCampaign>
  try {qualified=assessCampaign(c,dir,pool,ids,day)}
  catch {return {invalid:true,offers:[],messages:['Review the campaign matching criteria before generating a plan.'],count:0}}
  const {people,matches,mandatoryUnknown,unsupportedPreference}=qualified
  const criteria=c.opportunityCriteria
  const offers:Offer[]=[],messages=new Set<string>()
  for(const [i,p] of people.entries()){
    const match=matches[i],id=p.row.id
    const checks=match.checks
    const priceBound=criteria?.compensation
    if(checks.some(ch=>ch.status==='FAIL')){messages.add('Some creators do not meet mandatory requirements.');continue}
    if(mandatoryUnknown||checks.some(ch=>ch.status==='UNKNOWN'))messages.add('Some mandatory or unsupported criteria need confirmation.')
    const format=Object.keys(s.required)
    const reel=format.length===1 && format[0]==='reel'
    const q=p.quote
    const reference=p.packageReference
    const packageQuote=q?.unit==='per-campaign' && reference?.owner===s.owner && reference?.campaign===s.campaign && reference?.requirementsRevision===s.requirementsRevision
    const price=q&&!q.negotiable&&(packageQuote||reel&&q.unit==='per-reel')?parseMoneyMinorUnits(String(q.amount)):null
    let commercialUnknown=false
    if(priceBound?.mode==='required'){
      const minimum=priceBound.minimum===undefined?0:parseMoneyMinorUnits(String(priceBound.minimum))
      const maximum=priceBound.maximum===undefined?Number.MAX_SAFE_INTEGER:parseMoneyMinorUnits(String(priceBound.maximum))
      const cost=price===null||q?.currency!==priceBound.currency?null:priceBound.basis==='per-creator'?(packageQuote?price:price*s.required.reel):packageQuote?null:price
      if(cost===null||!Number.isSafeInteger(cost)||minimum===null||maximum===null)commercialUnknown=true
      else if(cost<minimum || cost>maximum){
        messages.add('Some quotes fall outside the mandatory compensation range.');continue
      }
    }
    const capacity=!!(p.capacity?.state==='confirmed' && p.capacity.zone===c.timezone && c.startDate && c.endDate
      && isCampaignDateOnly(p.capacity.start) && isCampaignDateOnly(p.capacity.end) && p.capacity.start<=c.startDate && p.capacity.end>=c.endDate)
    if(!capacity)messages.add('Booking capacity for the campaign dates needs confirmation.')
    if(unsupportedPreference)messages.add('A requested preference lacks comparable evidence for a suitability objective.')
    if(price===null||q?.currency!==s.currency)messages.add('A compatible creator quote is required.')
    const features=qualifyProfile(dir.get(id)!,day)
    const stats=reel?contentFeatures(features.posts,id,id,day).content.find(f=>canonical('service',f.format)==='reel'&&f.metric==='views'&&f.scope==='organic'&&f.zone===c.timezone)?.stats:null
    const views=stats?.q1!=null && stats.median!==null && stats.q3!==null?
      [stats.q1,stats.median,stats.q3].map(v=>Math.round(v*s.required.reel)) as [number,number,number]:null
    const formatsPass=format.every(f=>p.attributes.service?.has(canonical('service',f)))
    offers.push({id,creator:id,units:{...s.required},eligibility:!mandatoryUnknown&&!commercialUnknown&&formatsPass&&checks.every(ch=>ch.status==='PASS')?'pass':'unknown',
      capacity,basis:packageQuote?'package':'per-unit',unitFormat:'reel',price:price!==null&&q?{currency:q.currency,minorUnits:price}:null,
      terms:q?.confirmed===true?'confirmed':'indicative',suitability:!unsupportedPreference && match.score.coverage>=policy.threshold?Math.round(10000*match.score.lower):null,views})
  }
  return {offers,messages:[...messages],count:people.length}
}

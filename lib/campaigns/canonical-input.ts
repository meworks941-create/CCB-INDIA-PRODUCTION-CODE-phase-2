import type { Campaign, CampaignMoney } from '../ccb-data'
import { requiredId } from '../foundation/social-input.ts'
import { isCampaignMoney } from './money.ts'
import { normalizeCampaignCriteria, normalizeCampaignDeliverables } from './requirements.ts'
import { localCampaignDate } from './time.ts'
import { validateCampaignFields } from './validation.ts'

function label(value:unknown,max:number) {
  if (typeof value!=='string' || value.length>max) throw Error('Invalid campaign text.')
  return value.trim().normalize('NFC')
}
function labels(values:unknown) {
  if (values===undefined) return []
  if (!Array.isArray(values)||values.length>40) throw Error('Invalid campaign targeting.')
  return [...new Set(values.map(value=>label(value,160)))].sort()
}
function amount(value:unknown):CampaignMoney {
  if (!isCampaignMoney(value)||value.currency!=='INR') throw Error('Enter a valid INR amount.')
  return {currency:'INR',minorUnits:value.minorUnits}
}
export function canonicalCampaign(input:Campaign,mode:'draft'|'publish',instant:string) {
  const id=requiredId(input.id)
  const timezone=label(input.timezone??'Asia/Kolkata',80)
  const today=localCampaignDate(instant,timezone)
  const opportunityCriteria=normalizeCampaignCriteria(input.opportunityCriteria)
  const items=normalizeCampaignDeliverables(input.deliverableRequirements??[])
  if (!today || !items || !opportunityCriteria) throw Error('Review the campaign requirements.')
  const deliverableRequirements=items.map(item=>({...item,id:'deliverable:'+item.format}))
  const totalBudget=amount(input.totalBudget)
  const fields={
    title:label(input.title,90),description:label(input.description,600),category:label(input.category,120),
    city:label(input.city,120),objective:label(input.objective??'',120)||undefined,
    contentGuidelines:label(input.contentGuidelines??'',4000)||undefined,
    targetCountry:label(input.targetCountry??'',250)||undefined,targetAgeGroups:labels(input.targetAgeGroups),
    requiredLanguages:labels(input.requiredLanguages),requiredFormats:labels(input.requiredFormats),
    timezone,deadline:label(input.deadline,10),startDate:label(input.startDate??'',10)||undefined,endDate:label(input.endDate??'',10)||undefined,
    totalBudget,maximumPerCreator:input.maximumPerCreator===undefined?undefined:amount(input.maximumPerCreator),
    perDeliverableRate:input.perDeliverableRate===undefined?undefined:amount(input.perDeliverableRate),
    creators:input.creators,opportunityCriteria,deliverableRequirements,
    deliverableCount:items.length?Math.max(...items.map(item=>item.quantityPerCreator)):undefined
  }
  const issues=validateCampaignFields({...fields,id,status:'Draft',brand:'',budget:totalBudget.minorUnits/100},{mode,today})
  if (issues.length) throw Error(issues[0].message)
  return {...fields,validationMode:mode}
}


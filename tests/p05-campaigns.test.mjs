import test from 'node:test'
import assert from 'node:assert/strict'
import {canonicalCampaign} from '../lib/campaigns/canonical-input.ts'
import {opportunityView} from '../lib/campaigns/opportunity-view.ts'
import {executionInstant} from '../lib/collaborations/execution.ts'
import {planningSpec,prepareDirectory,prepareOffers} from '../lib/planning/prepare.ts'
const campaign={id:'953830fb-7ed4-4caf-bf46-ae167da57a22',title:'Internal campaign',description:'Internal partnership test',category:'Technology',
 city:'Delhi',objective:'Awareness',deadline:'2027-01-01',startDate:'2027-01-03',endDate:'2027-01-10',timezone:'Asia/Kolkata',
 totalBudget:{currency:'INR',minorUnits:250005},creators:1,requiredFormats:['Reel'],deliverableRequirements:[{id:'client-1',format:'reel',quantityPerCreator:2}]}
const now='2026-12-12T00:00:00Z'
test('Authenticated B08 planning uses the current tenant and keeps missing capacity and provider observations unknown',()=>{
 const workspace='eb8d2466-7846-473b-9b27-d4cebcda844c'
 const owned={...campaign,brand:'Internal commercial account',status:'Open',ownerBrandId:workspace,revision:2,requirementsRevision:1}
 const day='2026-12-13'
 const spec=planningSpec(owned,owned.brand,day,'all',workspace)
 assert.equal(spec.owner,workspace)
 assert.equal(typeof planningSpec(owned,owned.brand,day,'all',campaign.id),'string')
 const dir=new Map([['person',{row:{id:'person',name:'Internal creator',handle:'',source:'professional',description:'',
  fields:{category:['Technology'],location:[],language:[],service:[],availability:[],skill:[]},values:{},audience:{}},portfolio:null}]])
 const data=prepareOffers(owned,spec,dir,prepareDirectory(dir,null,day),null,day,workspace)
 assert.equal(data.offers[0].capacity,false)
 assert.equal(data.offers[0].views,null)
 assert.equal(data.offers[0].price,null)
})
test('B11 accepts PostgreSQL microsecond event timestamps for submitted and reviewed coverage',()=>{
 assert.ok(executionInstant('2026-12-12T14:36:51.145281+00:00'))
 assert.equal(executionInstant('2026-12-12T14:36:51.145281'),false)
})
test('Campaign command uses explicit fields, integer paise and normalized deliverable references',()=>{
 const fields=canonicalCampaign({...campaign,brand:'another tenant',ownerBrandId:'untrusted',status:'Active',paid:true},'publish',now)
 assert.equal(fields.totalBudget.minorUnits,250005)
 assert.deepEqual(fields.deliverableRequirements,[{id:'deliverable:reel',format:'reel',quantityPerCreator:2}])
 for(const key of ['id','brand','ownerBrandId','status','paid'])assert.equal(Object.hasOwn(fields,key),false)
})
test('Canonical publication applies the composer rules using the campaign timezone',()=>{
 assert.throws(()=>canonicalCampaign(campaign,'publish','2027-01-01T19:00:00Z'))
 assert.throws(()=>canonicalCampaign({...campaign,totalBudget:{currency:'INR',minorUnits:3.14159}},'draft',now))
 assert.throws(()=>canonicalCampaign({...campaign,totalBudget:{currency:'USD',minorUnits:30}},'draft',now))
 assert.throws(()=>canonicalCampaign({...campaign,requiredFormats:[],deliverableRequirements:[]},'publish',now))
})
test('Real opportunity match keeps missing provider evidence unknown and identifies an explicit category mismatch',()=>{
 const listing={...campaign,status:'Open',opportunityCriteria:{performance:{followers:{minimum:5000,mode:'required'}}}}
 const run=(criteria,category)=>opportunityView('creator',{listing:{...listing,opportunityCriteria:criteria},profile_category:category,saved:false,stage:null},now).match
 assert.equal(run(listing.opportunityCriteria,null).eligibility,'unconfirmed')
 assert.equal(run({categories:{required:['Fashion']}},'Technology').eligibility,'ineligible')
})

